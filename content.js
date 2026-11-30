/* TCGplayer Quick Add - overlay UI. Runs on store.tcgplayer.com/admin/*  (Alt+Q to open). */
(() => {
  'use strict';
  if (window.__tqaLoaded) return;
  window.__tqaLoaded = true;
  const L = globalThis.TQA_LIB;
  // The seller tools only work on the seller portal; the buyer tools only on www.tcgplayer.com (TCGplayer lets only its own pages read listings).
  const HOST = window.__TQA_HOST || location.hostname;
  const IS_STORE = HOST === 'store.tcgplayer.com';
  // Never run on the buyer-side account, cart or payment pages (the manifest excludes them too).
  if (!IS_STORE && /^\/(cart|checkout|account|login|signin|sign-in|orders?|password|payment)/i.test(window.__TQA_PATH || location.pathname)) return;

  /* ------------------------------------------------------------------ constants */
  const GAMES = [
    { id: 3, name: 'Pokémon' },
    { id: 85, name: 'Pokémon Japan' },
    { id: 1, name: 'Magic' },
    { id: 2, name: 'Yu-Gi-Oh!' },
    { id: 68, name: 'One Piece' },
    { id: 71, name: 'Lorcana' },
  ];
  const URLS = {
    search: '/admin/product/searchcatalog',
    sets: '/admin/catalog/sets',
    manage: (id) => `/admin/product/manage/${id}`,
    save: '/admin/product/updateinventory',
    stock: '/admin/product/updateinstockquantities',
  };
  const DEFAULTS = {
    dryRun: true, // first run is always safe
    cat: 3,
    setId: 0,
    setName: '',
    priceSource: 'market', // market | lowest | none
    priceMult: 100,
    minPrice: 0.01,
    shaveCent: false, // if the % leaves the price unchanged, take 1 cent off (never below 1 cent)
    ownedFirst: true, // cards you already list come first in search results
    autoBuyer: false, // show the picked card in your open buyer tab
    defaultCond: 'NM',
    defaultFinish: '', // '' = whatever the card lists first
    view: 'grid', // grid | list
    tab: 'add', // add | inv | buy
    sellerTab: 'add', // the seller tab to return to
    nightHour: 6, // "tonight" starts at the most recent 6:00 AM
    sessionFrom: 0, // backdated session start (epoch ms); 0 = automatic (the most recent nightHour)
    outdatedDays: 30, // a price set longer ago than this is "outdated"
    priceBaseline: 0, // when your existing prices were last set (epoch ms; 0 = unknown, count from first sight)
    baseDismissed: false,
    recents: {}, // { [cat]: [{id,name}] }
  };
  const img = (id, w) => `https://tcgplayer-cdn.tcgplayer.com/product/${id}_${w}w.jpg`;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Math.random().toString(36).slice(2, 10);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  /* ------------------------------------------------------------------ storage */
  const store = {
    async get(k, d) {
      try {
        if (globalThis.chrome?.storage?.local) {
          const r = await chrome.storage.local.get(k);
          return r[k] ?? d;
        }
      } catch (e) { /* fall through */ }
      try { const v = localStorage.getItem('tqa:' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; }
    },
    async set(k, v) {
      try { if (globalThis.chrome?.storage?.local) { await chrome.storage.local.set({ [k]: v }); return; } } catch (e) { /* fall through */ }
      try { localStorage.setItem('tqa:' + k, JSON.stringify(v)); } catch (e) { /* ignore */ }
    },
  };

  /* ------------------------------------------------------------------ state */
  const state = {
    open: false,
    s: { ...DEFAULTS },
    sets: [], // [{id,name}] for current game
    setsFor: null,
    pool: null, // products of selected set (null = global search mode)
    loadingSet: false,
    results: [], // current visible results
    active: 0,
    q: '',
    globalBusy: false, numTok: 0,
    searchErr: '',
    sel: null, // selected card + entry form
    queue: [],
    unloadWarn: false,
  };
  const setCache = new Map(); // `${cat}:${set}` -> products
  const manageCache = new Map(); // productId -> {t, p}

  /* ------------------------------------------------------------------ network */
  class SessionError extends Error {
    constructor() { super('Session expired — reload the portal and sign in again.'); }
  }
  async function postJSON(url, body, signal) {
    const r = await fetch(url + '?r=' + Math.floor(Math.random() * 1e8), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
      body: JSON.stringify(body),
      credentials: 'same-origin',
      signal,
    });
    if (!r.ok) throw new Error('TCGplayer answered ' + r.status);
    if (!(r.headers.get('content-type') || '').includes('json')) throw new SessionError();
    return r.json();
  }
  const metaCache = new Map(); // productId -> {id,n,s,r,num,line} for everything we've seen
  const compact = (p) => {
    const o = { id: p.ProductId, n: p.ProductName, s: p.SetName, r: p.Rarity, num: p.Number, line: p.ProductLine };
    metaCache.set(o.id, o);
    return o;
  };

  /* ---- what you own: one batch call gives your quantity for a whole list of cards ---- */
  const owned = new Map(); // productId -> your total quantity
  async function fetchOwned(ids) {
    const res = new Map();
    for (let i = 0; i < ids.length; i += 250) {
      const chunk = ids.slice(i, i + 250);
      const r = await fetch(URLS.stock, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        body: JSON.stringify({ productIds: chunk, cachedProductQuantities: chunk.map(() => 0), onlyMyInventory: true, onlyListos: false }),
        credentials: 'same-origin',
      });
      if (!r.ok) throw new Error('TCGplayer answered ' + r.status);
      const arr = await r.json();
      if (!Array.isArray(arr) || arr.length !== chunk.length) throw new Error('Unexpected stock response');
      chunk.forEach((id, k) => { const q = arr[k].Quantity || 0; owned.set(id, q); res.set(id, q); });
    }
    return res;
  }
  const refreshOwned = (ids) => fetchOwned(ids).then(() => { paintAllOwn(); reorderOwned(); }).catch(() => {});

  /* Cards you already list come first when you search (relevance order is kept inside each group). */
  const isOwnedId = (id) => (owned.get(id) || 0) > 0 || !!(invRef && invRef.hasStock(id));
  function applyOwnedFirst(list) {
    if (!state.s.ownedFirst) return list;
    const mine = [], rest = [];
    for (const p of list) (isOwnedId(p.id) ? mine : rest).push(p);
    return mine.length && rest.length ? mine.concat(rest) : list;
  }
  /** Ownership data arrives after the results do; re-sort once it's known, keeping the card you're on selected. */
  function reorderOwned() {
    if (!state.raw || !state.s.ownedFirst || !state.results.length) return;
    if (state.pool && !state.q.trim()) return; // browsing a set by number keeps number order
    const next = applyOwnedFirst(state.raw);
    if (next.length === state.results.length && next.every((p, i) => p === state.results[i])) return;
    const cur = state.results[state.active];
    state.results = next;
    state.active = Math.max(0, next.indexOf(cur));
    renderResults();
    prefetchActive();
  }

  // "Tonight" = since the most recent 6 AM. What you added tonight (via this tool) is calm; what was already listed before is urgent.
  let tonight = { byProduct: new Map(), bySku: new Map() };
  // The session starts at the most recent 6 AM, unless you backdated it (the line under "This session").
  const sessionStart = () => (state.s.sessionFrom > 0 ? state.s.sessionFrom : L.tonightStart(state.s.nightHour));
  const recomputeTonight = () => { tonight = L.tonightMaps(state.queue, sessionStart()); };
  const ownInfo = (id) => L.splitOwn(owned.get(id) || 0, tonight.byProduct.get(id) || 0);
  // Red = a listing's price is outdated (set more than N days ago); green = you added it tonight.
  let invRef = null; // the inventory module, which keeps track of price ages
  const oldOf = (id) => (invRef ? invRef.productOld(id) : { n: 0, days: 0 });
  /** What you list of a card by condition: "NM ×2 · LP ×1" (with the finish letter, e.g. "H NM ×2 | R NM ×1", when it comes in several finishes). */
  function stockText(id) {
    const rows = invRef ? invRef.stockOf(id) : [];
    if (!rows.length) { const t = owned.get(id) || 0; return t > 0 ? `×${t}` : ''; }
    const ci = (r) => { const i = L.CONDS.findIndex((c) => c[0] === r.cond); return i < 0 ? 9 : i; };
    const part = (rs) => rs.slice().sort((a, b) => ci(a) - ci(b)).map((r) => `${r.cond || r.name} ×${r.qty}`).join(' · ');
    const fins = [...new Set(rows.map((r) => r.finish))].sort((a, b) => L.printRank(a) - L.printRank(b));
    const multi = fins.length > 1 || (finKnown.get(id) || []).length > 1;
    return multi ? fins.map((f) => `${L.finishBadge(f).code} ${part(rows.filter((r) => r.finish === f))}`).join(' | ') : part(rows);
  }
  const ownSig = (id) => { const o = ownInfo(id), d = oldOf(id); return d.n + '/' + d.days + '/' + o.tn + '/' + o.total + '/' + stockText(id); };
  const ownClass = (id) => { const o = ownInfo(id), d = oldOf(id); return d.n ? ' old' : o.tn ? ' tn' : ''; };
  const ownPills = (id) => {
    const o = ownInfo(id), d = oldOf(id), st = stockText(id);
    return (
      (d.n ? `<span class="op old">⏱ ${d.days}d old</span>` : '') +
      (o.tn ? `<span class="op tn">Tonight ×${o.tn}</span>` : '') +
      // always say what you have and in which condition, next to any highlight
      (st ? `<span class="ls" title="What you list now">you list ${esc(st)}</span>` : '')
    );
  };
  function paintOwnEl(el) {
    const id = Number(el.dataset.pid);
    const sig = ownSig(id);
    if (el.dataset.own === sig) return;
    el.dataset.own = sig;
    el.classList.remove('old', 'tn');
    const c = ownClass(id).trim();
    if (c) el.classList.add(c);
    const box = el.querySelector('.ownrow');
    if (box) box.innerHTML = ownPills(id);
  }
  function paintOwn(id) { root.querySelectorAll(`#results .res[data-pid="${id}"]`).forEach(paintOwnEl); }
  function paintAllOwn() { root.querySelectorAll('#results .res').forEach(paintOwnEl); }
  function noteOwned(id, rows) {
    const q = rows.reduce((n, r) => n + (r.qty || 0), 0);
    if (owned.get(id) !== q) { owned.set(id, q); paintOwn(id); }
  }
  const manageHooks = []; // other modules (the inventory tab) listen for fresh per-card data

  async function loadSets(cat) {
    if (state.setsFor === cat && state.sets.length) return;
    try {
      const r = await fetch(URLS.sets + '?categoryId=' + cat, { credentials: 'same-origin' });
      const j = await r.json();
      if (state.s.cat !== cat) return;
      state.sets = j.filter((x) => x.Value !== '0').map((x) => ({ id: Number(x.Value), name: x.Text }));
      state.setsFor = cat;
    } catch (e) {
      state.sets = [];
    }
  }

  async function loadSetProducts(cat, setId) {
    const key = cat + ':' + setId;
    if (setCache.has(key)) return setCache.get(key);
    const all = [];
    for (let page = 1; page < 30; page++) {
      const j = await postJSON(URLS.search, {
        SearchOptions: { SearchValue: '', CategoryId: cat, SetNameId: setId, ItemsPerPage: 1000, CurrentPageIndex: page, PageIndex: page, OnlyMyInventory: false },
      });
      const prods = j.Products || [];
      all.push(...prods.map(compact));
      if (!prods.length || all.length >= j.TotalResults) break;
    }
    const sorted = L.sortByNumber(all);
    setCache.set(key, sorted);
    noteSetTotal(key, sorted);
    return sorted;
  }

  // Which printed total each set has ("/103"), learned as sets are read, so a bare "073/103" can go straight to the right sets.
  const setTotals = new Map(); // `${cat}:${setId}` -> "103" (or '' when the set's cards have no total)
  let totalsT = 0;
  function noteSetTotal(key, list) {
    const c = new Map();
    for (const p of list) { const d = zkey(String(p.num || '').split('/')[1]); if (d) c.set(d, (c.get(d) || 0) + 1); }
    let best = '', n = 0;
    for (const [d, k] of c) if (k > n) { best = d; n = k; }
    if (setTotals.get(key) === best) return;
    setTotals.set(key, best);
    clearTimeout(totalsT);
    totalsT = setTimeout(() => store.set('setTotals', Object.fromEntries(setTotals)), 2000);
  }

  let globalCtl = null;
  async function globalSearch(q) {
    if (globalCtl) globalCtl.abort();
    globalCtl = new AbortController();
    const j = await postJSON(
      URLS.search,
      { SearchOptions: { SearchValue: q, CategoryId: state.s.cat, SetNameId: 0, ItemsPerPage: 40, CurrentPageIndex: 1, PageIndex: 1, OnlyMyInventory: false } },
      globalCtl.signal
    );
    return (j.Products || []).map(compact);
  }

  /* ---- card number entry across all sets: "63", "#63", "063/193", "sv02 63", "base 4", "paldea 63/193" ----
   * The portal's own search only matches names, so numbers are looked up in the sets themselves: the set you name,
   * or (for a bare number) the sets you've been using. */
  const zkey = (s) => String(s || '').toLowerCase().replace(/^0+(?=\d)/, '');
  function parseNumberQuery(raw) {
    const q = String(raw || '').trim().replace(/^#\s*/, '');
    const NUM = '([A-Za-z]{0,4}\\d{1,3}[A-Za-z]{0,2})(?:\\s*\\/\\s*([A-Za-z]{0,4}\\d{1,4}))?';
    // "sv02 63", "jangmo-o 073/103", "63"
    let m = new RegExp('^(?:(.+?)\\s+)?#?' + NUM + '$').exec(q);
    if (m) return { words: (m[1] || '').trim(), num: m[2], total: m[3] || '' };
    // number first: "073/103 jangmo-o"
    m = new RegExp('^#?' + NUM + '\\s+(.+)$').exec(q);
    return m ? { words: m[3].trim(), num: m[1], total: m[2] || '' } : null;
  }
  // The words weren't a set, so they're a card name ("jangmo-o 073/103"): search the name, keep the cards with that number.
  async function nameNumberSearch(nq) {
    if (globalCtl) globalCtl.abort();
    globalCtl = new AbortController();
    const want = L.numKey(nq.num), den = zkey(nq.total), out = [];
    for (let page = 1; page <= 4; page++) {
      const j = await postJSON(
        URLS.search,
        { SearchOptions: { SearchValue: nq.words, CategoryId: state.s.cat, SetNameId: 0, ItemsPerPage: 100, CurrentPageIndex: page, PageIndex: page, OnlyMyInventory: false } },
        globalCtl.signal
      );
      const prods = (j.Products || []).map(compact);
      for (const c of prods) {
        if (L.numKey(c.num) !== want) continue;
        if (den && zkey(String(c.num || '').split('/')[1]) !== den) continue;
        out.push(c);
      }
      if (out.length >= 20 || !prods.length || page * 100 >= (j.TotalResults || 0)) break;
    }
    return out;
  }
  function matchSets(words) {
    const w = words.toLowerCase();
    const toks = w.split(/\s+/).filter(Boolean);
    const scored = [];
    for (const s of state.sets) {
      const n = s.name.toLowerCase();
      if (!toks.every((t) => n.includes(t))) continue;
      const bare = n.replace(/^[a-z0-9]+\s*[:\-]\s*/, ''); // "sv02: paldea evolved" -> "paldea evolved"
      let sc = -n.length * 0.05;
      if (n === w || bare === w) sc += 100;
      if (n.startsWith(toks[0]) || bare.startsWith(toks[0])) sc += 30;
      scored.push([sc, s]);
    }
    return scored.sort((a, b) => b[0] - a[0]).slice(0, 3).map((x) => x[1]);
  }
  function knownSets() {
    const cat = state.s.cat, seen = new Set(), out = [];
    const add = (s) => { if (s && !seen.has(s.id)) { seen.add(s.id); out.push(s); } };
    (state.s.recents[cat] || []).forEach((r) => add({ id: r.id, name: r.name }));
    for (const key of setCache.keys()) {
      const [c, id] = key.split(':').map(Number);
      if (c === cat) add(state.sets.find((s) => s.id === id) || { id, name: 'Set ' + id });
    }
    return out.slice(0, 8);
  }
  /** A bare "073/103": read every set that might hold it (sets known to have /103 first, then ones not looked at yet). */
  async function scanSets(nq, tok, onPartial) {
    const cat = state.s.cat, want = L.numKey(nq.num), den = zkey(nq.total);
    const first = [], rest = [];
    for (const s of state.sets) {
      const t = setTotals.get(cat + ':' + s.id);
      if (t === den) first.push(s); else if (t === undefined) rest.push(s);
    }
    const queue = first.concat(rest);
    const out = [];
    let i = 0, done = 0;
    const worker = async () => {
      while (i < queue.length && tok === state.numTok) {
        const s = queue[i++];
        const pool = await loadSetProducts(cat, s.id).catch(() => []);
        done++;
        if (tok !== state.numTok) return;
        const found = pool.filter((c) => L.numKey(c.num) === want && zkey(String(c.num || '').split('/')[1]) === den);
        if (found.length) out.push(...found);
        onPartial(out.slice(), done, queue.length);
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    return out;
  }
  async function numberLookup(nq, tok, onPartial) {
    const cat = state.s.cat;
    await loadSets(cat);
    const sets = nq.words ? matchSets(nq.words) : knownSets();
    const numLabel = '#' + nq.num + (nq.total ? '/' + nq.total : '');
    let out = [];
    if (sets.length) {
      const pools = await Promise.all(sets.map((s) => loadSetProducts(cat, s.id).catch(() => [])));
      const want = L.numKey(nq.num), den = zkey(nq.total);
      for (const pool of pools) {
        for (const c of pool) {
          if (L.numKey(c.num) !== want) continue;
          if (den && zkey(String(c.num || '').split('/')[1]) !== den) continue;
          out.push(c);
        }
      }
    }
    if (!nq.words && nq.total && state.sets.length) {
      // number and total, no name: it can be in any set. Show what the sets you use hold, then (once typing pauses) read the rest.
      if (out.length && onPartial) onPartial(out.slice(), 0, 0);
      await new Promise((r) => setTimeout(r, 450));
      if (tok !== state.numTok) return { handled: true, results: out, hint: '' };
      const all = await scanSets(nq, tok, onPartial || (() => {}));
      return { handled: true, results: all, hint: all.length ? '' : `No card ${numLabel} in any set.` };
    }
    if (nq.words && !out.length) {
      // not a set name (or nothing with that number in it): treat the words as the card's name
      out = await nameNumberSearch(nq);
      if (out.length) return { handled: true, results: out, hint: '' };
      if (!sets.length) return { handled: false, results: [], hint: '' }; // plain name search as a last resort
    }
    if (!sets.length) return { handled: true, results: [], hint: 'Pick a set above, or type a set and number like “sv02 63”, or a name and number like “jangmo-o 073/103”.' };
    const where = sets.map((s) => s.name).join(', ');
    return { handled: true, results: out, hint: out.length ? '' : `No card ${numLabel} in ${where}.${nq.words ? '' : ' Add the card’s name or set to look further, like “jangmo-o ' + nq.num + (nq.total ? '/' + nq.total : '') + '”.'}` };
  }
  async function smartSearch(q, onPartial) {
    state.numHint = '';
    const tok = ++state.numTok; // a newer search stops an older one that is still reading sets
    const nq = parseNumberQuery(q);
    if (nq) {
      const r = await numberLookup(nq, tok, onPartial);
      if (r.handled) { state.numHint = r.hint; return r.results; }
    }
    return globalSearch(q); // not a number: plain name search
  }

  // Saves that were sent but not yet confirmed by TCGplayer: sku -> {id, qty, price, exp}
  const pendingSets = new Map();
  const overlay = (raw) => raw.map((x) => {
    const o = pendingSets.get(x.sku);
    return o && o.exp > Date.now() ? { ...x, qty: o.qty, price: o.price } : x;
  });
  function loadManage(id, { fresh = false, maxAge = 45000 } = {}) {
    const c = manageCache.get(id);
    if (!fresh && c && Date.now() - c.t < maxAge) return c.p;
    const p = fetch(URLS.manage(id), { credentials: 'same-origin' }).then(async (r) => {
      if (!r.ok) throw new Error('TCGplayer answered ' + r.status);
      if (/\/login|\/oauth/i.test(r.url)) throw new SessionError();
      const raw = L.parseManage(await r.text());
      if (!raw || !raw.length) throw new Error('Could not read this product’s listing options.');
      // `rows` shows what you just saved (TCGplayer's database can take a while to catch up); `raw` is what it actually says
      const rows = overlay(raw);
      noteFinishes(id, rows); // every manage read teaches us which printings this card has
      noteOwned(id, rows); // ...and how many of it you currently list
      for (const f of manageHooks) { try { f(id, rows); } catch (e) { /* a listener must never break a read */ } }
      return { rows, raw };
    });
    manageCache.set(id, { t: Date.now(), p });
    if (manageCache.size > 300) manageCache.delete(manageCache.keys().next().value);
    p.catch(() => manageCache.delete(id));
    return p;
  }

  /* ------------------------------------------------------------------ save worker */
  // Up to 3 saves at once, but never two for the same card (quantities are read-then-written).
  // Bulk repricing from the Reprice tab is marked `slow`: one at a time with a pause between, so a big batch goes out
  // at roughly the pace of someone editing listings by hand rather than as a burst. Normal saves are unaffected.
  const SLOW_GAP = 900;
  let active = 0, slowBusy = false, slowNext = 0, slowTimer = 0;
  const busy = new Set();
  function pump() {
    while (active < 3) {
      const gated = slowBusy || Date.now() < slowNext;
      const it = state.queue.slice().reverse().find((x) => x.status === 'pending' && !busy.has(x.productId) && !(x.slow && gated));
      if (!it) break;
      active++; busy.add(it.productId); it.status = 'saving';
      if (it.slow) slowBusy = true;
      saveItem(it).finally(() => {
        active--; busy.delete(it.productId);
        if (it.slow) { slowBusy = false; slowNext = Date.now() + (Number.isFinite(state.s.slowGap) ? state.s.slowGap : SLOW_GAP); }
        pump();
      });
    }
    // more bulk items waiting only on the pause: look again when it ends
    if (!slowTimer && !slowBusy && state.queue.some((x) => x.slow && x.status === 'pending')) {
      slowTimer = setTimeout(() => { slowTimer = 0; pump(); }, Math.max(50, slowNext - Date.now() + 10));
    }
  }

  async function saveItem(it) {
    it.status = 'saving'; it.msg = ''; renderQueue();
    try {
      // Read your current quantity right before writing (cache only if it is a few seconds old).
      // (a repricing change reads fresh: it must see the quantity and price as they are this moment)
      const { rows } = await loadManage(it.productId, { maxAge: it.keepQty || it.guardPrev != null ? 0 : 15000 });
      const row = rows.find((r) => r.sku === it.sku);
      if (!row) throw new Error('That condition is no longer offered for this card.');
      const existing = row.qty || 0;
      // Repricing from the Reprice tab: only the price may change, so leave the quantity exactly as it is right now
      // (it may have sold since the inventory was read), and don't touch a price you've changed by hand since.
      if (it.guardPrev != null && Math.abs((row.price || 0) - it.guardPrev) >= 0.005) {
        it.status = 'error'; it.sent = false;
        it.msg = `Skipped: the price is $${L.fmt(row.price)} on TCGplayer now, not the $${L.fmt(it.guardPrev)} this change started from. Sync your inventory and look again.`;
        renderQueue(); persistLog();
        return;
      }
      if (it.keepQty) it.qty = existing;
      // An add puts more on top of what's listed; an edit (from the Inventory tab) sets the exact quantity.
      // 'entry' (from the Add tab) and 'set' (Inventory edits) put the quantity at exactly what you asked for;
      // only old 'add' items from earlier versions stacked on top.
      const newQty = it.kind === 'add' ? existing + it.qty : it.qty;
      it.delta = newQty - existing;
      it.expectQty = newQty;
      it.before = existing;
      if (state.s.dryRun) {
        console.log('[Quick Add] dry run — would POST', URLS.save, L.buildPayload(row, newQty, it.price));
        it.status = 'dry';
        it.msg = it.kind === 'set' || it.kind === 'entry'
          ? `Would set ×${newQty} at $${L.fmt(it.price)} (now ×${existing} at $${L.fmt(row.price)})`
          : existing ? `Would make it ×${newQty} (you have ×${existing})` : `Would list ×${newQty}`;
      } else {
        const body = L.param(L.buildPayload(row, newQty, it.price));
        it.sent = true;
        const res = await fetch(URLS.save, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', 'X-Requested-With': 'XMLHttpRequest' },
          body,
          credentials: 'same-origin',
        });
        if (!res.ok) throw new Error('TCGplayer answered ' + res.status);
        if (/\/login|\/oauth/i.test(res.url)) throw new SessionError();
        // TCGplayer's database is slow to show a change, so hold this as "checking" for a minute before looking.
        // Meanwhile the app shows what you just saved, so nothing looks stale and a second save starts from the right number.
        it.sentAt = Date.now();
        it.verifyAt = it.sentAt + (Number.isFinite(state.s.verifyDelay) ? state.s.verifyDelay : VERIFY_MS);
        it.status = 'verifying'; it.msg = ''; it.vfail = 0;
        pendingSets.set(it.sku, { id: it.id, qty: newQty, price: it.price, exp: it.sentAt + 5 * 60000 });
        applyLocal(it, rows);
      }
    } catch (e) {
      it.status = 'error';
      it.msg = it.sent ? `${e.message} — not sure it saved. Recheck before retrying.` : e.message;
    }
    renderQueue();
    persistLog();
  }

  const VERIFY_MS = 60000; // how long a save stays "checking" before TCGplayer is asked what it holds
  const fmtCd = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

  /** Right after a send: show the new numbers everywhere, as if TCGplayer had caught up already. */
  function applyLocal(it, rows) {
    manageCache.delete(it.productId);
    const next = rows.map((r) => (r.sku === it.sku ? { ...r, qty: it.expectQty, price: it.price } : r));
    noteOwned(it.productId, next);
    for (const f of manageHooks) { try { f(it.productId, next); } catch (e) { /* ignore */ } }
    // Adding sets the price too, so that restarts the price's age. (A plain qty edit leaves the price as it was.)
    if (it.kind !== 'set' && invRef) invRef.touch(it.sku, it.price);
  }

  async function verifyItem(it) {
    const { raw } = await loadManage(it.productId, { fresh: true });
    const r = raw.find((x) => x.sku === it.sku);
    const okQty = r && (r.qty || 0) === it.expectQty;
    const okPrice = r && Math.abs((r.price || 0) - it.price) < 0.005;
    // From here on the real numbers rule: stop overlaying this save, and refresh everything that showed it.
    const mine = pendingSets.get(it.sku);
    if (mine && mine.id === it.id) pendingSets.delete(it.sku);
    manageCache.delete(it.productId);
    const shown = overlay(raw);
    noteOwned(it.productId, shown);
    for (const f of manageHooks) { try { f(it.productId, shown); } catch (e) { /* ignore */ } }
    if (okQty && okPrice) {
      it.status = 'done';
      it.msg = it.kind === 'set' ? `Updated · ×${it.expectQty} at $${L.fmt(it.price)}`
        : it.kind === 'entry' && it.before > 0 ? `Set ×${it.expectQty} (was ×${it.before})`
        : `Saved ×${it.expectQty}`;
      if (it.kind !== 'set' && invRef) invRef.touch(it.sku, it.price);
    } else {
      // Not an error: TCGplayer often takes a few minutes to show a change. Say so and let them look again.
      it.status = 'unconfirmed';
      it.msg = `TCGplayer ${r && (r.qty || r.price) ? `still shows ×${r.qty || 0} at $${L.fmt(r.price)}` : 'doesn’t show it yet'}. Its database can lag a few minutes, so press Recheck shortly.`;
    }
  }

  /** Once a second: tick the countdowns and confirm anything whose minute is up (a few at a time). */
  const checking = new Set();
  function verifyTick() {
    const now = Date.now();
    if (state.open) root.querySelectorAll('.cd[data-until]').forEach((el) => { el.textContent = fmtCd(Number(el.dataset.until) - now); });
    for (const it of state.queue) {
      if (checking.size >= 3) break;
      if (it.status !== 'verifying' || checking.has(it.id) || (it.verifyAt || 0) > now) continue;
      checking.add(it.id);
      runVerify(it).finally(() => checking.delete(it.id));
    }
  }
  async function runVerify(it) {
    // If you changed this same listing again afterwards, that later save is the one to confirm.
    const later = state.queue.find((x) => x !== it && x.sku === it.sku && x.sent && (x.sentAt || 0) > (it.sentAt || 0) && ['verifying', 'done', 'unconfirmed'].includes(x.status));
    if (later) {
      it.status = 'done'; it.msg = 'Replaced by a later change to the same listing';
    } else {
      try { await verifyItem(it); }
      catch (e) {
        it.vfail = (it.vfail || 0) + 1;
        if (it.vfail >= 6) { it.status = 'error'; it.msg = `${e.message} — couldn’t confirm. Recheck before retrying.`; }
        else it.verifyAt = Date.now() + 15000; // couldn't reach TCGplayer: try again shortly
      }
    }
    renderQueue(); persistLog();
  }
  setInterval(verifyTick, 1000);

  async function persistLog() {
    const keep = state.queue.filter((x) => x.status === 'done' || x.status === 'dry' || x.status === 'verifying' || x.status === 'unconfirmed').slice(0, 1000);
    await store.set('log', keep);
  }

  /* ------------------------------------------------------------------ DOM scaffold */
  const host = document.createElement('div');
  host.id = 'tqa-host';
  host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483646;pointer-events:none;';
  const root = host.attachShadow({ mode: 'open' });

  const CSS = `
:host{all:initial}
*{box-sizing:border-box}
.app,.launcher{--bg:#090b10;--panel:#10131a;--panel2:#161a23;--line:rgba(255,255,255,.075);--text:#e9ecf4;--mute:#8a93a8;--dim:#5d6578;--acc:#8b7cff;--acc2:#52c7f0;--ok:#3ddc97;--warn:#ffb454;--err:#ff6b7a;
  font:14px/1.45 ui-sans-serif,system-ui,"Segoe UI Variable","Segoe UI",Roboto,sans-serif;color:var(--text);-webkit-font-smoothing:antialiased}
.launcher{position:fixed;right:20px;bottom:20px;pointer-events:auto;display:flex;gap:8px;align-items:center;padding:10px 14px;border-radius:999px;background:linear-gradient(135deg,#1b1f2b,#12151d);border:1px solid var(--line);color:var(--text);cursor:pointer;box-shadow:0 10px 30px rgba(0,0,0,.45);font-weight:600;transition:transform .15s,box-shadow .15s}
.launcher:hover{transform:translateY(-2px);box-shadow:0 14px 36px rgba(0,0,0,.55)}
.launcher kbd{font:600 11px ui-monospace,Consolas,monospace;color:var(--mute);background:rgba(255,255,255,.06);border:1px solid var(--line);padding:1px 6px;border-radius:6px}
.bolt{width:8px;height:8px;border-radius:50%;background:linear-gradient(135deg,var(--acc),var(--acc2));box-shadow:0 0 12px var(--acc)}
.app{position:fixed;inset:0;display:none;pointer-events:auto}
.app[data-open="true"]{display:block}
.scrim{position:absolute;inset:0;background:radial-gradient(1200px 700px at 70% -10%,rgba(139,124,255,.14),transparent 60%),#07080c}
.shell{position:absolute;inset:0;margin:auto;width:min(1360px,97vw);height:min(860px,94vh);display:flex;flex-direction:column;background:linear-gradient(180deg,#0f121a,#0a0c12);border:1px solid var(--line);border-radius:20px;box-shadow:0 40px 120px rgba(0,0,0,.6),inset 0 1px 0 rgba(255,255,255,.04);overflow:hidden;animation:pop .2s cubic-bezier(.2,.9,.3,1.1)}
@keyframes fade{from{opacity:0}to{opacity:1}}
@keyframes pop{from{opacity:0;transform:translateY(8px) scale(.985)}to{opacity:1;transform:none}}
header{display:flex;align-items:center;gap:10px;padding:14px 18px;border-bottom:1px solid var(--line);background:rgba(255,255,255,.015)}
.brand{display:flex;gap:9px;align-items:center;font-weight:700;letter-spacing:.2px;margin-right:6px}
.brand .bolt{width:10px;height:10px}
select,input,button{font:inherit;color:inherit}
select,.setq{background:var(--panel2);border:1px solid var(--line);border-radius:10px;padding:8px 11px;color:var(--text);outline:none;transition:border-color .15s,box-shadow .15s}
select:focus,.setq:focus,input.txt:focus{border-color:rgba(139,124,255,.7);box-shadow:0 0 0 3px rgba(139,124,255,.18)}
.setwrap{position:relative;width:min(320px,34vw)}
.setq{width:100%}
.pop{position:absolute;z-index:20;left:0;right:0;top:calc(100% + 6px);max-height:340px;overflow:auto;background:#141824;border:1px solid var(--line);border-radius:12px;padding:6px;box-shadow:0 20px 50px rgba(0,0,0,.6)}
.pop .opt{padding:7px 10px;border-radius:8px;cursor:pointer;display:flex;justify-content:space-between;gap:10px}
.pop .opt.on,.pop .opt:hover{background:rgba(139,124,255,.16)}
.pop .sec{padding:6px 10px 2px;font-size:11px;letter-spacing:.8px;text-transform:uppercase;color:var(--dim)}
.spacer{flex:1}
.mode{border:1px solid var(--line);border-radius:999px;padding:7px 13px;font-weight:700;font-size:12px;letter-spacing:.6px;cursor:pointer;background:var(--panel2);display:flex;gap:8px;align-items:center;transition:background-color .15s,border-color .15s,color .15s}
.mode i{width:8px;height:8px;border-radius:50%;background:var(--warn);box-shadow:0 0 10px var(--warn)}
.mode.live{color:#fff;background:rgba(61,220,151,.14);border-color:rgba(61,220,151,.45)}
.mode.live i{background:var(--ok);box-shadow:0 0 10px var(--ok)}
.mode.arm{background:rgba(255,107,122,.16);border-color:rgba(255,107,122,.5);color:#ffd5da}
.iconbtn{width:34px;height:34px;border-radius:10px;border:1px solid var(--line);background:var(--panel2);cursor:pointer;color:var(--mute);display:grid;place-items:center;transition:background-color .15s,border-color .15s,color .15s}
.iconbtn:hover{color:var(--text);background:#1d2230}
main{flex:1;min-height:0;display:grid;grid-template-columns:minmax(300px,1.05fr) minmax(340px,1.05fr) minmax(280px,.85fr)}
.col{min-height:0;display:flex;flex-direction:column;border-right:1px solid var(--line)}
.col:last-child{border-right:0}
.col.queue{background:rgba(255,255,255,.012)}
.searchbox{padding:16px 16px 10px;display:flex;gap:10px;align-items:center}
.searchbox .txt{flex:1;min-width:0}
.seg{display:flex;flex:none;background:var(--panel2);border:1px solid var(--line);border-radius:11px;padding:3px;gap:2px}
.seg button{width:36px;height:36px;border:0;border-radius:8px;background:transparent;color:var(--dim);cursor:pointer;display:grid;place-items:center;transition:background-color .12s,color .12s}
.seg button:hover{color:var(--text)}
.seg button.on{background:rgba(139,124,255,.26);color:#fff}
.seg svg{width:17px;height:17px;fill:currentColor}
input.txt{width:100%;background:var(--panel2);border:1px solid var(--line);border-radius:12px;padding:12px 14px;font-size:16px;outline:none;color:var(--text);transition:border-color .15s,box-shadow .15s}
input.txt::placeholder{color:var(--dim)}
.results{flex:1;overflow:auto;padding:6px 12px 12px;position:relative}
.res{display:flex;cursor:pointer;border:1px solid transparent;border-radius:12px;contain:layout paint style}
.res:hover{background:rgba(255,255,255,.035)}
.res.on{background:linear-gradient(90deg,rgba(139,124,255,.2),rgba(82,199,240,.07));border-color:rgba(139,124,255,.55)}
.art2{position:relative;flex:none;overflow:hidden;border-radius:6px;background:#1a1e29}
.art2 img{width:100%;height:100%;object-fit:cover;display:block}
.own2{position:absolute;right:4px;top:4px;font:800 10.5px/1 ui-sans-serif,system-ui,sans-serif;color:#04222e;background:var(--acc2);padding:3px 6px;border-radius:999px;box-shadow:0 2px 8px rgba(0,0,0,.45)}
.res .t{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.res .m{color:var(--mute);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.res .grow{min-width:0}
.fin{display:flex;gap:4px;flex:none}
.fb{min-width:19px;height:19px;padding:0 5px;border-radius:6px;font:800 10.5px/19px ui-sans-serif,system-ui,sans-serif;text-align:center;letter-spacing:.3px}
.fb.n,.fb.x{background:rgba(255,255,255,.09);color:#cfd5e3;box-shadow:inset 0 0 0 1px rgba(255,255,255,.1)}
.fb.h{background:linear-gradient(135deg,#ffe9a8,#ffb454);color:#2c1b00}
.fb.r{background:linear-gradient(135deg,#8be6ff,#6f8cff);color:#061331}
.fb.ld{background:rgba(255,255,255,.05);color:transparent;box-shadow:none}
.results.list .res{align-items:center;gap:14px;padding:0 12px;height:84px;margin-bottom:2px}
.results.list .art2{width:48px;height:67px}
.results.list .grow{flex:1}
.results.list .t{font-size:15px}
.results.list .m{font-size:13px;margin-top:1px}
.results.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:12px;align-content:start}
.results.grid>:not(.res){grid-column:1/-1}
.results.grid .res{flex-direction:column;gap:7px;padding:7px;content-visibility:auto;contain-intrinsic-size:auto 128px auto var(--th,240px)}
.results.grid .art2{width:100%;aspect-ratio:5/7;border-radius:7px;box-shadow:0 8px 22px rgba(0,0,0,.45)}
.results.grid .t{font-size:12.5px}
.results.grid .m{font-size:11px}
.results.grid .fin{gap:3px}
.shell.v-grid main{grid-template-columns:minmax(440px,1.45fr) minmax(340px,1fr) minmax(270px,.8fr)}
.badge{font-size:11px;font-weight:700;color:var(--acc2);background:rgba(82,199,240,.12);border:1px solid rgba(82,199,240,.3);padding:2px 8px;border-radius:999px;flex:none}
.empty{display:grid;place-items:center;text-align:center;color:var(--dim);padding:40px 24px;flex:1}
.empty b{display:block;color:var(--mute);font-size:15px;margin-bottom:6px}
.numprog{padding:7px 16px;border-top:1px solid var(--line);color:var(--acc2);font-size:12.5px;font-weight:600}
.hint{padding:9px 16px;border-top:1px solid var(--line);color:var(--dim);font-size:12px;display:flex;gap:14px;flex-wrap:wrap}
kbd{font:600 11px ui-monospace,Consolas,monospace;color:var(--mute);background:rgba(255,255,255,.06);border:1px solid var(--line);padding:1px 6px;border-radius:6px}
.entry{padding:18px;overflow:auto}
.entry .fit{transform-origin:top left}
.head{display:flex;gap:16px}
.art{width:150px;flex:none;border-radius:10px;overflow:hidden;background:#171b26;aspect-ratio:5/7;box-shadow:0 14px 40px rgba(0,0,0,.5)}
.art img{width:100%;height:100%;object-fit:cover;display:block}
.meta h2{margin:0 0 4px;font-size:20px;line-height:1.2}
.meta p{margin:0;color:var(--mute)}
.own{margin-top:10px;display:inline-block;font-size:12.5px;color:var(--warn);background:rgba(255,180,84,.1);border:1px solid rgba(255,180,84,.28);padding:3px 9px;border-radius:8px}
.lbl{margin:18px 0 8px;font-size:11px;letter-spacing:.9px;text-transform:uppercase;color:var(--dim);display:flex;justify-content:space-between}
.chips{display:flex;flex-wrap:wrap;gap:8px}
.chip{border:1px solid var(--line);background:var(--panel2);border-radius:11px;padding:8px 12px;cursor:pointer;min-width:62px;text-align:center;transition:background-color .12s,border-color .12s,color .12s;position:relative}
.chip:hover{border-color:rgba(255,255,255,.18)}
.chip b{display:block;font-size:14px}
.chip small{display:block;color:var(--mute);font-size:11.5px}
.chip .k{position:absolute;top:3px;right:6px;font-size:9.5px;color:var(--dim)}
.chip.on{background:linear-gradient(180deg,rgba(139,124,255,.28),rgba(139,124,255,.12));border-color:rgba(139,124,255,.8);box-shadow:0 0 0 3px rgba(139,124,255,.14)}
.chip.off{opacity:.3;pointer-events:none}
.fields{display:grid;grid-template-columns:96px 1fr;gap:12px}
.fld label{display:block;font-size:11px;letter-spacing:.9px;text-transform:uppercase;color:var(--dim);margin:0 0 6px}
.fld.bad input{border-color:var(--err);box-shadow:0 0 0 3px rgba(255,107,122,.2);animation:shake .25s}
@keyframes shake{25%{transform:translateX(-4px)}75%{transform:translateX(4px)}}
.money{position:relative}
.money span{position:absolute;left:14px;top:50%;transform:translateY(-50%);color:var(--mute);font-size:16px}
.money input{padding-left:28px}
.quick{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
.pill{border:1px solid var(--line);background:var(--panel2);border-radius:999px;padding:5px 11px;font-size:12.5px;color:var(--mute);cursor:pointer;transition:background-color .12s,border-color .12s,color .12s}
.pill:hover{color:var(--text);border-color:rgba(255,255,255,.2)}
.pill.on{color:var(--text);border-color:rgba(139,124,255,.75);background:rgba(139,124,255,.16)}
.quick .cap{font-size:11px;letter-spacing:.7px;text-transform:uppercase;color:var(--dim);align-self:center;margin-right:2px;font-weight:700}
.pill b{color:var(--text);font-weight:600}
.warnline{margin-top:12px;color:var(--warn);font-size:13px;min-height:19px}
.add{margin-top:14px;width:100%;border:0;border-radius:13px;padding:13px;font-weight:700;font-size:15px;color:#0b0c12;cursor:pointer;background:linear-gradient(135deg,var(--acc),var(--acc2));box-shadow:0 10px 28px rgba(139,124,255,.32);transition:transform .12s,filter .12s}
.add:hover{filter:brightness(1.08)}
.add:active{transform:scale(.99)}
.add kbd{background:rgba(0,0,0,.18);border-color:rgba(0,0,0,.2);color:#0b0c12;margin-left:6px}
.keys{margin-top:12px;color:var(--dim);font-size:12px;display:flex;gap:12px;flex-wrap:wrap}
.sk{border-radius:10px;background:linear-gradient(90deg,#171b26 25%,#202638 50%,#171b26 75%);background-size:200% 100%;animation:sh 1.2s infinite linear}
@keyframes sh{to{background-position:-200% 0}}
.qhead{padding:16px 16px 6px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:4px 10px}
.qhead h3{margin:0;font-size:14px}
.qhead small{color:var(--mute);font-variant-numeric:tabular-nums}
.qt{display:flex;align-items:center;gap:8px}
.qbtn{display:inline-grid;place-items:center;width:26px;height:26px;padding:0;border-radius:8px;border:1px solid var(--line);background:var(--panel2);color:var(--mute);cursor:pointer}
.qbtn:hover:not(:disabled){color:var(--text);border-color:rgba(255,255,255,.25)}
.qbtn:disabled{opacity:.35;cursor:default}
.qbtn svg{width:14px;height:14px}
.qbtn.busy svg{animation:spin .8s infinite linear}
.since{padding:0 16px 8px;display:flex;gap:6px;align-items:center;flex-wrap:wrap;font-size:11.5px;color:var(--dim)}
.since .lnk{background:none;border:0;padding:0;font:inherit;color:var(--mute);cursor:pointer;text-decoration:underline dotted}
.since .lnk:hover{color:var(--text)}
.since input{background:var(--panel2);border:1px solid var(--line);color:var(--text);border-radius:6px;font:inherit;padding:2px 4px;color-scheme:dark}
.qi.old{opacity:.6}
.qi .ts{color:var(--dim);font-size:10.5px;margin-left:6px;white-space:nowrap;font-variant-numeric:tabular-nums}
.stats{padding:0 16px 10px;display:flex;gap:8px;flex-wrap:wrap}
.stat{font-size:12px;color:var(--mute);background:var(--panel2);border:1px solid var(--line);padding:3px 9px;border-radius:999px}
.stat b{color:var(--text)}
.qlist{flex:1;overflow:auto;padding:0 10px 10px}
.qi{display:flex;gap:10px;align-items:center;padding:9px 10px;border-radius:12px;border:1px solid var(--line);background:var(--panel);margin-bottom:8px;animation:slide .2s ease}
@keyframes slide{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}
.qi img{width:32px;height:44px;border-radius:4px;object-fit:cover;flex:none;background:#1a1e29}
.qi .grow{flex:1;min-width:0}
.qi .t{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:13.5px}
.qi .m{color:var(--mute);font-size:12px}
.qi .msg{font-size:12px;margin-top:2px}
.st{width:22px;height:22px;border-radius:50%;display:grid;place-items:center;flex:none;font-size:12px;font-weight:800}
.st.pending{border:2px solid var(--dim);animation:pulse 1.2s infinite}
.st.saving{border:2px solid var(--acc2);border-top-color:transparent;animation:spin .7s infinite linear}
.st.done{background:rgba(61,220,151,.18);color:var(--ok)}
.st.dry{background:rgba(255,180,84,.16);color:var(--warn)}
.st.error{background:rgba(255,107,122,.18);color:var(--err)}
.st.verifying{background:rgba(82,199,240,.14);box-shadow:0 0 0 2px rgba(82,199,240,.5);animation:ring 1.6s infinite ease-in-out}
.st.unconfirmed{background:rgba(255,180,84,.18);color:var(--warn)}
@keyframes ring{50%{box-shadow:0 0 0 5px rgba(82,199,240,.12)}}
.qi.unconfirmed{border-color:rgba(255,180,84,.4)}
.qi .msg .cd{font-variant-numeric:tabular-nums;color:var(--acc2)}
@keyframes spin{to{transform:rotate(360deg)}}
@keyframes pulse{50%{opacity:.35}}
.qi.error{border-color:rgba(255,107,122,.4)}
.qi .msg.e{color:var(--err)} .qi .msg.o{color:var(--ok)} .qi .msg.w{color:var(--warn)}
.mini{border:1px solid var(--line);background:var(--panel2);border-radius:8px;padding:4px 9px;font-size:12px;cursor:pointer;color:var(--text)}
.mini:hover{border-color:rgba(255,255,255,.25)}
.toast{position:absolute;left:50%;bottom:22px;transform:translate(-50%,16px);opacity:0;background:#1c2130;border:1px solid var(--line);padding:10px 16px;border-radius:12px;box-shadow:0 14px 40px rgba(0,0,0,.5);transition:opacity .2s,transform .2s;pointer-events:none;max-width:80%}
.toast.show{opacity:1;transform:translate(-50%,0)}
.settings{position:absolute;right:18px;top:62px;z-index:30;width:300px;background:#141824;border:1px solid var(--line);border-radius:14px;padding:14px;box-shadow:0 24px 60px rgba(0,0,0,.6)}
.settings h4{margin:0 0 10px;font-size:13px}
.settings .row{display:flex;justify-content:space-between;align-items:center;gap:10px;margin:9px 0;color:var(--mute);font-size:13px}
.settings input{width:90px;background:var(--panel2);border:1px solid var(--line);border-radius:8px;padding:6px 8px;outline:none}
.settings select{padding:6px 8px}
.err{color:var(--err);padding:14px 18px}
::-webkit-scrollbar{width:10px;height:10px}::-webkit-scrollbar-thumb{background:rgba(255,255,255,.1);border-radius:10px;border:2px solid transparent;background-clip:content-box}
.tabs{display:flex;gap:2px;background:var(--panel2);border:1px solid var(--line);border-radius:11px;padding:3px}
.tabs button{border:0;background:transparent;color:var(--mute);padding:7px 16px;border-radius:8px;font-weight:700;cursor:pointer;transition:background-color .12s,color .12s}
.tabs button:hover{color:var(--text)}
.tabs button.on{background:rgba(139,124,255,.28);color:#fff}
.modes{display:flex;gap:2px;background:var(--panel2);border:1px solid var(--line);border-radius:11px;padding:3px}
.modes button{border:0;background:transparent;color:var(--mute);padding:7px 16px;border-radius:8px;font-weight:800;cursor:pointer;transition:background-color .12s,color .12s}
.modes button:hover{color:var(--text)}
.modes button.on{background:linear-gradient(135deg,rgba(139,124,255,.45),rgba(82,199,240,.3));color:#fff}
.shell[data-tab="buy"] #tabs,.shell[data-host="www"] #tabs{display:none}
.invview{display:none;grid-column:1/3;min-width:0}
.shell[data-tab="inv"] .searchcol,.shell[data-tab="inv"] .entry{display:none}
.shell[data-tab="inv"] .invview{display:flex}
.shell[data-tab="inv"] #game,.shell[data-tab="inv"] .setwrap{display:none}
.res.old{border-color:#ff4d5e;background:linear-gradient(135deg,rgba(255,77,94,.22),rgba(255,140,0,.1));box-shadow:0 0 0 1px rgba(255,77,94,.55),0 0 22px rgba(255,77,94,.3)}
.res.old.on{border-color:#fff}
.res.tn{border-color:rgba(61,220,151,.5);background:rgba(61,220,151,.08)}
.res.tn.on{border-color:rgba(61,220,151,.95)}
.ownrow{display:flex;gap:4px;flex-wrap:wrap;margin-top:4px}
.ownrow:empty{display:none}
.op{font:800 10px/1 ui-sans-serif,system-ui,sans-serif;letter-spacing:.4px;text-transform:uppercase;padding:4px 7px;border-radius:6px;white-space:nowrap}
.op.old{background:#ff4d5e;color:#fff;box-shadow:0 0 12px rgba(255,77,94,.55)}
.ls{font-size:11px;font-weight:700;color:var(--acc2);opacity:.9;letter-spacing:.2px;flex-basis:100%;line-height:1.3}
.have{margin:2px 0 6px;padding:10px 12px;border:1px solid rgba(82,199,240,.35);background:rgba(82,199,240,.07);border-radius:12px}
.have.none{border-color:var(--line);background:transparent;color:var(--dim);font-size:12.5px}
.have .ht{font-size:11px;letter-spacing:.9px;text-transform:uppercase;color:var(--acc2);font-weight:800;margin-bottom:6px}
.have .hr{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:4px 0}
.have .hf{font-weight:700;font-size:12.5px;min-width:96px}
.hp{font:inherit;font-size:12.5px;color:var(--text);background:var(--panel2);border:1px solid var(--line);border-radius:8px;padding:4px 9px;cursor:pointer}
.hp:hover{border-color:rgba(255,255,255,.3)}
.hp b{color:var(--acc2)}
.hp i{font-style:normal;color:var(--mute);margin-left:3px}
.hp.old{border-color:#ff4d5e;background:rgba(255,77,94,.14)}
.hp.tn{border-color:rgba(61,220,151,.5);background:rgba(61,220,151,.1)}
.chip small .hv{color:var(--acc2)}
.chip.have-it{box-shadow:inset 0 -2px 0 var(--acc2)}
.op.tn{background:rgba(61,220,151,.18);color:#6ff0b6;box-shadow:inset 0 0 0 1px rgba(61,220,151,.45)}
.banner{border-radius:12px;padding:11px 13px;margin:0 0 14px;display:flex;flex-direction:column;gap:3px}
.banner b{font-size:14px}
.banner span{font-size:12.5px}
.banner em{font-size:12px;font-style:normal;opacity:.85}
.banner.old{background:linear-gradient(135deg,rgba(255,77,94,.3),rgba(255,140,0,.16));border:1px solid #ff4d5e;color:#ffe3e6;box-shadow:0 0 0 1px rgba(255,77,94,.35),0 8px 28px rgba(255,77,94,.22)}
.banner.tn{background:rgba(61,220,151,.1);border:1px solid rgba(61,220,151,.4);color:#c9f7e2}
.chip .q{position:absolute;left:-6px;top:-8px;z-index:1;box-shadow:0 2px 8px rgba(0,0,0,.45);font:800 9.5px/1 ui-sans-serif,system-ui,sans-serif;font-style:normal;padding:2px 4px;border-radius:5px}
.chip .q.old{background:#ff4d5e;color:#fff}
.chip .q.tn{background:rgba(61,220,151,.25);color:#6ff0b6}
.qi .ek{font-size:9.5px;letter-spacing:.6px;color:var(--acc);margin-right:2px}
.qi{cursor:pointer}
.qi:hover{border-color:rgba(139,124,255,.5);background:var(--panel2)}
.qhint{margin-top:10px;font-size:12.5px;color:var(--acc2);min-height:0}
.qhint:empty{display:none}
.qhint b{color:var(--text)}
.launcher[hidden]{display:none}
.launcher.l2{right:208px}
@media (max-width:1000px){.invview{grid-column:auto}}
@media (max-width:1000px){main,.shell.v-grid main{grid-template-columns:1fr;overflow:auto}.col{border-right:0;border-bottom:1px solid var(--line);min-height:380px}}
`;
  try {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(CSS + (globalThis.TQA_INV ? TQA_INV.CSS : '') + (globalThis.TQA_BUY ? TQA_BUY.CSS : '') + (globalThis.TQA_REP ? TQA_REP.CSS : ''));
    root.adoptedStyleSheets = [sheet];
  } catch (e) {
    const st = document.createElement('style');
    st.textContent = CSS + (globalThis.TQA_INV ? TQA_INV.CSS : '') + (globalThis.TQA_BUY ? TQA_BUY.CSS : '') + (globalThis.TQA_REP ? TQA_REP.CSS : '');
    root.appendChild(st);
  }

  const wrap = document.createElement('div');
  wrap.innerHTML = `
<button class="launcher l2" id="launcher2" type="button" hidden title="Show this card's listings in your buyer tab"><span class="bolt"></span>Open in Buyer ↗</button>
<button class="launcher" id="launcher" type="button"><span class="bolt"></span>Quick Add <kbd>Alt+Q</kbd></button>
<div class="app" id="app" data-open="false">
  <div class="scrim" id="scrim"></div>
  <div class="shell" role="dialog" aria-label="TCGplayer Quick Add">
    <header>
      <div class="brand"><span class="bolt"></span>Quick Add</div>
      <div class="modes" id="modes" role="tablist">
        <button type="button" data-mode="seller" title="Add and manage your listings (Alt+S)">Seller</button>
        <button type="button" data-mode="buyer" title="Compare listings as a buyer (Alt+B)">Buyer</button>
      </div>
      <div class="tabs" id="tabs" role="tablist">
        <button type="button" data-tab="add" title="Add cards (Alt+A)">Add</button>
        <button type="button" data-tab="inv" title="Your inventory (Alt+I)">Inventory</button>
        <button type="button" data-tab="rep" title="Reprice: export, have an assistant review, import, apply (Alt+R)">Reprice</button>
      </div>
      <select id="game" aria-label="Game"></select>
      <div class="setwrap">
        <input class="setq" id="setq" placeholder="All sets — type to pick a set" autocomplete="off" spellcheck="false">
        <div class="pop" id="setlist" hidden></div>
      </div>
      <div class="spacer"></div>
      <button class="mode" id="mode" type="button"></button>
      <button class="iconbtn" id="gear" type="button" title="Pricing rules">⚙</button>
      <button class="iconbtn" id="close" type="button" title="Close (Esc)">✕</button>
    </header>
    <main>
      <section class="col searchcol">
        <div class="searchbox"><input class="txt" id="q" placeholder="Name or number (63, 063/193, sv02 63)…" autocomplete="off" spellcheck="false">
          <div class="seg" id="viewseg" role="group" aria-label="View">
            <button type="button" data-view="grid" title="Grid (Alt+G)"><svg viewBox="0 0 16 16"><rect x="1.5" y="1.5" width="5.5" height="5.5" rx="1.2"/><rect x="9" y="1.5" width="5.5" height="5.5" rx="1.2"/><rect x="1.5" y="9" width="5.5" height="5.5" rx="1.2"/><rect x="9" y="9" width="5.5" height="5.5" rx="1.2"/></svg></button>
            <button type="button" data-view="list" title="List (Alt+G)"><svg viewBox="0 0 16 16"><rect x="1.5" y="2.5" width="13" height="2.4" rx="1.1"/><rect x="1.5" y="6.8" width="13" height="2.4" rx="1.1"/><rect x="1.5" y="11.1" width="13" height="2.4" rx="1.1"/></svg></button>
          </div></div>
        <div class="results" id="results"></div>
        <div class="numprog" id="numprog" hidden></div>
        <div class="hint"><span><kbd>↑</kbd><kbd>↓</kbd><kbd>←</kbd><kbd>→</kbd> move</span><span><kbd>Enter</kbd> pick</span><span><kbd>Alt+G</kbd> grid / list</span><span><kbd>Esc</kbd> close</span></div>
      </section>
      <section class="col entry" id="entry"></section>
      <section class="col invview" id="invview"></section>
      <section class="col repview" id="repview"></section>
      <section class="buyview" id="buyview"></section>
      <section class="col queue">
        <div class="qhead"><div class="qt"><h3>This session</h3><button type="button" class="qbtn" id="checkall" title="Check all pending saves with TCGplayer" aria-label="Check all pending saves with TCGplayer"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M13.5 8a5.5 5.5 0 1 1-1.8-4.07"/><path d="M13.5 2.5v3h-3"/></svg></button><button type="button" class="qbtn" id="exportcsv" title="Export every price you’ve entered as a CSV file" aria-label="Export prices as CSV"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2v8M4.8 7 8 10.2 11.2 7M2.5 13.5h11"/></svg></button></div><small id="qtotal"></small></div>
        <div class="since"><span>Since</span><button type="button" class="lnk" id="since" title="Backdate this session to count earlier saves"></button><input type="datetime-local" id="sinceIn" hidden><button type="button" class="mini" id="sinceAuto" hidden title="Go back to starting at the usual hour">Auto</button></div>
        <div class="stats" id="stats"></div>
        <div class="qlist" id="qlist"></div>
      </section>
    </main>
    <div class="settings" id="settings" hidden>
      <h4>Pricing rules</h4>
      <div class="row">Start price from<select id="ps"><option value="market">Market price</option><option value="lowest">Lowest listing</option><option value="none">Blank</option></select></div>
      <div class="row">Percent of that<input id="pm" inputmode="numeric"></div>
      <div class="row"><label for="of" style="cursor:pointer;flex:1">Cards I list come first in search</label><input id="of" type="checkbox" style="width:auto;accent-color:#8b7cff"></div>
      <div class="row" title="Needs a tcgplayer.com tab open with the extension on it (a split window works well). It never opens new tabs by itself."><label for="ab" style="cursor:pointer;flex:1">Show the card in my buyer tab when I pick it</label><input id="ab" type="checkbox" style="width:auto;accent-color:#8b7cff"></div>
      <div class="row">Never below $<input id="pmin" inputmode="decimal"></div>
      <div class="row" style="cursor:pointer" title="e.g. 98% of $0.19 is still $0.19, so this makes it $0.18. Never goes below $0.01. Only applies when the percent is under 100."><label for="sc" style="cursor:pointer;flex:1">If the % changes nothing, take 1¢ off</label><input id="sc" type="checkbox" style="width:auto;accent-color:#8b7cff"></div>
      <div class="row">"Tonight" starts at (hour)<input id="nh" inputmode="numeric"></div>
      <div class="row">Price is outdated after (days)<input id="od" inputmode="numeric"></div>
      <div class="row">Current prices were set on<input id="pb" type="date" style="width:128px"></div>
      <div class="row">Default finish<select id="df"><option value="">Card's first</option><option>Normal</option><option>Holofoil</option><option>Reverse Holofoil</option><option>1st Edition Normal</option><option>1st Edition Holofoil</option></select></div>
      <div class="row">Default condition<select id="dc"><option>NM</option><option>LP</option><option>MP</option><option>HP</option><option>DMG</option></select></div>
    </div>
    <div class="toast" id="toast"></div>
  </div>
</div>`;
  root.append(...wrap.childNodes);
  const $ = (id) => root.getElementById(id);

  /* ------------------------------------------------------------------ helpers */
  let toastT;
  function toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove('show'), 2200);
  }
  function saveSettings() { store.set('settings', state.s); }

  /* ------------------------------------------------------------------ seller tab <-> your open buyer tab
   * All your tabs share the extension's storage, so the seller side can drop a request there and the buyer tab
   * (any www.tcgplayer.com tab with the overlay) picks it up. The buyer tab that's on screen announces itself every
   * few seconds; if none has, we open one. */
  const bus = {
    on(key, fn) {
      try {
        if (globalThis.chrome?.storage?.onChanged) {
          chrome.storage.onChanged.addListener((chg, area) => { if (area === 'local' && chg[key]) fn(chg[key].newValue); });
          return;
        }
      } catch (e) { /* fall through */ }
      window.addEventListener('storage', (e) => { if (e.key === 'tqa:' + key && e.newValue) { try { fn(JSON.parse(e.newValue)); } catch (_) { /* ignore */ } } });
    },
  };
  const myTabId = uid();
  /** msg: {type:'product', id, n, s, r, num, line} or {type:'search', q} */
  async function sendToBuyer(msg, { quiet = false } = {}) {
    const alive = await store.get('buyerAlive', null);
    if (alive && alive.id && Date.now() - alive.ts < 9000) {
      await store.set('buyerReq', { ...msg, to: alive.id, t: Date.now(), nonce: uid() });
      if (!quiet) toast('Sent to your buyer tab');
      return 'sent';
    }
    if (quiet) return 'none'; // automatic sends never open tabs
    const url = msg.type === 'search'
      ? `https://www.tcgplayer.com/?tqa=buy&tqa_q=${encodeURIComponent(msg.q || '')}`
      : `https://www.tcgplayer.com/product/${msg.id}?Language=English&tqa=buy${msg.printing ? '&tqa_print=' + encodeURIComponent(msg.printing) : ''}${msg.cond ? '&tqa_cond=' + encodeURIComponent(msg.cond) : ''}`;
    window.open(url, '_blank', 'noopener');
    toast('No buyer tab is open yet, so I opened one');
    return 'opened';
  }
  let lastBuyerNonce = '';
  function startBuyerListener() {
    const beat = () => { if (document.visibilityState === 'visible') store.set('buyerAlive', { id: myTabId, ts: Date.now() }); };
    beat(); setInterval(beat, 3000);
    document.addEventListener('visibilitychange', beat);
    window.addEventListener('focus', beat);
    bus.on('buyerReq', (req) => {
      if (!req || req.to !== myTabId || req.nonce === lastBuyerNonce || Date.now() - req.t > 20000) return;
      lastBuyerNonce = req.nonce;
      openApp();
      if (req.type === 'search') buy.prefill(req.q || '');
      else buy.openProduct({ id: req.id, n: req.n || 'Card ' + req.id, s: req.s || '', r: req.r || '', num: req.num || '', line: req.line || '' }, { printing: req.printing || '', cond: req.cond || '', sort: req.sort || '' });
      toast('Opened from your seller tab');
    });
  }

  /* ------------------------------------------------------------------ header: game, set, mode */
  function renderHeader() {
    $('game').innerHTML = GAMES.map((g) => `<option value="${g.id}" ${g.id === state.s.cat ? 'selected' : ''}>${esc(g.name)}</option>`).join('');
    $('setq').value = state.s.setName || '';
    renderMode();
  }
  let armTimer;
  function renderMode(arm) {
    const b = $('mode');
    b.className = 'mode' + (state.s.dryRun ? '' : ' live') + (arm ? ' arm' : '');
    b.innerHTML = arm
      ? '<i></i>Click again to go LIVE'
      : state.s.dryRun
      ? '<i></i>DRY RUN · nothing is sent'
      : '<i></i>LIVE · saving to TCGplayer';
    if (typeof rep !== 'undefined' && rep && !arm) rep.render(); // the Reprice tab says whether Apply is a dry run
  }
  function toggleMode() {
    if (!state.s.dryRun) { state.s.dryRun = true; saveSettings(); renderMode(); toast('Dry run: nothing will be sent'); return; }
    if (!$('mode').classList.contains('arm')) {
      renderMode(true);
      armTimer = setTimeout(() => renderMode(false), 4000);
      return;
    }
    clearTimeout(armTimer);
    state.s.dryRun = false; saveSettings(); renderMode();
    toast('LIVE: cards you add are saved to your TCGplayer inventory');
  }

  const setUI = { open: false, active: 0, items: [] };
  function renderSetList() {
    const q = $('setq').value.trim().toLowerCase();
    const recents = (state.s.recents[state.s.cat] || []).filter((r) => !q || r.name.toLowerCase().includes(q));
    const rest = state.sets.filter((s) => !q || s.name.toLowerCase().includes(q)).slice(0, 120);
    // "All sets" only when nothing is typed, so Enter on a filtered list picks the first real match.
    const items = [...(q ? [] : [{ id: 0, name: 'All sets', all: true }]), ...recents.map((r) => ({ ...r, rec: true })), ...rest];
    setUI.items = items;
    setUI.active = Math.max(0, Math.min(setUI.active, items.length - 1));
    let html = '', lastSec = '';
    items.forEach((it, i) => {
      const sec = it.all ? '' : it.rec ? 'Recent' : 'All sets';
      if (sec && sec !== lastSec) { html += `<div class="sec">${sec}</div>`; lastSec = sec; }
      html += `<div class="opt ${i === setUI.active ? 'on' : ''}" data-i="${i}">${esc(it.name)}</div>`;
    });
    const el = $('setlist');
    el.innerHTML = html || '<div class="sec">No sets match</div>';
    el.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
  }
  function moveSetActive(d) {
    if (!setUI.items.length) return;
    const el = $('setlist');
    el.querySelector('.opt.on')?.classList.remove('on');
    setUI.active = Math.max(0, Math.min(setUI.items.length - 1, setUI.active + d));
    const n = el.querySelector(`.opt[data-i="${setUI.active}"]`);
    if (!n) return;
    n.classList.add('on');
    if (n.offsetTop < el.scrollTop + 4) el.scrollTop = Math.max(0, n.offsetTop - 28);
    else if (n.offsetTop + n.offsetHeight > el.scrollTop + el.clientHeight) el.scrollTop = n.offsetTop + n.offsetHeight - el.clientHeight + 6;
  }
  function openSetList() { setUI.open = true; setUI.active = 0; $('setlist').hidden = false; renderSetList(); }
  function closeSetList() { setUI.open = false; $('setlist').hidden = true; $('setq').value = state.s.setName || ''; }
  async function chooseSet(it) {
    state.s.setId = it.all ? 0 : it.id;
    state.s.setName = it.all ? '' : it.name;
    if (!it.all) {
      const rec = (state.s.recents[state.s.cat] || []).filter((r) => r.id !== it.id);
      rec.unshift({ id: it.id, name: it.name });
      state.s.recents[state.s.cat] = rec.slice(0, 6);
    }
    saveSettings();
    closeSetList();
    $('q').value = ''; state.q = '';
    await refreshPool();
    $('q').focus();
  }

  async function refreshPool() {
    const { cat, setId } = state.s;
    state.active = 0;
    if (!setId) { state.pool = null; state.results = []; state.searchErr = ''; renderResults(); return; }
    state.loadingSet = true; state.searchErr = ''; renderResults();
    try {
      const pool = await loadSetProducts(cat, setId);
      if (state.s.cat === cat && state.s.setId === setId) { state.pool = pool; refreshOwned(pool.map((p) => p.id)); }
    } catch (e) {
      state.searchErr = e.message; state.pool = null;
    }
    state.loadingSet = false;
    runSearch();
  }

  /* ------------------------------------------------------------------ search + results */
  let gTimer;
  const setProg = (t) => { const el = $('numprog'); if (el) { el.textContent = t; el.hidden = !t; } };
  function runSearch() {
    setProg('');
    const q = state.q.trim();
    if (state.pool) {
      state.raw = L.rankPool(state.pool, q, q ? 300 : 5000);
      state.results = q ? applyOwnedFirst(state.raw) : state.raw; // browsing the whole set keeps number order
      state.active = 0;
      renderResults();
      prefetchActive();
      return;
    }
    clearTimeout(gTimer);
    const isNum = !!parseNumberQuery(q);
    if (q.length < (isNum ? 1 : 2)) { state.results = []; state.globalBusy = false; state.numHint = ''; renderResults(); return; }
    state.globalBusy = true; renderResults();
    gTimer = setTimeout(async () => {
      try {
        // a number with a total ("073/103") may have to read many sets: show cards as they're found, with progress
        const partial = (found, done, total) => {
          if (state.q.trim() !== q) return;
          setProg(total ? `Looking through every set… ${done} of ${total}` : '');
          const cur = state.raw || [];
          if (found.length === cur.length && found.every((p, i) => p === cur[i])) return;
          state.raw = found; state.results = applyOwnedFirst(found); state.active = 0;
          renderResults();
        };
        const res = await smartSearch(q, partial);
        setProg('');
        if (state.q.trim() !== q) return;
        state.raw = res; state.results = applyOwnedFirst(res); state.active = 0; state.searchErr = '';
        refreshOwned(res.map((p) => p.id));
      } catch (e) {
        setProg('');
        if (e.name === 'AbortError') return;
        state.searchErr = e.message; state.results = [];
      }
      state.globalBusy = false;
      renderResults();
      prefetchActive();
    }, isNum ? 80 : 170);
  }

  function renderResults() {
    const el = $('results');
    el.className = 'results ' + state.s.view;
    io?.disconnect(); visibleIdx.clear();
    if (state.searchErr) { el.innerHTML = `<div class="err">${esc(state.searchErr)}</div>`; return; }
    if (state.loadingSet) { el.innerHTML = `<div class="empty"><div><b>Loading ${esc(state.s.setName)}…</b>One moment, then search is instant.</div></div>`; return; }
    if (!state.pool && state.q.trim().length < 2 && !parseNumberQuery(state.q)) {
      el.innerHTML = `<div class="empty"><div><b>Pick a set to go fastest</b>Choose a set above and the whole set loads once, so searching by name or number is instant. Or type a name to search everything, or a set and number like “sv02 63” or “base 4”.</div></div>`;
      return;
    }
    if (state.globalBusy && !state.results.length) { el.innerHTML = '<div style="padding:10px">' + '<div class="sk" style="height:64px;margin:6px 0"></div>'.repeat(5) + '</div>'; return; }
    if (!state.results.length) { el.innerHTML = `<div class="empty"><div><b>No matches</b>${esc(state.pool ? '' : state.numHint || '') || 'Try a different name or number.'}</div></div>`; return; }
    // Rows render in chunks; a keypress only touches two nodes. Works for both grid tiles and list rows.
    state.shown = Math.min(state.results.length, Math.max(CHUNK, state.active + 1));
    el.innerHTML = rowsHTML(0, state.shown);
    el.scrollTop = 0;
    state.activeEl = el.children[state.active] || null;
    measureTile();
    if (state.active > 0) scrollToActive();
    resetObserver();
    watchRows(0, state.shown);
  }
  // Off-screen grid tiles are skipped by the browser (content-visibility); tell it how tall a tile really is.
  function measureTile() {
    const el = $('results'), c = el.children[0];
    if (state.s.view === 'grid' && c && c.classList.contains('res') && c.offsetHeight) el.style.setProperty('--th', c.offsetHeight + 'px');
  }
  window.addEventListener('resize', () => { if (state.open) measureTile(); }, { passive: true });
  const CHUNK = 36;
  let moreQueued = false;
  const rowsHTML = (from, to) => {
    const showSet = !state.pool;
    let h = '';
    for (let i = from; i < to; i++) {
      const p = state.results[i];
      h += `<div class="res${i === state.active ? ' on' : ''}${ownClass(p.id)}" data-i="${i}" data-pid="${p.id}" data-own="${ownSig(p.id)}"><div class="art2"><img loading="lazy" decoding="async" src="${img(p.id, 200)}" alt=""></div><div class="grow"><div class="t">${esc(p.n)}</div><div class="m">${esc(p.num ? '#' + p.num : '—')}${p.r ? ' · ' + esc(p.r) : ''}${showSet ? ' · ' + esc(p.s) : ''}</div><div class="ownrow">${ownPills(p.id)}</div></div><div class="fin">${badgesHTML(p.id)}</div></div>`;
    }
    return h;
  };
  function moreRows(upTo) {
    const end = Math.min(state.results.length, Math.max(upTo, state.shown + CHUNK));
    if (end <= state.shown) return;
    const from = state.shown;
    $('results').insertAdjacentHTML('beforeend', rowsHTML(from, end));
    state.shown = end;
    watchRows(from, end);
  }
  function scrollToActive() {
    const el = $('results'), n = state.activeEl;
    if (!n) return;
    const top = n.offsetTop, bottom = top + n.offsetHeight, st = el.scrollTop, ch = el.clientHeight;
    if (top < st + 6) el.scrollTop = Math.max(0, top - 12);
    else if (bottom > st + ch - 6) el.scrollTop = bottom - ch + 12;
  }
  function setActive(i) {
    if (!state.results.length) return;
    i = Math.max(0, Math.min(state.results.length - 1, i));
    if (i >= state.shown) moreRows(i + 1);
    const el = $('results');
    state.activeEl?.classList.remove('on');
    state.active = i;
    state.activeEl = el.children[i] || null;
    state.activeEl?.classList.add('on');
    scrollToActive();
    prefetchActive();
    scheduleFinishes();
    // Render the next chunk ahead of time, off the keypress, so holding an arrow key never stalls at the edge.
    if (!moreQueued && state.shown < state.results.length && i >= state.shown - 18) {
      moreQueued = true;
      setTimeout(() => { moreQueued = false; moreRows(state.shown + CHUNK); }, 0);
    }
  }
  function gridCols() {
    if (state.s.view !== 'grid') return 1;
    const ch = $('results').children;
    if (!ch.length || !ch[0].classList.contains('res')) return 1;
    const t = ch[0].offsetTop;
    let c = 0;
    while (c < ch.length && ch[c].offsetTop === t) c++;
    return Math.max(1, c);
  }
  function syncView() {
    root.querySelector('.shell').classList.toggle('v-grid', state.s.view === 'grid');
    root.querySelectorAll('#viewseg button').forEach((b) => b.classList.toggle('on', b.dataset.view === state.s.view));
  }
  function setView(v) {
    if (state.s.view === v) return;
    state.s.view = v;
    saveSettings();
    syncView();
    renderResults();
  }

  /* ---- finish badges (N / H / R): learned from each card's manage page, cached, fetched only for what you can see */
  const finKnown = new Map(); // productId -> ['Normal','Holofoil','Reverse Holofoil']
  const finInflight = new Set();
  const finFailed = new Map();
  let finDirty = false, finSaveT, finPending = [], finActive = 0, finT;
  function noteFinishes(id, rows) {
    const names = [...new Set(rows.map((r) => r.finish))];
    const prev = finKnown.get(id);
    if (prev && prev.join('|') === names.join('|')) return;
    finKnown.set(id, names);
    finDirty = true;
    clearTimeout(finSaveT);
    finSaveT = setTimeout(() => { if (finDirty) { finDirty = false; store.set('finishes', Object.fromEntries(finKnown)); } }, 2500);
    paintFinishes(id);
  }
  function badgesHTML(id) {
    const f = finKnown.get(id);
    if (!f) return '<span class="fb ld">·</span><span class="fb ld">·</span>';
    return f.map(L.finishBadge).sort((a, b) => a.rank - b.rank).map((b) => `<span class="fb ${b.kind}" title="${esc(b.title)}">${esc(b.code)}</span>`).join('');
  }
  function paintFinishes(id) {
    root.querySelectorAll(`.res[data-pid="${id}"] .fin`).forEach((el) => { el.innerHTML = badgesHTML(id); });
  }
  const visibleIdx = new Set();
  let io = null;
  function resetObserver() {
    io?.disconnect();
    visibleIdx.clear();
    if (typeof IntersectionObserver === 'undefined') return;
    io = new IntersectionObserver((entries) => {
      for (const en of entries) {
        const i = Number(en.target.dataset.i);
        if (en.isIntersecting) visibleIdx.add(i); else visibleIdx.delete(i);
      }
      scheduleFinishes();
    }, { root: $('results'), rootMargin: '120px 0px' });
  }
  function watchRows(from, to) {
    if (!io) return;
    const ch = $('results').children;
    for (let i = from; i < to; i++) if (ch[i]) io.observe(ch[i]);
  }
  function scheduleFinishes() {
    clearTimeout(finT);
    finT = setTimeout(() => {
      const ids = [];
      const act = state.results[state.active];
      if (act) ids.push(act.id);
      [...visibleIdx].sort((a, b) => a - b).forEach((i) => { const p = state.results[i]; if (p && !ids.includes(p.id)) ids.push(p.id); });
      finPending = ids.filter((id) => !finKnown.has(id));
      pumpFinishes();
    }, 150);
  }
  function pumpFinishes() {
    while (finActive < 3 && finPending.length) {
      const id = finPending.shift();
      if (finKnown.has(id) || finInflight.has(id) || Date.now() - (finFailed.get(id) || 0) < 30000) continue;
      finActive++; finInflight.add(id);
      loadManage(id).catch(() => finFailed.set(id, Date.now())).finally(() => { finActive--; finInflight.delete(id); pumpFinishes(); });
    }
  }
  let pfT;
  const preloaded = new Set();
  function prefetchActive() {
    clearTimeout(pfT);
    const p = state.results[state.active];
    if (!p) return;
    pfT = setTimeout(() => {
      loadManage(p.id).catch(() => {});
      if (!preloaded.has(p.id)) { preloaded.add(p.id); new Image().src = img(p.id, 400); }
    }, 90);
  }

  /* ------------------------------------------------------------------ entry panel */
  function curRow() {
    const s = state.sel;
    if (!s || !s.rows) return null;
    return s.rows.find((r) => r.finish === s.finish && (r.cond === s.cond || r.cond === null)) || s.rows.find((r) => r.finish === s.finish) || null;
  }
  const finishes = () => [...new Set(state.sel.rows.map((r) => r.finish))];

  /**
   * opts.sku: open on that exact condition/finish (used when you click an item in the session list);
   * opts.reopen: show the price that's listed now instead of recomputing one from your pricing rule.
   */
  async function selectCard(p, opts) {
    const sel = { p, loading: true, qty: '1', qtyManual: false, price: '', priceSrc: 'rule', outlierOK: false, rows: null, finish: null, cond: null, error: '', autoAdd: false, wantCond: null };
    state.sel = sel;
    renderEntry('qty'); // qty is usable immediately, even while prices are still loading
    try {
      const { rows } = await loadManage(p.id);
      if (state.sel !== sel) return;
      sel.rows = rows;
      const start = opts && opts.sku ? rows.find((r) => r.sku === opts.sku) : null;
      // open on your default finish (say Reverse Holofoil) when the card has it, otherwise the first one it lists
      sel.finish = start ? start.finish : (rows.find((r) => state.s.defaultFinish && r.finish === state.s.defaultFinish) || rows[0]).finish;
      const wanted = start ? start.cond : sel.wantCond || state.s.defaultCond;
      const conds = rows.filter((r) => r.finish === sel.finish).map((r) => r.cond);
      sel.cond = conds.includes(wanted) ? wanted : conds[0];
      sel.loading = false;
      const r0 = curRow();
      // the quantity box shows what you list right now; submitting sets it to exactly the number in the box
      if (!sel.qtyManual) sel.qty = String(r0 && r0.qty > 0 ? r0.qty : 1);
      sel.price = opts && opts.reopen && r0 && r0.price > 0 ? Number(r0.price).toFixed(2) : L.defaultPrice(r0, state.s);
    } catch (e) {
      if (state.sel !== sel) return;
      sel.loading = false; sel.error = e.message;
    }
    renderEntry(sel.cancelled ? undefined : 'qty');
    if (!(opts && opts.reopen) && !sel.error) autoSendBuyer(); // not when reopening something from the session list
    if (sel.autoAdd && !sel.error) {
      // You already pressed Enter while it loaded: add now, unless there's a finish to choose or no price to use.
      const oldN = sel.rows.filter((r) => skuOld(r)).length;
      const have = curRow() ? curRow().qty || 0 : 0;
      if (have > 0 && !sel.qtyManual) toast(`You already list ×${have}. Set the quantity you want, then Enter`);
      else if (oldN > 0) toast('⏱ Outdated price on this card. Submitting re-prices every copy. Check the banner, then Enter');
      else if (finishes().length === 1 && parseFloat(sel.price) > 0) addToQueue();
      else toast(finishes().length > 1 ? 'Pick a finish, then Enter' : 'Enter a price, then Enter');
    }
  }

  /**
   * The price box follows the condition and finish you're on, using whatever it was set from:
   * your pricing rule (default), or the Market / Lowest / Last sold bubble you clicked. Only a price you
   * typed yourself stays put. (Each condition has its own numbers: e.g. Near Mint Reverse Holofoil's lowest
   * can be 4 cents while Moderately Played's is 15 cents.)
   */
  function repriceForRow(s) {
    const r = curRow();
    if (!r) return;
    if (!s.qtyManual) s.qty = String(r.qty > 0 ? r.qty : 1); // quantity follows the listing you're on, too
    if (s.priceSrc === 'manual') return;
    const v = { market: r.market, low: r.low, last: r.last }[s.priceSrc];
    s.price = s.priceSrc !== 'rule' && v > 0 ? Number(v).toFixed(2) : L.defaultPrice(r, state.s);
  }
  function setFinish(f) {
    const s = state.sel; if (!s || s.loading || s.error) return;
    s.finish = f;
    const conds = s.rows.filter((r) => r.finish === f).map((r) => r.cond);
    if (!conds.includes(s.cond)) s.cond = conds.includes(state.s.defaultCond) ? state.s.defaultCond : conds[0];
    repriceForRow(s);
    s.outlierOK = false;
    renderEntry(focusedId());
    autoSendBuyer();
  }
  function setCond(c) {
    const s = state.sel; if (!s || s.loading || s.error) return;
    if (!s.rows.some((r) => r.finish === s.finish && r.cond === c)) return;
    s.cond = c;
    repriceForRow(s);
    s.outlierOK = false;
    renderEntry(focusedId());
    autoSendBuyer();
  }
  // A listing with stock whose price is outdated -> {days}, else null.
  const skuOld = (r) => (invRef && r.qty > 0 && invRef.isOld(r.sku) ? { days: invRef.ageDays(r.sku) } : null);
  const skuTn = (r) => Math.min(r.qty || 0, tonight.bySku.get(r.sku) || 0);
  function qMark(rows) {
    let oldN = 0, days = 0, tn = 0;
    for (const r of rows) {
      const o = skuOld(r);
      if (o) { oldN++; days = Math.max(days, o.days); }
      tn += skuTn(r);
    }
    return (oldN ? `<i class="q old">${days}d</i>` : '') + (tn ? `<i class="q tn">+${tn}</i>` : '');
  }
  function ownBannerHTML(rows) {
    const oldBits = [], tnBits = [];
    let tn = 0;
    for (const r of rows) {
      const label = `${r.cond || r.name}${r.finish && r.finish !== 'Normal' ? ' ' + r.finish : ''}`;
      const o = skuOld(r);
      if (o) {
        const ref = L.refPrice(r);
        oldBits.push(`${label} · price set ${o.days} days ago · $${L.fmt(r.price)}${ref ? ` (market $${L.fmt(ref)})` : ''}`);
      }
      const t = skuTn(r);
      if (t) { tn += t; tnBits.push(`${label} ×${t}`); }
    }
    return (
      (oldBits.length ? `<div class="banner old"><b>⏱ Outdated price · ${oldBits.length} listing${oldBits.length > 1 ? 's' : ''}</b>${oldBits.map((b) => `<span>${esc(b)}</span>`).join('')}<em>Adding a copy re-prices every copy of that listing to the price you enter.</em></div>` : '') +
      (tn ? `<div class="banner tn"><b>Added tonight · ×${tn}</b><span>${esc(tnBits.join('  ·  '))}</span></div>` : '')
    );
  }
  /** "You list now": every finish and condition you have stock in, with counts and prices. Click one to jump to it. */
  function haveBoxHTML(rows) {
    const stocked = rows.filter((r) => r.qty > 0);
    if (!stocked.length) return `<div class="have none">You don't list this card yet.</div>`;
    const ci = (r) => { const i = L.CONDS.findIndex((c) => c[0] === r.cond); return i < 0 ? 9 : i; };
    const fins = [...new Set(stocked.map((r) => r.finish))].sort((a, b) => L.printRank(a) - L.printRank(b));
    return `<div class="have"><div class="ht">You list now</div>${fins.map((f) => {
      const b = L.finishBadge(f);
      const pills = stocked.filter((r) => r.finish === f).sort((x, y) => ci(x) - ci(y)).map((r) => {
        const o = skuOld(r), tn = skuTn(r);
        return `<button type="button" class="hp${o ? ' old' : tn ? ' tn' : ''}" data-hfin="${esc(r.finish)}" data-hcond="${esc(r.cond || '')}" title="${esc(r.name)}${o ? ' · price set ' + o.days + ' days ago' : ''}"><b>${esc(r.cond || r.name)}</b> ×${r.qty}${r.price ? ` <i>$${L.fmt(r.price)}</i>` : ''}</button>`;
      }).join('');
      return `<div class="hr"><span class="fb ${b.kind}" title="${esc(f)}">${esc(b.code)}</span><span class="hf">${esc(f)}</span>${pills}</div>`;
    }).join('')}</div>`;
  }
  function jumpTo(finish, cond) {
    const s = state.sel; if (!s || s.loading || s.error) return;
    const r = s.rows.find((x) => x.finish === finish && (x.cond || '') === cond);
    if (!r) return;
    s.finish = finish; s.cond = r.cond;
    repriceForRow(s); s.outlierOK = false;
    renderEntry(focusedId());
  }
  const focusedId = () => (root.activeElement && (root.activeElement.id === 'qty' || root.activeElement.id === 'price') ? root.activeElement.id : 'qty');

  function renderEntry(focusId) {
    const el = $('entry');
    const s = state.sel;
    if (!s) {
      el.innerHTML = `<div class="empty"><div><b>Nothing selected</b>Search for a card, hit <kbd>Enter</kbd>, then <kbd>Enter</kbd> again to add it at your default price.</div></div>`;
      return;
    }
    const p = s.p;
    const head = `<div class="head"><div class="art"><img src="${img(p.id, 400)}" alt=""></div><div class="meta"><h2>${esc(p.n)}</h2><p>${esc(p.s)}</p><p>${esc(p.num ? '#' + p.num : '')}${p.r ? ' · ' + esc(p.r) : ''}</p>%OWN%<button type="button" class="mini" id="sendbuyer" style="margin-top:10px" title="Show this card's listings in your buyer tab">Compare in Buyer ↗</button></div></div>`;
    if (s.loading) {
      const o0 = ownInfo(p.id), d0 = oldOf(p.id); // known from the inventory cache, so the warning shows before the card's details arrive
      const early = (d0.n ? `<div class="banner old"><b>⏱ Outdated price · set ${d0.days} days ago</b><em>Loading details…</em></div>` : '') + (o0.tn ? `<div class="banner tn"><b>Added tonight · ×${o0.tn}</b></div>` : '');
      el.innerHTML = early + head.replace('%OWN%', '') + `
      <div class="lbl"><span>Quantity & price</span></div>
      <div class="fields">
        <div class="fld" id="fq"><label for="qty">Qty</label><input class="txt" id="qty" inputmode="numeric" value="${esc(s.qty)}" autocomplete="off"></div>
        <div class="fld" id="fp"><label>Your price</label><div class="money"><span>$</span><input class="txt" id="price" disabled placeholder="loading…"></div></div>
      </div>
      <div class="warnline" id="warn">${s.autoAdd ? 'Will add the moment prices load…' : ''}</div>
      <div class="sk" style="height:58px"></div>`;
      if (focusId) { const f = $(focusId); if (f && !f.disabled) { f.focus(); f.select(); } }
      return;
    }
    if (s.error) {
      el.innerHTML = head.replace('%OWN%', '') + `<div class="err">${esc(s.error)}</div><button class="mini" id="retrySel" type="button">Try again</button>`;
      return;
    }
    const row = curRow();
    const fins = finishes();
    const finChips =
      fins.length > 1
        ? `<div class="lbl"><span>Finish</span><span>Alt + ← →</span></div><div class="chips">${fins.map((f) => {
            const n = s.rows.filter((r) => r.finish === f).reduce((a, r) => a + (r.qty || 0), 0);
            return `<div class="chip ${f === s.finish ? 'on' : ''}${n ? ' have-it' : ''}" data-fin="${esc(f)}"><b>${esc(f)}</b>${qMark(s.rows.filter((r) => r.finish === f))}${n ? `<small><b class="hv">×${n}</b> listed</small>` : ''}</div>`;
          }).join('')}</div>`
        : '';
    const hasConds = s.rows.some((r) => r.cond);
    const condChips = hasConds
      ? `<div class="lbl"><span>Condition</span><span>Alt + 1–5</span></div><div class="chips">${L.CONDS.map(([code, full], i) => {
          const r = s.rows.find((x) => x.finish === s.finish && x.cond === code);
          const have = r && r.qty > 0 ? r.qty : 0;
          return `<div class="chip ${code === s.cond ? 'on' : ''} ${r ? '' : 'off'}${have ? ' have-it' : ''}" data-cond="${code}" title="${full}${have ? ' · you list ×' + have : ''}"><span class="k">${i + 1}</span><b>${code}</b>${r ? qMark([r]) : ''}<small>${r && r.market ? '$' + L.fmt(r.market) : '—'}${have ? ` · <b class="hv">×${have}</b>` : ''}</small></div>`;
        }).join('')}</div>`
      : '';
    el.innerHTML = `<div class="fit" id="fit">${ownBannerHTML(s.rows)}${head.replace('%OWN%', '')}
      ${haveBoxHTML(s.rows)}
      ${finChips}${condChips}
      <div class="lbl"><span>Quantity & price</span></div>
      <div class="fields">
        <div class="fld" id="fq"><label for="qty">Qty</label><input class="txt" id="qty" inputmode="numeric" value="${esc(s.qty)}" autocomplete="off"></div>
        <div class="fld" id="fp"><label for="price">Your price</label><div class="money"><span>$</span><input class="txt" id="price" inputmode="decimal" value="${esc(s.price)}" autocomplete="off" placeholder="0.00"></div></div>
      </div>
      <div class="quick">
        <span class="cap" title="These three amounts are for the condition and finish selected above">${esc(row.cond || row.name)} · ${esc(row.finish)}</span>
        <span class="pill${s.priceSrc === 'market' ? ' on' : ''}" data-src="market" data-set="${row.market ?? ''}">Market <b>$${L.fmt(row.market)}</b></span>
        <span class="pill${s.priceSrc === 'low' ? ' on' : ''}" data-src="low" data-set="${row.low ?? ''}">Lowest <b>$${L.fmt(row.low)}</b>${row.lowShip ? ' +' + L.fmt(row.lowShip) + ' ship' : ''}</span>
        <span class="pill${s.priceSrc === 'last' ? ' on' : ''}" data-src="last" data-set="${row.last ?? ''}">Last sold <b>$${L.fmt(row.last)}</b></span>
      </div>
      <div class="qhint" id="qhint"></div>
      <div class="warnline" id="warn"></div>
      <button class="add" id="addbtn" type="button">Save quantity &amp; price<kbd>Enter</kbd></button>
      <div class="keys"><span><kbd>Tab</kbd> qty ↔ price</span><span><kbd>Alt+M</kbd> market</span><span><kbd>Alt+L</kbd> lowest</span><span><kbd>Esc</kbd> back to search</span></div></div>`;
    updateQtyHint();
    fitEntry();
    if (focusId) {
      const f = $(focusId);
      if (f) { f.focus(); f.select(); }
    }
  }

  /** What the buyer tab is told: this card, on the condition and type selected, sorted by price alone (no shipping). */
  function buyerMsg(s) {
    const full = (L.CONDS.find((c) => c[0] === s.cond) || [])[1] || '';
    return { type: 'product', id: s.p.id, n: s.p.n, s: s.p.s, r: s.p.r, num: s.p.num, line: s.p.line, printing: s.finish || '', cond: full, sort: 'priceAsc' };
  }
  /** With the setting on, picking a card (and switching its finish or condition) shows it in your open buyer tab. Never opens tabs. */
  let autoBuyT = 0;
  function autoSendBuyer() {
    if (!IS_STORE || !state.s.autoBuyer) return;
    clearTimeout(autoBuyT);
    autoBuyT = setTimeout(() => {
      const s = state.sel;
      if (!s || s.loading || s.error || !s.rows) return;
      sendToBuyer(buyerMsg(s), { quiet: true });
    }, 300);
  }

  /** Scale the card panel down just enough that the card, its conditions and the save button all fit without scrolling. */
  const FIT_MIN = 0.62; // below this it scrolls instead, so the text stays readable
  function fitEntry() {
    const el = $('entry'), fit = $('fit');
    if (!el || !fit || !el.clientHeight) return;
    fit.style.zoom = '';
    const cs = getComputedStyle(el);
    const avail = el.clientHeight - (parseFloat(cs.paddingTop) || 0) - (parseFloat(cs.paddingBottom) || 0);
    const need = fit.offsetHeight;
    const z = need > avail ? Math.max(FIT_MIN, avail / need) : 1;
    if (z < 1) fit.style.zoom = z.toFixed(3);
    state.fitZoom = z;
  }
  let fitRaf = 0;
  const fitSoon = () => { if (!fitRaf) fitRaf = requestAnimationFrame(() => { fitRaf = 0; fitEntry(); }); };
  window.addEventListener('resize', () => { if (state.open) fitSoon(); }, { passive: true });

  /** "+1" / "-1" in the quantity box means one more / one fewer than you list now; otherwise it's the exact quantity. */
  function wantedQty(raw, have) {
    const t = String(raw).trim();
    return /^[+-]\d+$/.test(t) ? have + parseInt(t, 10) : parseInt(t, 10);
  }
  function updateQtyHint() {
    const h = $('qhint'), s = state.sel;
    if (!h || !s || !s.rows) return;
    const r = curRow(); if (!r) return;
    const have = r.qty || 0;
    const q = wantedQty(s.qty, have);
    h.innerHTML = have > 0
      ? `You list <b>×${have}</b> now${r.price ? ' at $' + L.fmt(r.price) : ''}. Saving makes it <b>×${q >= 1 ? q : '?'}</b>. <span style="opacity:.65">Type +1 to add one more.</span>`
      : '';
    fitSoon(); // the hint line can add a row
  }

  function warn(msg) { const w = $('warn'); if (w) w.textContent = msg || ''; fitSoon(); }
  function flash(id) {
    const f = $(id === 'qty' ? 'fq' : 'fp');
    if (!f) return;
    f.classList.remove('bad'); void f.offsetWidth; f.classList.add('bad');
    $(id).focus(); $(id).select();
  }

  function addToQueue() {
    const s = state.sel;
    if (!s || s.loading || s.error) return;
    const row = curRow();
    const have = row.qty || 0;
    const qty = wantedQty(s.qty, have);
    const price = parseFloat(String(s.price).replace(/[$,]/g, ''));
    if (!(qty >= 1 && qty < 1000)) { warn('Quantity should be a whole number, 1 or more. (To remove a listing, use the Inventory tab.)'); return flash('qty'); }
    if (!(price > 0)) { warn('Enter a price above $0.00.'); return flash('price'); }
    if (qty === have && Math.abs(price - (row.price || 0)) < 0.005) { warn(`Nothing to change: you already list ×${have} at $${L.fmt(row.price)}.`); return flash('qty'); }
    const ref = row.market || row.low;
    if (ref && ref >= 1 && (price > ref * 3 || price < ref / 3) && !s.outlierOK) {
      s.outlierOK = true;
      warn(`$${L.fmt(price)} is ${(price / ref).toFixed(1)}× the market price ($${L.fmt(ref)}). Press Enter again to confirm.`);
      return;
    }
    enqueue({
      kind: 'entry', productId: s.p.id, name: s.p.n, set: s.p.s, num: s.p.num, sku: row.sku,
      cond: row.cond, finish: row.finish, condName: row.name, qty, price: +price.toFixed(2),
      prev: row.price || 0, market: row.market || 0, low: row.low || 0, // kept so the CSV export can show what the price was set against
    });
    toast(have > 0
      ? `${s.p.n} · ${row.cond || row.name} · now ×${qty} (was ×${have}) · $${L.fmt(price)}`
      : `Added ${s.p.n} · ${row.cond || row.name} · ×${qty} · $${L.fmt(price)}`);
    state.sel = null;
    renderEntry();
    $('q').value = ''; state.q = '';
    runSearch();
    $('q').focus();
  }

  /** Put a save on the background queue ('add' puts more on top; 'set' sets the exact qty + price). */
  function enqueue(item) {
    state.queue.unshift({ id: uid(), status: 'pending', msg: '', t: Date.now(), ...item });
    renderQueue();
    pump();
  }

  /* ------------------------------------------------------------------ queue panel */
  function renderQueue() {
    recomputeTonight();
    paintAllOwn();
    const q = state.queue;
    const t0 = sessionStart();
    const inSess = (x) => (x.t || 0) >= t0;
    const sq = q.filter(inSess); // only this session counts toward the totals; earlier saves stay listed, dimmed
    const cnt = (st) => sq.filter((x) => x.status === st).length;
    const saved = sq.filter((x) => (x.status === 'done' || x.status === 'dry') && x.kind !== 'set');
    const addOf = (x) => (x.kind === 'entry' ? Math.max(0, x.delta || 0) : x.qty); // copies actually added
    const copies = saved.reduce((n, x) => n + addOf(x), 0);
    const cards = new Set(saved.filter((x) => addOf(x) > 0).map((x) => x.productId)).size; // different cards
    const value = saved.reduce((n, x) => n + addOf(x) * x.price, 0);
    $('qtotal').textContent = q.length ? `${cards} card${cards === 1 ? '' : 's'} · ${copies} cop${copies === 1 ? 'y' : 'ies'} · $${value.toFixed(2)}` : '';
    $('stats').innerHTML = q.length
      ? `<span class="stat"><b>${cnt('done') + cnt('dry')}</b> ${cnt('dry') && !cnt('done') ? 'dry-run' : 'saved'}</span><span class="stat"><b>${cnt('pending') + cnt('saving')}</b> in flight</span>${cnt('verifying') ? `<span class="stat"><b>${cnt('verifying')}</b> checking</span>` : ''}${cnt('unconfirmed') ? `<span class="stat" style="color:var(--warn)"><b>${cnt('unconfirmed')}</b> unconfirmed</span>` : ''}${cnt('error') ? `<span class="stat" style="color:var(--err)"><b>${cnt('error')}</b> need attention</span>` : ''}`
      : '';
    const sb = $('since');
    sb.textContent = fmtT(t0, true) + (state.s.sessionFrom > 0 ? ' (backdated)' : '');
    $('sinceAuto').hidden = !(state.s.sessionFrom > 0) || !$('sinceIn').hidden;
    const waiting = q.filter(isWaiting).length;
    const ca = $('checkall');
    if (!checkingAll) ca.disabled = !waiting;
    ca.title = waiting ? `Check all pending saves with TCGplayer (${waiting})` : 'Nothing waiting to be checked';
    // Keyed update: only rows whose status/message changed are rebuilt, so nothing re-animates or reloads images.
    const list = $('qlist');
    if (!q.length) {
      if (!list.querySelector('.empty')) {
        list.innerHTML = `<div class="empty"><div><b>Queue is empty</b>Cards you add show up here and save in the background while you keep going.</div></div>`;
        qEls.clear();
      }
    } else {
      list.querySelector('.empty')?.remove();
      const items = q.slice(0, 200);
      items.forEach((x, i) => {
        const old = !inSess(x);
        const sig = x.status + '|' + x.msg + '|' + x.qty + '|' + x.price + '|' + !!x.sent + '|' + (x.kind || '') + '|' + (x.status === 'verifying' ? x.verifyAt : '') + '|' + old;
        let el = qEls.get(x.id);
        if (!el) {
          el = document.createElement('div');
          el.dataset.id = x.id;
          qEls.set(x.id, el);
        } else if (el.dataset.sig === sig) {
          if (list.children[i] !== el) list.insertBefore(el, list.children[i] || null);
          return;
        }
        el.className = 'qi ' + x.status + (old ? ' old' : '');
        el.title = IS_STORE ? 'Click to open this card again' : '';
        el.innerHTML = qiHTML(x);
        el.dataset.sig = sig;
        if (list.children[i] !== el) list.insertBefore(el, list.children[i] || null);
      });
      while (list.children.length > items.length) { qEls.delete(list.lastElementChild.dataset.id); list.lastElementChild.remove(); }
    }
    state.unloadWarn = q.some((x) => x.status === 'pending' || x.status === 'saving');
    for (const f of queueListeners) f();
  }
  const queueListeners = [];
  const qEls = new Map();
  /** "1:07 AM" for today, "Nov 29, 11:42 PM" for other days. `long` says "today 6:00 AM" for the header line. */
  function fmtT(t, long) {
    const d = new Date(t), now = new Date();
    const tm = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    if (d.toDateString() === now.toDateString()) return long ? 'today ' + tm : tm;
    return d.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ', ' + tm;
  }
  // Saves TCGplayer hasn't confirmed yet (waiting out the minute, still lagging, or couldn't be reached).
  const isWaiting = (x) => x.status === 'verifying' || x.status === 'unconfirmed' || (x.status === 'error' && x.sent);
  /** Every price you've entered through this tool (the saved log, oldest first) as CSV text. */
  function buildCsv(items) {
    const cell = (v) => {
      let s = v == null ? '' : String(v);
      if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // keep a spreadsheet from running a card name as a formula
      return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const money = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v).toFixed(2) : '');
    const t0 = sessionStart();
    const kindOf = (x) => (x.kind === 'set' ? 'Inventory edit' : 'Add / update');
    const statusOf = (x) => ({ done: 'Saved', dry: 'Dry run (not sent)', verifying: 'Sent, checking', unconfirmed: 'Sent, unconfirmed' }[x.status] || x.status);
    const head = ['Date', 'Time', 'This session', 'Action', 'Status', 'Card', 'Set', 'Number', 'Finish', 'Condition', 'Quantity', 'Copies added', 'Price entered', 'Previous price', 'Market price', 'Lowest listing', 'Product ID', 'SKU', 'Link'];
    const rows = items.slice().sort((a, b) => (a.t || 0) - (b.t || 0)).map((x) => {
      const d = new Date(x.t || 0), p = (n) => String(n).padStart(2, '0');
      const added = x.kind === 'entry' ? Math.max(0, x.delta || 0) : x.kind === 'set' ? '' : x.qty;
      return [
        x.t ? `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}` : '', x.t ? `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}` : '',
        (x.t || 0) >= t0 ? 'yes' : 'no', kindOf(x), statusOf(x), x.name, x.set, x.num, x.finish || 'Normal', x.cond || x.condName, x.qty, added,
        money(x.price), money(x.prev), money(x.market), money(x.low), x.productId, x.sku, x.productId ? 'https://www.tcgplayer.com/product/' + x.productId : '',
      ].map(cell).join(',');
    });
    return [head.join(','), ...rows].join('\r\n') + '\r\n';
  }
  function exportCsv() {
    const items = state.queue.filter((x) => x.status === 'done' || x.status === 'dry' || x.status === 'verifying' || x.status === 'unconfirmed');
    if (!items.length) { toast('No prices to export yet.'); return; }
    const csv = '\uFEFF' + buildCsv(items); // BOM so Excel reads the card names correctly
    const d = new Date(), p = (n) => String(n).padStart(2, '0');
    const name = `tcgplayer-prices-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.csv`;
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = name; a.style.display = 'none';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    toast(`Exported ${items.length} price${items.length === 1 ? '' : 's'} to ${name}`);
    return csv;
  }
  let checkingAll = false;
  /** The refresh button: ask TCGplayer about every pending save now (three at a time), without waiting out the minute. */
  async function checkAll() {
    if (checkingAll) return;
    const todo = state.queue.filter(isWaiting);
    if (!todo.length) { toast('Nothing is waiting to be checked.'); return; }
    checkingAll = true;
    const b = $('checkall'); b.disabled = true; b.classList.add('busy');
    const total = todo.length;
    const worker = async () => {
      for (let it = todo.shift(); it; it = todo.shift()) {
        if (checking.has(it.id)) continue; // the clock is already checking this one
        if (it.status === 'verifying') {
          checking.add(it.id);
          try { await runVerify(it); } finally { checking.delete(it.id); }
        } else { await recheck(it); }
      }
    };
    try { await Promise.all([worker(), worker(), worker()]); }
    finally { checkingAll = false; b.classList.remove('busy'); renderQueue(); }
    const left = state.queue.filter(isWaiting).length;
    toast(left ? `Checked ${total}. ${left} still waiting on TCGplayer.` : `Checked ${total}. All confirmed.`);
  }
  function qiHTML(x) {
    const icon = { pending: '', saving: '', verifying: '', done: '✓', dry: '◌', unconfirmed: '?', error: '!' }[x.status];
    const cls = { done: 'o', dry: 'w', unconfirmed: 'w', error: 'e' }[x.status] || '';
    const act = x.status === 'error' ? (x.sent ? `<button class="mini" data-act="recheck" data-id="${x.id}">Recheck</button>` : `<button class="mini" data-act="retry" data-id="${x.id}">Retry</button>`)
      : x.status === 'unconfirmed' ? `<button class="mini" data-act="recheck" data-id="${x.id}">Recheck</button>`
      : x.status === 'verifying' ? `<button class="mini" data-act="recheck" data-id="${x.id}" title="Don’t wait for the minute">Check now</button>` : '';
    const msg = x.status === 'verifying'
      ? `<div class="msg">Sent. Checking TCGplayer in <b class="cd" data-until="${x.verifyAt || 0}">${fmtCd((x.verifyAt || 0) - Date.now())}</b> (its database is slow)</div>`
      : x.msg ? `<div class="msg ${cls}">${esc(x.msg)}</div>` : '';
    return `<div class="st ${x.status}">${icon}</div><img loading="lazy" decoding="async" src="${img(x.productId, 75)}" alt="">
      <div class="grow"><div class="t">${esc(x.name)}</div>
      <div class="m">${x.kind === 'set' ? '<b class="ek">EDIT</b> ' : ''}${esc(x.cond || x.condName)}${x.finish && x.finish !== 'Normal' ? ' · ' + esc(x.finish) : ''} · ×${x.qty} · $${L.fmt(x.price)}${x.t ? `<span class="ts" title="${esc(new Date(x.t).toLocaleString())}">${fmtT(x.t)}</span>` : ''}</div>
      ${msg}</div>${act}`;
  }

  async function recheck(it) {
    if (it.status === 'verifying') { it.verifyAt = 0; verifyTick(); return; } // "Check now": skip the rest of the wait
    it.status = 'saving'; it.msg = 'Checking…'; renderQueue();
    try { await verifyItem(it); } catch (e) { it.status = 'error'; it.msg = e.message; }
    renderQueue(); persistLog();
  }

  /* ------------------------------------------------------------------ open / close */
  function openApp() {
    if (state.open) return;
    state.open = true;
    $('app').dataset.open = 'true';
    $('launcher').style.display = 'none';
    $('launcher2').style.display = 'none';
    host.style.pointerEvents = 'auto';
    fitSoon();
    document.documentElement.dataset.tqaPrev = document.documentElement.style.overflow || '';
    document.documentElement.style.overflow = 'hidden';
    // Stop the portal underneath from painting at all while we're on top (it's a heavy page).
    if (document.body) { document.body.dataset.tqaVis = document.body.style.visibility || ''; document.body.style.visibility = 'hidden'; }
    showTab(effTab());
    if (IS_STORE) {
      inv.maybeSync(); // keeps price ages current for the search highlights too
      loadSets(state.s.cat).then(() => { if (setUI.open) renderSetList(); });
      if (state.s.setId && !state.pool && !state.loadingSet) refreshPool();
    }
  }
  function closeApp() {
    state.open = false;
    $('app').dataset.open = 'false';
    $('launcher').style.display = '';
    $('launcher2').style.display = '';
    host.style.pointerEvents = 'none';
    document.documentElement.style.overflow = document.documentElement.dataset.tqaPrev || '';
    if (document.body) document.body.style.visibility = document.body.dataset.tqaVis || '';
    $('settings').hidden = true;
    closeSetList();
  }

  /* ------------------------------------------------------------------ events */
  $('launcher').addEventListener('click', openApp);
  $('scrim').addEventListener('click', closeApp);
  $('close').addEventListener('click', closeApp);
  $('mode').addEventListener('click', toggleMode);
  $('gear').addEventListener('click', () => {
    const el = $('settings');
    el.hidden = !el.hidden;
    $('ps').value = state.s.priceSource; $('pm').value = state.s.priceMult; $('pmin').value = state.s.minPrice; $('dc').value = state.s.defaultCond; $('df').value = state.s.defaultFinish || ''; $('ab').checked = !!state.s.autoBuyer; $('nh').value = state.s.nightHour; $('sc').checked = !!state.s.shaveCent; $('of').checked = !!state.s.ownedFirst;
    $('od').value = state.s.outdatedDays;
    const pad = (n) => String(n).padStart(2, '0');
    const bd = state.s.priceBaseline ? new Date(state.s.priceBaseline) : null;
    $('pb').value = bd ? `${bd.getFullYear()}-${pad(bd.getMonth() + 1)}-${pad(bd.getDate())}` : '';
  });
  $('sc').addEventListener('change', (e) => { state.s.shaveCent = e.target.checked; saveSettings(); });
  $('of').addEventListener('change', (e) => { state.s.ownedFirst = e.target.checked; saveSettings(); runSearch(); });
  $('ab').addEventListener('change', (e) => { state.s.autoBuyer = e.target.checked; saveSettings(); if (e.target.checked) autoSendBuyer(); });
  $('od').addEventListener('change', (e) => {
    const d = parseInt(e.target.value, 10);
    state.s.outdatedDays = d > 0 && d <= 3650 ? d : 30;
    e.target.value = state.s.outdatedDays;
    saveSettings(); inv.settingsChanged();
  });
  $('pb').addEventListener('change', (e) => {
    const t = e.target.value ? new Date(e.target.value + 'T12:00:00').getTime() : 0;
    state.s.priceBaseline = t > 0 && t <= Date.now() ? t : 0;
    saveSettings(); inv.settingsChanged();
  });
  $('nh').addEventListener('change', (e) => {
    const h = parseInt(e.target.value, 10);
    state.s.nightHour = h >= 0 && h <= 23 ? h : 6;
    e.target.value = state.s.nightHour;
    saveSettings(); renderQueue();
  });
  $('ps').addEventListener('change', (e) => { state.s.priceSource = e.target.value; saveSettings(); });
  $('pm').addEventListener('change', (e) => { state.s.priceMult = Math.max(1, Math.min(500, parseFloat(e.target.value) || 100)); e.target.value = state.s.priceMult; saveSettings(); });
  $('pmin').addEventListener('change', (e) => { state.s.minPrice = Math.max(0.01, parseFloat(e.target.value) || 0.01); e.target.value = state.s.minPrice; saveSettings(); });
  $('dc').addEventListener('change', (e) => { state.s.defaultCond = e.target.value; saveSettings(); });
  $('df').addEventListener('change', (e) => { state.s.defaultFinish = e.target.value; saveSettings(); });

  $('game').addEventListener('change', async (e) => {
    state.s.cat = Number(e.target.value);
    state.s.setId = 0; state.s.setName = '';
    state.sets = []; state.setsFor = null; state.pool = null; state.results = []; state.sel = null;
    saveSettings();
    $('setq').value = '';
    renderResults(); renderEntry();
    await loadSets(state.s.cat);
    $('q').focus();
  });

  const setq = $('setq');
  setq.addEventListener('focus', () => { setq.select(); openSetList(); });
  setq.addEventListener('input', () => { setUI.active = 0; if (!setUI.open) openSetList(); else renderSetList(); });
  setq.addEventListener('blur', () => setTimeout(() => { if (setUI.open && root.activeElement !== setq) closeSetList(); }, 140));
  $('setlist').addEventListener('mousedown', (e) => {
    const o = e.target.closest('.opt'); if (!o) return;
    e.preventDefault();
    chooseSet(setUI.items[Number(o.dataset.i)]);
  });
  setq.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); moveSetActive(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); moveSetActive(-1); }
    else if (e.key === 'Enter') { e.preventDefault(); const it = setUI.items[setUI.active]; if (it) chooseSet(it); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeSetList(); $('q').focus(); }
  });

  $('q').addEventListener('input', (e) => { state.q = e.target.value; runSearch(); });
  $('q').addEventListener('keydown', (e) => {
    const grid = state.s.view === 'grid';
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(state.active + gridCols()); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(state.active - gridCols()); }
    else if (grid && e.key === 'ArrowRight') { e.preventDefault(); setActive(state.active + 1); }
    else if (grid && e.key === 'ArrowLeft') { e.preventDefault(); setActive(state.active - 1); }
    else if (e.key === 'PageDown') { e.preventDefault(); setActive(state.active + gridCols() * 3); }
    else if (e.key === 'PageUp') { e.preventDefault(); setActive(state.active - gridCols() * 3); }
    else if (e.key === 'Enter') { e.preventDefault(); const p = state.results[state.active]; if (p) selectCard(p); }
  });
  $('results').addEventListener('click', (e) => {
    const r = e.target.closest('.res'); if (!r) return;
    setActive(Number(r.dataset.i));
    selectCard(state.results[state.active]);
  });
  $('results').addEventListener('scroll', () => {
    const el = $('results');
    if (state.shown < state.results.length && el.scrollTop + el.clientHeight > el.scrollHeight - 400) moreRows(state.shown + CHUNK);
  }, { passive: true });

  const entry = $('entry');
  entry.addEventListener('input', (e) => {
    const s = state.sel; if (!s) return;
    if (e.target.id === 'qty') {
      const v = e.target.value;
      s.qty = (/^[+-]/.test(v) ? v[0] : '') + v.replace(/[^\d]/g, ''); // digits, or +1 / -1 relative to what you list
      s.qtyManual = true;
      e.target.value = s.qty;
      updateQtyHint();
    }
    if (e.target.id === 'price') { s.price = e.target.value; s.priceSrc = 'manual'; s.outlierOK = false; warn(''); }
  });
  // Hover the qty or price box and use the mouse wheel: up = more, down = less. Qty steps 1; price steps 1¢ (Shift: 10¢).
  let wheelAcc = 0, wheelT;
  entry.addEventListener('wheel', (e) => {
    const t = e.target;
    if (!t || t.disabled || (t.id !== 'qty' && t.id !== 'price') || !state.sel) return;
    e.preventDefault(); // don't scroll the panel while you're adjusting a number
    const dy = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaMode === 2 ? e.deltaY * 100 : e.deltaY;
    wheelAcc += dy;
    clearTimeout(wheelT); wheelT = setTimeout(() => { wheelAcc = 0; }, 250);
    const steps = Math.trunc(Math.abs(wheelAcc) / 100); // one wheel notch = one step; trackpads add up
    if (!steps) return;
    const dir = wheelAcc < 0 ? 1 : -1;
    wheelAcc = 0;
    if (t.id === 'qty') {
      t.value = String(Math.max(1, Math.min(999, (parseInt(t.value, 10) || 0) + dir * steps)));
    } else {
      const step = e.shiftKey ? 0.1 : 0.01;
      let cur = parseFloat(String(t.value).replace(/[$,]/g, ''));
      if (!(cur >= 0)) { const r = curRow(); cur = (r && (r.market || r.low)) || 0.01; }
      t.value = Math.max(0.01, Math.round((cur + dir * steps * step) * 100) / 100).toFixed(2);
    }
    t.dispatchEvent(new Event('input', { bubbles: true })); // keeps the form state and the price-guard in step
  }, { passive: false });
  entry.addEventListener('click', (e) => {
    const s = state.sel; if (!s) return;
    const fin = e.target.closest('[data-fin]'); if (fin) return setFinish(fin.dataset.fin);
    const cond = e.target.closest('[data-cond]'); if (cond) return setCond(cond.dataset.cond);
    const hp = e.target.closest('[data-hfin]');
    if (hp) { jumpTo(hp.dataset.hfin, hp.dataset.hcond); return; }
    if (e.target.closest('#sendbuyer')) { sendToBuyer(buyerMsg(s)); return; }
    const pill = e.target.closest('[data-set]');
    if (pill && pill.dataset.set !== '') { s.price = Number(pill.dataset.set).toFixed(2); s.priceSrc = pill.dataset.src || 'manual'; s.outlierOK = false; renderEntry('price'); return; }
    if (e.target.closest('#addbtn')) return addToQueue();
    if (e.target.closest('#retrySel')) return selectCard(s.p);
  });
  entry.addEventListener('keydown', (e) => {
    const s = state.sel; if (!s || s.error) return;
    if (s.loading) {
      // Type-ahead while prices load: qty works as normal, Enter queues the add, Alt+1-5 picks the condition.
      if (e.key === 'Enter') { e.preventDefault(); s.autoAdd = true; warn('Will add the moment prices load…'); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); s.autoAdd = false; s.cancelled = true; $('q').focus(); $('q').select(); }
      else if (e.altKey && /^[1-5]$/.test(e.key)) { e.preventDefault(); s.wantCond = L.CONDS[Number(e.key) - 1][0]; warn(`Will use ${s.wantCond} when prices load.`); }
      return;
    }
    if (e.key === 'Enter') { e.preventDefault(); addToQueue(); return; }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); $('q').focus(); $('q').select(); return; }
    if (e.altKey && /^[1-5]$/.test(e.key)) { e.preventDefault(); setCond(L.CONDS[Number(e.key) - 1][0]); return; }
    if (e.altKey && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
      e.preventDefault();
      const f = finishes(); const i = f.indexOf(s.finish);
      setFinish(f[(i + (e.key === 'ArrowRight' ? 1 : f.length - 1)) % f.length]);
      return;
    }
    if (e.altKey && (e.code === 'KeyM' || e.code === 'KeyL')) {
      e.preventDefault();
      const r = curRow(); const v = e.code === 'KeyM' ? r.market : r.low;
      if (v) { s.price = v.toFixed(2); s.priceSrc = e.code === 'KeyM' ? 'market' : 'low'; s.outlierOK = false; renderEntry('price'); }
      return;
    }
    if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && e.target.id === 'qty') {
      e.preventDefault();
      s.qty = String(Math.max(1, (parseInt(s.qty, 10) || 0) + (e.key === 'ArrowUp' ? 1 : -1)));
      e.target.value = s.qty; e.target.select();
    }
  });

  $('checkall').addEventListener('click', checkAll);
  $('exportcsv').addEventListener('click', exportCsv);
  // Backdate the session: pick when it started so earlier saves count in the totals and the "tonight" markers.
  const sinceIn = $('sinceIn');
  const toLocalInput = (t) => { const d = new Date(t), p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
  $('since').addEventListener('click', () => {
    sinceIn.max = toLocalInput(Date.now());
    sinceIn.value = toLocalInput(sessionStart());
    sinceIn.hidden = false; $('since').hidden = true; $('sinceAuto').hidden = true;
    sinceIn.focus();
    try { sinceIn.showPicker && sinceIn.showPicker(); } catch (e) { /* needs a user gesture in some browsers */ }
  });
  const closeSince = () => { sinceIn.hidden = true; $('since').hidden = false; renderQueue(); };
  sinceIn.addEventListener('change', () => {
    const t = sinceIn.value ? new Date(sinceIn.value).getTime() : 0;
    if (t > 0 && t <= Date.now()) { state.s.sessionFrom = t; saveSettings(); closeSince(); }
  });
  sinceIn.addEventListener('blur', () => { if (!sinceIn.hidden) closeSince(); });
  sinceIn.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); closeSince(); } });
  $('sinceAuto').addEventListener('click', () => { state.s.sessionFrom = 0; saveSettings(); renderQueue(); });

  $('qlist').addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (b) {
      const it = state.queue.find((x) => x.id === b.dataset.id); if (!it) return;
      if (b.dataset.act === 'retry') { it.status = 'pending'; it.msg = ''; renderQueue(); pump(); }
      else recheck(it);
      return;
    }
    // click anywhere else on an item: open that card again on the seller side, on that exact condition and finish
    const row = e.target.closest('.qi'); if (!row || !IS_STORE) return;
    const it = state.queue.find((x) => x.id === row.dataset.id); if (!it) return;
    reopenItem(it);
  });
  function reopenItem(it) {
    if (state.s.tab !== 'add') setTab('add');
    const meta = metaCache.get(it.productId) || {};
    const p = { id: it.productId, n: it.name || meta.n, s: it.set || meta.s || '', r: meta.r || '', num: it.num || meta.num || '', line: meta.line || '' };
    selectCard(p, { sku: it.sku, reopen: true });
  }

  // Keys: stop them leaking to the portal, and handle global hotkeys.
  for (const type of ['keydown', 'keyup', 'keypress']) {
    root.addEventListener(type, (e) => e.stopPropagation());
  }
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.open) {
      if (!$('settings').hidden) { $('settings').hidden = true; return; }
      closeApp();
    } else if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyG') {
      e.preventDefault();
      if (state.s.tab === 'add') setView(state.s.view === 'grid' ? 'list' : 'grid');
    } else if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyA' && IS_STORE) {
      e.preventDefault(); setTab('add');
    } else if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyI' && IS_STORE) {
      e.preventDefault(); setTab('inv');
    } else if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyR' && IS_STORE) {
      e.preventDefault(); setTab('rep');
    } else if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyB') {
      e.preventDefault(); setTab('buy');
    } else if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyS') {
      e.preventDefault(); setTab(state.s.sellerTab || 'add');
    }
  });
  $('tabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-tab]'); if (b) setTab(b.dataset.tab);
  });
  $('viewseg').addEventListener('click', (e) => {
    const b = e.target.closest('[data-view]'); if (!b) return;
    setView(b.dataset.view);
    $('q').focus();
  });
  window.addEventListener('keydown', (e) => {
    if (e.altKey && e.code === 'KeyQ' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); state.open ? closeApp() : openApp(); }
  }, true);
  window.addEventListener('beforeunload', (e) => {
    if (state.unloadWarn) { e.preventDefault(); e.returnValue = 'Some cards are still saving.'; }
  });

  /* ------------------------------------------------------------------ inventory tab (see inventory.js) */
  const inv = globalThis.TQA_INV.create({
    root, mount: $('invview'), $, L, state, store, esc, img, toast, URLS, uid,
    postJSON, loadManage, fetchOwned, metaCache, manageHooks, queueListeners,
    enqueue, getTonight: () => tonight, saveSettings,
  });
  invRef = inv;
  inv.subscribe(() => { paintAllOwn(); reorderOwned(); });
  // Reprice tab (see reprice.js): export for your AI assistant, import its answer, preview, apply
  const rep = globalThis.TQA_REP ? globalThis.TQA_REP.create({
    root, mount: $('repview'), $, L, state, store, esc, img, toast, enqueue, queueListeners, inv, uid,
    isDry: () => !!state.s.dryRun,
  }) : null;
  const buy = globalThis.TQA_BUY.create({
    root, mount: $('buyview'), $, L, state, store, esc, img, toast, isStore: IS_STORE,
    catalogSearch: (q) => smartSearch(q), // seller portal: find the card in the portal's own catalog (names or numbers)
    sendToBuyer,
    pathname: window.__TQA_PATH || location.pathname, title: window.__TQA_TITLE || document.title,
    search: window.__TQA_SEARCH || location.search,
  });
  // On www.tcgplayer.com only the buyer view exists; on the seller portal you can be in either mode.
  const effTab = () => (IS_STORE ? state.s.tab : 'buy');
  function syncTab() {
    const t = effTab();
    const shell = root.querySelector('.shell');
    shell.dataset.tab = t;
    shell.dataset.host = IS_STORE ? 'store' : 'www';
    root.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
    root.querySelectorAll('#modes button').forEach((b) => b.classList.toggle('on', (b.dataset.mode === 'buyer') === (t === 'buy')));
    fitSoon(); // the card panel can only be measured while it's showing
  }
  function showTab(t) {
    if (t === 'inv') inv.onShow(); else if (t === 'rep') { if (rep) rep.onShow(); } else if (t === 'buy') buy.onShow(); else $('q').focus();
  }
  function setTab(t) {
    if (t !== 'add' && t !== 'inv' && t !== 'rep' && t !== 'buy') return;
    if (t === 'rep' && !rep) return;
    if (!IS_STORE && t !== 'buy') { // seller tools live on the seller portal
      window.open('https://store.tcgplayer.com/admin/product/catalog', '_blank', 'noopener');
      return;
    }
    state.s.tab = t;
    if (t !== 'buy') state.s.sellerTab = t;
    saveSettings();
    syncTab();
    showTab(t);
  }
  $('modes').addEventListener('click', (e) => {
    const b = e.target.closest('[data-mode]'); if (!b) return;
    setTab(b.dataset.mode === 'buyer' ? 'buy' : state.s.sellerTab || 'add');
  });

  /* ------------------------------------------------------------------ boot */
  (async function init() {
    const saved = await store.get('settings', {});
    state.s = { ...DEFAULTS, ...saved, recents: { ...(saved.recents || {}) } };
    const log = await store.get('log', []);
    state.queue = log.map((x) => ({ ...x }));
    // saves that were still being confirmed when the page closed: show them as saved and keep confirming
    for (const x of state.queue) {
      if (x.status === 'verifying' && x.sku && Date.now() - (x.sentAt || 0) < 5 * 60000) pendingSets.set(x.sku, { id: x.id, qty: x.expectQty, price: x.price, exp: (x.sentAt || Date.now()) + 5 * 60000 });
    }
    const tot = await store.get('setTotals', {});
    for (const [k, v] of Object.entries(tot)) setTotals.set(k, String(v));
    const fin = await store.get('finishes', {});
    for (const [k, v] of Object.entries(fin)) if (Array.isArray(v)) finKnown.set(Number(k), v);
    document.documentElement.appendChild(host);
    recomputeTonight();
    renderHeader();
    syncView();
    syncTab();
    await inv.load();
    if (rep) await rep.load();
    await buy.load();
    renderResults();
    renderEntry();
    renderQueue();
    if (IS_STORE) {
      loadSets(state.s.cat);
      if (state.s.setId) refreshPool();
    } else if (/[?&]tqa=buy\b/.test(window.__TQA_SEARCH || location.search)) {
      openApp(); // we were sent here from the seller portal to compare cards
      const m = /[?&]tqa_q=([^&]*)/.exec(window.__TQA_SEARCH || location.search);
      if (m) buy.prefill(decodeURIComponent(m[1].replace(/\+/g, ' ')));
    }
    if (!IS_STORE) startBuyerListener(); // lets your seller tab hand cards to this one
    // On a card's own page in the seller portal, offer a button that sends it to your buyer tab
    const mm = IS_STORE && /\/admin\/product\/manage\/(\d+)/.exec(window.__TQA_PATH || location.pathname);
    if (mm) {
      $('launcher2').hidden = false;
      $('launcher2').addEventListener('click', () => {
        const id = Number(mm[1]);
        const t = /Pricing summary for ([^\n\r]+)/.exec(document.body.innerText || '');
        const meta = metaCache.get(id) || {};
        sendToBuyer({ type: 'product', id, n: meta.n || (t && t[1].trim()) || 'Card ' + id, s: meta.s || '', r: meta.r || '', num: meta.num || '', line: meta.line || '' });
      });
    }
  })();

  // handy for debugging from the console
  window.__tqa = { state, openApp, closeApp, inv, rep, buy, setTab, owned, manageCache, sendToBuyer, myTabId, renderQueue, getTonight: () => tonight };
})();
