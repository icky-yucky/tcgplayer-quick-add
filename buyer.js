/* TCGplayer Quick Add - Buyer tab.
 * On www.tcgplayer.com it reads the same public marketplace data the product page uses (search + listings) and shows
 * it the way a buyer wants it: a "cheapest by type and condition" grid, real filters, and sorting by type.
 * On the seller portal the browser won't let us read that data, so this tab is a card finder that opens the
 * buyer view on TCGplayer. Loaded before content.js, which calls TQA_BUY.create(ctx). */
(function (root) {
  'use strict';

  const CSS = `
.buyview{display:none;grid-column:1/-1;min-height:0;grid-template-columns:minmax(300px,370px) minmax(0,1fr)}
.shell[data-tab="buy"] .buyview{display:grid}
.shell[data-tab="buy"] .searchcol,.shell[data-tab="buy"] .entry,.shell[data-tab="buy"] .invview,.shell[data-tab="buy"] .queue{display:none}
.shell[data-tab="buy"] main,.shell.v-grid[data-tab="buy"] main{grid-template-columns:minmax(0,1fr)}
.shell[data-tab="buy"] .setwrap,.shell[data-host="www"] #game,.shell[data-host="www"] .setwrap{display:none}
.bv-left{display:flex;flex-direction:column;min-height:0;border-right:1px solid var(--line)}
.bv-bar{padding:16px 16px 10px;display:flex;gap:8px}
.bv-bar .txt{flex:1;min-width:0}
.bv-nav{width:34px;flex:none;border:1px solid var(--line);background:var(--panel2);color:var(--text);border-radius:10px;font-size:20px;line-height:1;cursor:pointer;padding:0 0 3px}
.bv-nav:hover:not(:disabled){border-color:rgba(255,255,255,.28)}
.bv-nav:disabled{opacity:.3;cursor:default}
.bv-bar select{padding:8px 9px;font-size:13px}
.bv-list{flex:1;overflow:auto;padding:4px 10px 10px;position:relative}
.bv-p{display:flex;gap:12px;align-items:center;padding:8px 10px;height:76px;border-radius:12px;cursor:pointer;border:1px solid transparent;contain:layout paint style}
.bv-p:hover{background:rgba(255,255,255,.035)}
.bv-p.on{background:linear-gradient(90deg,rgba(139,124,255,.2),rgba(82,199,240,.07));border-color:rgba(139,124,255,.55)}
.bv-p img{width:40px;height:56px;border-radius:5px;object-fit:cover;background:#1a1e29;flex:none}
.bv-p .grow{min-width:0;flex:1}
.bv-p .t{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bv-p .m{color:var(--mute);font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bv-p .pr{font-size:12px;color:var(--acc2);font-weight:700;margin-top:2px}
.bv-right{display:flex;flex-direction:column;min-height:0;min-width:0;overflow:auto}
.bv-head{display:flex;gap:16px;padding:18px 20px 8px;align-items:flex-start}
.bv-head .art{width:84px;aspect-ratio:5/7}
.bv-head h2{margin:0 0 3px;font-size:21px}
.bv-head p{margin:0;color:var(--mute)}
.bv-head .acts{margin-left:auto;display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end}
.bv-link{display:inline-flex;align-items:center;gap:6px;text-decoration:none;color:var(--text);background:var(--panel2);border:1px solid var(--line);border-radius:10px;padding:7px 12px;font-weight:700;font-size:13px;cursor:pointer}
.bv-link:hover{border-color:rgba(255,255,255,.28)}
.bv-link.go{background:linear-gradient(135deg,var(--acc),var(--acc2));color:#0b0c12;border:0}
.bv-sec{padding:6px 20px 10px}
.bv-sec h3{margin:6px 0 8px;font-size:11px;letter-spacing:.9px;text-transform:uppercase;color:var(--dim);font-weight:700;display:flex;justify-content:space-between}
.bvm{display:grid;grid-template-columns:104px repeat(5,minmax(0,1fr));gap:6px}
.bvm .h{font-size:11px;letter-spacing:.6px;text-transform:uppercase;color:var(--dim);text-align:center;padding:2px 0}
.bvm .rl{display:flex;align-items:center;gap:8px;font-weight:700;font-size:13px}
.bvm .c{border:1px solid var(--line);background:var(--panel2);border-radius:10px;padding:7px 4px;text-align:center;cursor:pointer;min-height:50px;color:var(--text);font:inherit;transition:background-color .12s,border-color .12s}
.bvm .c:hover{border-color:rgba(255,255,255,.28)}
.bvm .c b{display:block;font-size:14px;font-variant-numeric:tabular-nums}
.bvm .c small{display:block;color:var(--mute);font-size:11px}
.bvm .c.none{opacity:.35;cursor:default}
.bvm .c.best{border-color:#3ddc97;background:rgba(61,220,151,.12);box-shadow:0 0 0 1px rgba(61,220,151,.4)}
.bvm .c.best b{color:#6ff0b6}
.bvm .c.cb b{color:#6ff0b6}
.bvm .c.sel{outline:2px solid rgba(139,124,255,.9);outline-offset:1px}
.bvm .c.ld{background:linear-gradient(90deg,#171b26 25%,#202638 50%,#171b26 75%);background-size:200% 100%;animation:sh 1.2s infinite linear}
.bv-fil{display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:4px 20px 8px}
.bv-fil .lab{font-size:11px;letter-spacing:.8px;text-transform:uppercase;color:var(--dim);margin-right:2px}
.bv-fil select,.bv-fil input[type=number]{background:var(--panel2);border:1px solid var(--line);border-radius:8px;padding:5px 8px;font-size:12.5px;color:var(--text);outline:none}
.bv-fil input[type=number]{width:56px}
.bv-fil label{display:flex;gap:6px;align-items:center;cursor:pointer;color:var(--mute);font-size:12.5px}
.bv-fil input[type=checkbox]{accent-color:#8b7cff}
.bvc{border:1px solid var(--line);background:var(--panel2);color:var(--mute);border-radius:8px;padding:4px 10px;font-weight:700;font-size:12px;cursor:pointer;display:inline-flex;gap:6px;align-items:center}
.bvc:hover{color:var(--text)}
.bvc.on{background:rgba(139,124,255,.26);color:#fff;border-color:rgba(139,124,255,.6)}
.bvc small{color:inherit;opacity:.7;font-weight:600}
.bv-sum{padding:2px 20px 8px;color:var(--mute);font-size:12.5px;display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.bv-sum b{color:var(--text)}
.bvt{padding:0 12px 16px}
.bvr,.bvh{display:grid;grid-template-columns:44px 42px 44px 66px 58px 72px minmax(120px,1fr) minmax(90px,auto) 60px;gap:10px;align-items:center;padding:0 10px}
.bvh{height:30px;font-size:11px;letter-spacing:.8px;text-transform:uppercase;color:var(--dim);border-bottom:1px solid var(--line);position:sticky;top:0;background:#0d1017;z-index:2}
.bvh .r{text-align:right}
.bvr{height:46px;border-bottom:1px solid rgba(255,255,255,.04);content-visibility:auto;contain-intrinsic-size:auto 46px}
.bvr:hover{background:rgba(255,255,255,.03)}
.bvr.best{background:linear-gradient(90deg,rgba(61,220,151,.14),transparent 60%);box-shadow:inset 3px 0 0 #3ddc97}
.bvr.under{background:linear-gradient(270deg,rgba(255,180,84,.07),transparent 22%);box-shadow:inset -2px 0 0 rgba(255,180,84,.45)}
.bvr.best.under{background:linear-gradient(90deg,rgba(61,220,151,.14),transparent 45%),linear-gradient(270deg,rgba(255,180,84,.07),transparent 22%);box-shadow:inset 3px 0 0 #3ddc97,inset -2px 0 0 rgba(255,180,84,.45)}
.bvm .c.under{box-shadow:0 0 0 1px rgba(255,180,84,.25),0 0 8px rgba(255,180,84,.12)}
.bv-sum .ul{color:var(--warn);opacity:.65;font-weight:600}
.bvr .num{text-align:right;font-variant-numeric:tabular-nums}
.bvr .tot{font-weight:800;font-variant-numeric:tabular-nums;text-align:right}
.bvr .sl{min-width:0}
.bvr .sl .n{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bvr .sl .m{font-size:11.5px;color:var(--mute);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bvr .tg{display:flex;gap:4px;flex-wrap:wrap}
.tag{font:800 9.5px/1 ui-sans-serif,system-ui,sans-serif;letter-spacing:.4px;text-transform:uppercase;padding:3px 6px;border-radius:5px;background:rgba(255,255,255,.08);color:#cfd5e3;white-space:nowrap}
.tag.d{background:rgba(82,199,240,.16);color:var(--acc2)}
.tag.g{background:rgba(255,180,84,.18);color:var(--warn)}
.bvr a.go{color:var(--acc);text-decoration:none;font-weight:700;font-size:12.5px;text-align:right}
.bvr a.go:hover{text-decoration:underline}
.bvg{display:flex;justify-content:space-between;align-items:center;padding:14px 10px 6px;font-weight:800;font-size:13px;border-bottom:1px solid var(--line)}
.bvg span{color:var(--mute);font-weight:600;font-size:12px}
.bv-more{margin:12px auto;display:block}
.bv-empty{display:grid;place-items:center;text-align:center;color:var(--dim);padding:48px 24px;flex:1}
.bv-empty b{display:block;color:var(--mute);font-size:15px;margin-bottom:6px}
.bv-store{padding:22px 24px;color:var(--mute);line-height:1.55;max-width:560px}
.bv-store h3{color:var(--text);margin:0 0 6px;font-size:16px}
@media (max-width:1000px){.buyview{grid-template-columns:1fr}.bv-left{border-right:0;max-height:340px}}
`;

  const API = 'https://mp-search-api.tcgplayer.com';
  const COND = [['Near Mint', 'NM'], ['Lightly Played', 'LP'], ['Moderately Played', 'MP'], ['Heavily Played', 'HP'], ['Damaged', 'DMG']];
  const LINES = [['pokemon', 'Pokémon'], ['magic', 'Magic'], ['yugioh', 'Yu-Gi-Oh!'], ['one-piece-card-game', 'One Piece'], ['disney-lorcana', 'Lorcana'], ['', 'All games']];
  const PAGE = 50; // the listings API's maximum page size
  const CAP = 300; // listings fetched up front; "Load more" adds the same again
  const SERVER_SORT = {
    total: { field: 'price+shipping', order: 'asc' },
    priceAsc: { field: 'price', order: 'asc' },
    priceDesc: { field: 'price', order: 'desc' },
    qtyDesc: { field: 'quantity', order: 'desc' },
  };
  const SORT_LABELS = [
    ['total', 'Price + shipping, low to high'],
    ['type', 'Type, then condition, then price'],
    ['cond', 'Condition, then type, then price'],
    ['priceAsc', 'Price only, low to high'],
    ['priceDesc', 'Price only, high to low'],
    ['qtyDesc', 'Most copies available'],
    ['rating', 'Best seller rating'],
  ];

  function create(ctx) {
    const { L, state, store, esc, img, toast, mount, isStore } = ctx;
    const B = {
      q: '', line: 'pokemon', results: [], active: 0, busy: false, err: '',
      sel: null, facets: null, matrix: new Map(), mDone: 0, mTotal: 0,
      rows: [], total: 0, next: 0, loadingRows: false, rowErr: '',
      f: { printings: new Set(), conds: new Set(), lang: 'English', direct: false, gold: false, minQty: 1 },
      sort: 'total', prefSort: 'total', preset: null, group: false, rowTok: 0, facTok: 0, searchTok: 0,
    };

    mount.innerHTML = isStore
      ? `<div class="bv-left">
           <div class="bv-bar"><button type="button" class="bv-nav" data-nav="-1" title="Back to the previous card" aria-label="Back" disabled>‹</button><button type="button" class="bv-nav" data-nav="1" title="Forward" aria-label="Forward" disabled>›</button><input class="txt bv-q" placeholder="Name or number (63, sv02 63)…" autocomplete="off" spellcheck="false"></div>
           <div class="bv-list"></div>
           <div style="padding:10px 12px;border-top:1px solid var(--line)"><button type="button" class="bv-link go bv-openall" style="width:100%;justify-content:center">Send this search to my buyer tab ↗</button></div>
         </div>
         <div class="bv-right"></div>`
      : `<div class="bv-left">
           <div class="bv-bar"><button type="button" class="bv-nav" data-nav="-1" title="Back to the previous card" aria-label="Back" disabled>‹</button><button type="button" class="bv-nav" data-nav="1" title="Forward" aria-label="Forward" disabled>›</button><input class="txt bv-q" placeholder="Name or number (063/193)…" autocomplete="off" spellcheck="false">
             <select class="bv-line" aria-label="Game">${LINES.map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select></div>
           <div class="bv-list"></div>
         </div>
         <div class="bv-right"></div>`;
    const q$ = (s) => mount.querySelector(s);
    const listEl = q$('.bv-list'), rightEl = q$('.bv-right'), qEl = q$('.bv-q');

    /* ---------------------------------------------------------------- prefs */
    async function load() {
      const p = await store.get('buyer', null);
      if (p) {
        if (typeof p.line === 'string') B.line = p.line;
        if (p.lang) B.f.lang = p.lang;
        B.f.direct = !!p.direct; B.f.gold = !!p.gold;
        B.f.minQty = Math.max(1, Number(p.minQty) || 1);
        if (p.sort) B.sort = p.sort;
        B.group = !!p.group;
      }
      B.prefSort = B.sort;
      const ls = q$('.bv-line'); if (ls) ls.value = B.line;
    }
    const savePrefs = () => store.set('buyer', { line: B.line, lang: B.f.lang, direct: B.f.direct, gold: B.f.gold, minQty: B.f.minQty, sort: B.prefSort, group: B.group });

    /* ---------------------------------------------------------------- marketplace calls (same ones the site's pages make) */
    async function api(path, body, signal) {
      const r = await fetch(API + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal });
      if (!r.ok) throw new Error('TCGplayer answered ' + r.status);
      const j = await r.json();
      if (j.errors && j.errors.length) throw new Error('TCGplayer could not run that search');
      return j.results && j.results[0] ? j.results[0] : { results: [], totalResults: 0, aggregations: {} };
    }

    /** A card number like "63/193" (or "#063 / 193"): modern sets store it zero-padded ("063/193"), older ones plain ("63/124"). */
    async function searchMarket(q, line, signal) {
      const t = q.trim().replace(/^#\s*/, '');
      const m = /^(\d{1,3})\s*\/\s*(\d{1,3})$/.exec(t);
      if (!m) {
        // a name and a full number in either order ("jangmo-o 073/103"): search the name, keep the cards with that number
        const nm = /(?:^|\s)#?(\d{1,3})\s*\/\s*(\d{1,3})(?=\s|$)/.exec(t);
        const name = nm ? t.replace(nm[0], ' ').replace(/\s+/g, ' ').trim() : '';
        if (nm && name) {
          const z = (s) => String(s || '').replace(/^0+(?=\d)/, '');
          const hits = (await searchOnce(name, line, signal, 60)).filter((p) => {
            const [a, b] = String(p.num || '').split('/');
            return z(a) === z(nm[1]) && z(b) === z(nm[2]);
          });
          if (hits.length) return hits;
        }
        return searchOnce(t, line, signal);
      }
      const padded = `${m[1].padStart(3, '0')}/${m[2]}`, plain = `${Number(m[1])}/${m[2]}`;
      const first = await searchOnce(padded, line, signal);
      return first.length || padded === plain ? first : searchOnce(plain, line, signal);
    }

    async function searchOnce(q, line, signal, size) {
      const r0 = await api('/v1/search/request?q=' + encodeURIComponent(q) + '&isList=true', {
        algorithm: 'sales_synonym_v2', from: 0, size: size || 24,
        filters: { term: line ? { productLineName: [line] } : {}, range: {}, match: {} },
        listingSearch: { filters: { term: { sellerStatus: 'Live', channelId: 0 }, range: { quantity: { gte: 1 } }, exclude: { channelExclusion: 0 } }, context: { cart: {} } },
        context: { cart: {}, shippingCountry: 'US' }, settings: { useFuzzySearch: true, didYouMean: {} }, sort: {},
      }, signal);
      return r0.results.map((p) => ({
        id: Math.round(p.productId), n: p.productName, s: p.setName, r: p.rarityName, line: p.productLineName,
        num: p.customAttributes && p.customAttributes.number, lowest: p.lowestPrice, lowShip: p.lowestPriceWithShipping,
        market: p.marketPrice, listings: Math.round(p.totalListings || 0), foilOnly: !!p.foilOnly, sealed: !!p.sealed,
      }));
    }

    /** filters -> the API's `term` block. `omit` drops printing/condition (used by the facet and grid calls). */
    function term(omit) {
      const t = { sellerStatus: 'Live', channelId: 0 };
      if (B.f.lang) t.language = [B.f.lang];
      if (!omit && B.f.printings.size) t.printing = [...B.f.printings];
      if (!omit && B.f.conds.size) t.condition = [...B.f.conds];
      if (B.f.direct) t.directSeller = true;
      if (B.f.gold) t.goldSeller = true;
      return t;
    }
    const lbody = (t, from, size, sort) => ({
      filters: { term: t, range: { quantity: { gte: B.f.minQty || 1 } }, exclude: { channelExclusion: 0 } },
      from, size, sort: sort || SERVER_SORT.total, context: { shippingCountry: 'US', cart: {} }, aggregations: [],
    });
    const listings = (pid, body) => api('/v1/product/' + pid + '/listings', body);

    /* ---------------------------------------------------------------- search + picker */
    let sT;
    function runSearch() {
      clearTimeout(sT);
      const q = B.q.trim();
      if (q.length < 2) { B.results = []; B.busy = false; B.err = ''; renderList(); return; }
      B.busy = true; renderList();
      const tok = ++B.searchTok;
      sT = setTimeout(async () => {
        try {
          const res = isStore ? await ctx.catalogSearch(q) : await searchMarket(q, B.line);
          if (tok !== B.searchTok) return;
          B.results = res; B.active = 0; B.err = '';
        } catch (e) {
          if (tok !== B.searchTok || e.name === 'AbortError') return;
          B.results = []; B.err = e.message;
        }
        B.busy = false; renderList();
      }, 200);
    }

    function renderList() {
      if (B.err) { listEl.innerHTML = `<div class="err">${esc(B.err)}</div>`; return; }
      if (B.busy && !B.results.length) { listEl.innerHTML = '<div style="padding:8px">' + '<div class="sk" style="height:64px;margin:8px 0"></div>'.repeat(5) + '</div>'; return; }
      if (!B.results.length) {
        listEl.innerHTML = `<div class="bv-empty"><div><b>${B.q.trim().length < 2 ? 'Find a card' : 'No matches'}</b>${B.q.trim().length < 2 ? 'Type a name, then pick the card to see every listing sorted by type and condition.' : 'Try a different name.'}</div></div>`;
        return;
      }
      listEl.innerHTML = B.results.map((p, i) => `<div class="bv-p${i === B.active ? ' on' : ''}${B.sel && B.sel.id === p.id ? ' cur' : ''}" data-i="${i}">
        <img loading="lazy" decoding="async" src="${img(p.id, 200)}" alt="">
        <div class="grow"><div class="t">${esc(p.n)}</div><div class="m">${esc(p.s || '')}${p.num ? ' · #' + esc(p.num) : ''}${p.r ? ' · ' + esc(p.r) : ''}</div>
        ${p.lowest != null ? `<div class="pr">from $${L.fmt(p.lowest)} · ${p.listings} listings</div>` : ''}</div></div>`).join('');
      listEl.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
    }
    function setActive(i) {
      if (!B.results.length) return;
      B.active = Math.max(0, Math.min(B.results.length - 1, i));
      listEl.querySelectorAll('.bv-p').forEach((n) => n.classList.toggle('on', Number(n.dataset.i) === B.active));
      listEl.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
    }

    /* ---------------------------------------------------------------- selecting a card */
    const pageUrl = (p, o) => {
      const qs = new URLSearchParams();
      qs.set('Language', (o && o.lang) || B.f.lang || 'English');
      if (o && o.cond) qs.set('Condition', o.cond);
      if (o && o.printing) qs.set('Printing', o.printing);
      return `https://www.tcgplayer.com/product/${p.id}?${qs.toString()}`;
    };

    /** opts (from "Open in Buyer"): {printing, cond (full name), sort}. They apply to this card only;
     *  filters that this card doesn't actually have are dropped once its facets arrive. */
    /* Back / forward through the cards you've opened, remembering the filters and sort you had on each. */
    B.hist = []; B.hi = -1;
    const snap = () => ({ printings: [...B.f.printings], conds: [...B.f.conds], sort: B.sort });
    function pushHist(p) {
      if (B.hist[B.hi]) B.hist[B.hi].snap = snap(); // remember how this card looked when you left it
      if (B.hist[B.hi] && B.hist[B.hi].p.id === p.id) { B.hist[B.hi].p = p; return; }
      B.hist = B.hist.slice(0, B.hi + 1);
      B.hist.push({ p, snap: null });
      if (B.hist.length > 60) B.hist.shift();
      B.hi = B.hist.length - 1;
    }
    function updateNav() {
      const back = q$('.bv-nav[data-nav="-1"]'), fwd = q$('.bv-nav[data-nav="1"]');
      if (!back || !fwd) return;
      const prev = B.hist[B.hi - 1], next = B.hist[B.hi + 1];
      back.disabled = !prev; fwd.disabled = !next;
      back.title = prev ? 'Back to ' + prev.p.n : 'Back to the previous card';
      fwd.title = next ? 'Forward to ' + next.p.n : 'Forward';
    }
    function go(d) {
      const n = B.hi + d;
      if (n < 0 || n >= B.hist.length) return;
      if (B.hist[B.hi]) B.hist[B.hi].snap = snap();
      B.hi = n;
      const e = B.hist[n];
      selectProduct(e.p, e.snap ? { restore: e.snap } : undefined, true);
    }
    mount.addEventListener('click', (e) => { const b = e.target.closest('.bv-nav'); if (b && !b.disabled) go(Number(b.dataset.nav)); });
    mount.addEventListener('mouseup', (e) => { // the mouse's own back / forward buttons
      if (e.button === 3) { e.preventDefault(); go(-1); } else if (e.button === 4) { e.preventDefault(); go(1); }
    });

    function selectProduct(p, opts, nav) {
      if (!nav) pushHist(p);
      B.sel = p;
      B.facets = null; B.matrix = new Map(); B.rows = []; B.total = 0; B.streams = null; B.rowErr = '';
      B.f.printings.clear(); B.f.conds.clear();
      B.preset = null;
      B.sort = B.prefSort;
      if (opts && (opts.printing || opts.cond || opts.sort)) {
        B.preset = { printing: opts.printing || '', cond: opts.cond || '' };
        if (opts.printing) B.f.printings.add(opts.printing);
        if (opts.cond) B.f.conds.add(opts.cond);
        if (opts.sort && SERVER_SORT[opts.sort]) B.sort = opts.sort;
      }
      if (opts && opts.restore) {
        B.preset = {};
        opts.restore.printings.forEach((v) => B.f.printings.add(v));
        opts.restore.conds.forEach((v) => B.f.conds.add(v));
        if (opts.restore.sort) B.sort = opts.restore.sort;
      }
      updateNav();
      renderList();
      if (isStore) { renderRight(); return; }
      renderRight();
      reloadAll();
    }

    /** facets (which types/conditions exist) -> the grid -> the table; all token-guarded so a newer pick wins. */
    async function reloadAll() {
      const p = B.sel; if (!p) return;
      const ftok = ++B.facTok;
      B.matrix = new Map(); B.mDone = 0; B.mTotal = 0;
      try {
        const f0 = await listings(p.id, lbody(term(true), 0, 0));
        if (ftok !== B.facTok) return;
        const agg = f0.aggregations || {};
        B.facets = { total: f0.totalResults || 0, printing: agg.printing || [], condition: agg.condition || [], language: agg.language || [] };
        // A preset type/condition this card doesn't have (e.g. a printing name TCGplayer words differently) would show nothing: drop it.
        if (B.preset) {
          const has = (arr, v) => (arr || []).some((x) => x.value === v && x.count > 0);
          for (const v of [...B.f.printings]) if (!has(B.facets.printing, v)) B.f.printings.delete(v);
          for (const v of [...B.f.conds]) if (!has(B.facets.condition, v)) B.f.conds.delete(v);
          B.preset = null;
        }
      } catch (e) { if (ftok !== B.facTok) return; B.facets = { total: 0, printing: [], condition: [], language: [] }; B.rowErr = e.message; }
      renderRight();
      loadRows(true);
      loadMatrix(ftok);
    }

    // With a price-only sort the grid ranks and shows the price alone (no shipping), so it matches the list under it.
    /** Priced under the cheapest listing of the condition below it (same type)? Compared with the nearest worse
     *  condition that has any listing. Returns {cond, val} for that worse condition, or null. */
    function underBelow(printing, cond, val) {
      const i = COND.findIndex((c) => c[0] === cond);
      if (i < 0) return null;
      for (let j = i + 1; j < COND.length; j++) {
        const c = B.matrix.get(printing + '|' + COND[j][0]);
        if (c && c.best) { const w = cellVal(c.best); return val < w - 0.004 ? { cond: COND[j][0], val: w } : null; }
      }
      return null;
    }
    const priceOnly = () => B.sort === 'priceAsc' || B.sort === 'priceDesc';
    const cellVal = (b) => (B.mxPriceOnly ? b.price : b.total);
    function reloadMatrix() {
      if (!B.facets) return;
      B.matrix = new Map(); B.mDone = 0;
      renderMatrix();
      loadMatrix(++B.facTok);
    }
    async function loadMatrix(ftok) {
      const p = B.sel;
      B.mxPriceOnly = priceOnly();
      const msort = B.mxPriceOnly ? SERVER_SORT.priceAsc : SERVER_SORT.total;
      const prints = (B.facets.printing || []).filter((x) => x.count > 0).map((x) => x.value);
      const jobs = [];
      for (const pr of prints) for (const [full] of COND) jobs.push([pr, full]);
      B.mTotal = jobs.length; B.mDone = 0;
      let i = 0;
      const worker = async () => {
        while (i < jobs.length) {
          const [pr, full] = jobs[i++];
          try {
            const t = term(true); t.printing = [pr]; t.condition = [full];
            const r = await listings(p.id, lbody(t, 0, 1, msort));
            if (ftok !== B.facTok) return;
            B.matrix.set(pr + '|' + full, { count: r.totalResults || 0, best: r.results[0] ? L.normListing(r.results[0]) : null });
          } catch (e) { if (ftok !== B.facTok) return; B.matrix.set(pr + '|' + full, { count: 0, best: null, err: true }); }
          B.mDone++;
          scheduleMatrix();
        }
      };
      await Promise.all([worker(), worker(), worker(), worker()]);
      if (ftok === B.facTok) { renderMatrix(); renderTable(); } // rows compare against the grid, so redraw them once it is complete
    }
    let mT = 0;
    const scheduleMatrix = () => { if (mT) return; mT = setTimeout(() => { mT = 0; renderMatrix(); }, 90); };

    /* When you sort or group by type, load each type on its own, so a pile of cheap Normals can't push every
     * Reverse Holofoil off the list. Otherwise it's one stream: the cheapest listings overall. */
    const isBalanced = () => {
      const n = B.facets ? (B.facets.printing || []).length : 0;
      return (B.group || B.sort === 'type') && !B.f.printings.size && n > 1;
    };
    function makeStreams() {
      B.balanced = isBalanced();
      if (!B.balanced) return [{ key: '*', t: term(false), total: null, next: 0 }];
      return B.facets.printing.map((x) => { const t = term(false); t.printing = [x.value]; return { key: x.value, t, total: null, next: 0 }; });
    }
    const moreAvailable = () => !!B.streams && B.streams.some((s) => s.total != null && s.next < s.total);

    async function loadRows(reset) {
      const p = B.sel; if (!p) return;
      const tok = ++B.rowTok;
      if (reset || !B.streams) { B.streams = makeStreams(); B.rows = []; B.total = 0; B.rowErr = ''; }
      B.loadingRows = true; renderTable();
      const sortSpec = SERVER_SORT[B.sort] || SERVER_SORT.total;
      const quota = B.balanced ? 150 : CAP;
      try {
        const active = B.streams.filter((s) => s.total == null || s.next < s.total);
        const starts = active.map((s) => s.next);
        const firsts = await Promise.all(active.map((s) => listings(p.id, lbody(s.t, s.next, PAGE, sortSpec))));
        if (tok !== B.rowTok) return;
        const jobs = [];
        active.forEach((s, i) => {
          s.total = firsts[i].totalResults || 0;
          B.rows = B.rows.concat(firsts[i].results.map(L.normListing));
          s.next = starts[i] + PAGE;
          for (let f = starts[i] + PAGE; f < Math.min(s.total, starts[i] + quota); f += PAGE) jobs.push([s, f]);
        });
        B.total = B.streams.reduce((n, s) => n + (s.total || 0), 0);
        renderTable();
        let k = 0;
        const worker = async () => {
          while (k < jobs.length) {
            const [s, f] = jobs[k++];
            const r = await listings(p.id, lbody(s.t, f, PAGE, sortSpec));
            if (tok !== B.rowTok) return;
            B.rows = B.rows.concat(r.results.map(L.normListing));
            s.next = Math.max(s.next, f + PAGE);
          }
        };
        await Promise.all([worker(), worker(), worker()]);
        if (tok !== B.rowTok) return;
      } catch (e) {
        if (tok !== B.rowTok) return;
        B.rowErr = e.message;
      }
      B.loadingRows = false;
      renderTable();
    }

    /* ---------------------------------------------------------------- rendering */
    const money = (n) => '$' + (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const badge = (printing) => { const b = L.finishBadge(printing); return `<span class="fb ${b.kind}" title="${esc(b.title)}">${esc(b.code)}</span>`; };

    function renderRight() {
      const p = B.sel;
      if (!p) {
        rightEl.innerHTML = `<div class="bv-empty"><div><b>${isStore ? 'Compare listings on TCGplayer' : 'Pick a card'}</b>${isStore
          ? 'Find a card on the left, then open it in the buyer view. That view shows every listing sorted by type and condition, with the cheapest Near Mint Reverse Holofoil (or any combination) one click away.'
          : 'Search for any card. You will see the cheapest listing for every type and condition, and can sort and filter every listing.'}</div></div>`;
        return;
      }
      const head = `<div class="bv-head"><div class="art"><img src="${img(p.id, 400)}" alt=""></div>
        <div><h2>${esc(p.n)}</h2><p>${esc(p.s || '')}${p.num ? ' · #' + esc(p.num) : ''}${p.r ? ' · ' + esc(p.r) : ''}</p>
        ${p.market ? `<p>Market <b style="color:var(--text)">${money(p.market)}</b></p>` : ''}</div>
        <div class="acts">${isStore
          ? '<button type="button" class="bv-link go bv-send">Send to my buyer tab ↗</button>'
          : `<a class="bv-link" href="${esc(pageUrl(p))}" target="_blank" rel="noopener">Open on TCGplayer ↗</a>`}</div></div>`;
      if (isStore) { rightEl.innerHTML = head + `<div class="bv-store"><h3>Why it opens on TCGplayer</h3>TCGplayer only lets its own pages read marketplace listings, so the comparison runs on a tcgplayer.com tab. If you already have one open (a split window works well), the card is sent straight to it; otherwise a new tab opens.</div>`; return; }
      rightEl.innerHTML = head + `<div class="bv-sec bv-mx"></div><div class="bv-fil"></div><div class="bv-sum"></div><div class="bvt"></div>`;
      renderMatrix(); renderFilters(); renderTable();
    }

    function renderMatrix() {
      const el = rightEl.querySelector('.bv-mx'); if (!el) return;
      if (!B.facets) { el.innerHTML = '<h3>Cheapest by type and condition</h3><div class="sk" style="height:110px"></div>'; return; }
      const prints = (B.facets.printing || []).filter((x) => x.count > 0).map((x) => x.value).sort((a, b) => L.printRank(a) - L.printRank(b));
      if (!prints.length) { el.innerHTML = ''; return; }
      let bestKey = null, bestTotal = Infinity;
      const colBest = {}; // cheapest type in each condition column
      B.matrix.forEach((c, k) => {
        if (!c.best) return;
        const v = cellVal(c.best);
        if (v < bestTotal) { bestTotal = v; bestKey = k; }
        const col = k.split('|')[1];
        if (!(col in colBest) || v < colBest[col]) colBest[col] = v;
      });
      let h = `<h3><span>Cheapest by type and condition <span style="text-transform:none;letter-spacing:0;font-weight:600">(${B.mxPriceOnly ? 'price only, no shipping' : 'price + shipping'}, one card)</span></span><span>${B.mDone < B.mTotal ? `loading ${B.mDone}/${B.mTotal}…` : 'click a cell to filter'}</span></h3><div class="bvm"><div></div>${COND.map(([, s]) => `<div class="h">${s}</div>`).join('')}`;
      for (const pr of prints) {
        h += `<div class="rl">${badge(pr)}<span>${esc(pr)}</span></div>`;
        for (const [full] of COND) {
          const k = pr + '|' + full, c = B.matrix.get(k);
          const sel = B.f.printings.has(pr) && B.f.conds.has(full) && B.f.printings.size === 1 && B.f.conds.size === 1;
          const under = c && c.best ? underBelow(pr, full, cellVal(c.best)) : null;
          if (!c) h += '<div class="c ld"></div>';
          else if (!c.best) h += '<div class="c none"><b>–</b><small>none</small></div>';
          else h += `<button type="button" class="c${k === bestKey ? ' best' : cellVal(c.best) === colBest[full] ? ' cb' : ''}${sel ? ' sel' : ''}${under ? ' under' : ''}" data-p="${esc(pr)}" data-c="${esc(full)}" title="${esc(c.best.seller)} · ${c.count} listing${c.count > 1 ? 's' : ''}${B.mxPriceOnly ? ' · shipping not included' : ''}${under ? ` · cheaper than the cheapest ${under.cond} ($${under.val.toFixed(2)})` : ''}"><b>${money(cellVal(c.best))}</b><small>${k === bestKey ? '★ cheapest · ' : ''}${c.count} listed</small></button>`;
        }
      }
      el.innerHTML = h + '</div>';
    }

    function renderFilters() {
      const el = rightEl.querySelector('.bv-fil'); if (!el || !B.facets) return;
      const cnt = (arr, v) => ((arr || []).find((x) => x.value === v) || {}).count || 0;
      const prints = (B.facets.printing || []).map((x) => x.value).sort((a, b) => L.printRank(a) - L.printRank(b));
      const langs = [...new Set(['English', 'Japanese', 'German', 'French', 'Italian', 'Spanish', 'Portuguese', 'Korean', B.f.lang].filter(Boolean))];
      el.innerHTML =
        `<span class="lab">Type</span>${prints.map((pr) => `<button type="button" class="bvc${B.f.printings.has(pr) ? ' on' : ''}" data-fp="${esc(pr)}">${esc(pr)} <small>${cnt(B.facets.printing, pr)}</small></button>`).join('')}
         <span class="lab" style="margin-left:8px">Condition</span>${COND.map(([full, s]) => `<button type="button" class="bvc${B.f.conds.has(full) ? ' on' : ''}" data-fc="${esc(full)}" title="${full}">${s} <small>${cnt(B.facets.condition, full)}</small></button>`).join('')}
         <span class="lab" style="margin-left:8px">Language</span><select class="bf-lang">${langs.map((l) => `<option${l === B.f.lang ? ' selected' : ''}>${esc(l)}</option>`).join('')}<option value=""${B.f.lang ? '' : ' selected'}>All languages</option></select>
         <label><input type="checkbox" class="bf-direct" ${B.f.direct ? 'checked' : ''}> Direct only</label>
         <label><input type="checkbox" class="bf-gold" ${B.f.gold ? 'checked' : ''}> Gold Star only</label>
         <label>Min qty <input type="number" min="1" max="99" class="bf-qty" value="${B.f.minQty}"></label>
         <span class="lab" style="margin-left:8px">Sort</span><select class="bf-sort">${SORT_LABELS.map(([v, n]) => `<option value="${v}"${v === B.sort ? ' selected' : ''}>${n}</option>`).join('')}</select>
         <label><input type="checkbox" class="bf-group" ${B.group ? 'checked' : ''}> Group by type</label>`;
    }

    const viewRows = () => L.sortListings(B.rows, B.sort);

    const rowUnder = (r) => underBelow(r.printing, r.cond, B.mxPriceOnly ? r.price : r.total);
    function rowHTML(r, best) {
      const link = pageUrl(B.sel, { lang: r.lang, cond: r.cond, printing: r.printing });
      const under = rowUnder(r);
      return `<div class="bvr${best ? ' best' : ''}${under ? ' under' : ''}"${under ? ` title="Priced under the cheapest ${esc(under.cond)} listing ($${under.val.toFixed(2)})"` : ''}>
        <span>${badge(r.printing)}</span><b>${esc(L.COND_SHORT[r.cond] || r.cond || '')}</b><span class="num">×${r.qty}</span>
        <span class="num">${money(r.price)}</span><span class="num" style="color:var(--mute)">+${money(r.ship)}</span><span class="tot">${money(r.total)}</span>
        <div class="sl"><div class="n">${esc(r.seller)}</div><div class="m">${r.rating ? r.rating + '%' : '–'} · ${r.sales.toLocaleString('en-US')} sales${r.where ? ' · ' + esc(r.where) : ''}</div></div>
        <div class="tg">${r.direct ? '<span class="tag d">Direct</span>' : ''}${r.gold ? '<span class="tag g">Gold</span>' : ''}${r.pro ? '<span class="tag">Pro</span>' : ''}${r.verified ? '<span class="tag">Verified</span>' : ''}${r.photos ? '<span class="tag">Photo</span>' : ''}</div>
        <a class="go" href="${esc(link)}" target="_blank" rel="noopener" title="Open this card on TCGplayer with these filters">Open ↗</a></div>`;
    }

    function renderTable() {
      const sum = rightEl.querySelector('.bv-sum'), tb = rightEl.querySelector('.bvt');
      if (!sum || !tb) return;
      const rows = viewRows();
      const shown = rows.length;
      sum.innerHTML = B.loadingRows && !shown
        ? 'Loading listings…'
        : `<span><b>${B.total.toLocaleString('en-US')}</b> listing${B.total === 1 ? '' : 's'} match</span>${shown < B.total ? `<span>· showing ${shown}${B.sort === 'total' && !B.balanced ? ', the cheapest' : B.balanced ? ' (the cheapest of each type)' : ''}</span>` : ''}${rows.some(rowUnder) ? `<span class="ul">· ${rows.filter(rowUnder).length} priced under the grade below them</span>` : ''}${B.loadingRows ? '<span>· loading more…</span>' : ''}${B.rowErr ? `<span class="e" style="color:var(--err)">${esc(B.rowErr)}</span>` : ''}`;
      if (!shown) { tb.innerHTML = B.loadingRows ? '<div class="sk" style="height:180px;margin:8px"></div>' : `<div class="bv-empty"><div><b>No listings match</b>Loosen a filter.</div></div>`; return; }
      const rv = (r) => (priceOnly() ? r.price : r.total); // the highlighted row follows the sort: price alone, or price + shipping
      const bestTotal = Math.min(...rows.map(rv));
      let h = `<div class="bvh"><span>Type</span><span>Cond</span><span class="r">Qty</span><span class="r">Price</span><span class="r">Ship</span><span class="r">Total</span><span>Seller</span><span></span><span></span></div>`;
      if (B.group) {
        const groups = new Map();
        for (const r of rows) { if (!groups.has(r.printing)) groups.set(r.printing, []); groups.get(r.printing).push(r); }
        const order = [...groups.keys()].sort((a, b) => L.printRank(a) - L.printRank(b));
        for (const pr of order) {
          const g = groups.get(pr);
          const st = B.streams && B.streams.find((s) => s.key === pr);
          const of = st && st.total != null ? ` of ${st.total.toLocaleString('en-US')}` : order.length === 1 ? ` of ${B.total.toLocaleString('en-US')}` : '';
          h += `<div class="bvg"><div style="display:flex;gap:8px;align-items:center">${badge(pr)} ${esc(pr)}</div><span>${g.length}${of} shown · from ${money(Math.min(...g.map((x) => x.total)))}</span></div>`;
          h += g.map((r) => rowHTML(r, rv(r) === bestTotal)).join('');
        }
      } else {
        h += rows.map((r) => rowHTML(r, rv(r) === bestTotal)).join('');
      }
      if (moreAvailable() && !B.loadingRows) h += `<button type="button" class="mini bv-more">Load more <span style="opacity:.6">(${(B.total - B.rows.length).toLocaleString('en-US')} left)</span></button>`;
      tb.innerHTML = h;
    }

    /* ---------------------------------------------------------------- events */
    // From the seller portal, one click carries your search over to the buyer view.
    const openAll = q$('.bv-openall');
    const syncOpenAll = () => {};
    if (openAll) openAll.addEventListener('click', () => ctx.sendToBuyer({ type: 'search', q: B.q.trim() }));
    qEl.addEventListener('input', (e) => { B.q = e.target.value; syncOpenAll(); runSearch(); });
    qEl.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); setActive(B.active + 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(B.active - 1); }
      else if (e.key === 'Enter') { e.preventDefault(); const p = B.results[B.active]; if (p) selectProduct(p); }
    });
    listEl.addEventListener('click', (e) => { const n = e.target.closest('.bv-p'); if (!n) return; B.active = Number(n.dataset.i); selectProduct(B.results[B.active]); });
    const lineSel = q$('.bv-line');
    if (lineSel) lineSel.addEventListener('change', (e) => { B.line = e.target.value; savePrefs(); runSearch(); });

    const refilter = () => { renderMatrix(); renderFilters(); loadRows(true); };
    rightEl.addEventListener('click', (e) => {
      const cell = e.target.closest('.bvm .c[data-p]');
      if (cell) {
        const pr = cell.dataset.p, c = cell.dataset.c;
        const same = B.f.printings.size === 1 && B.f.printings.has(pr) && B.f.conds.size === 1 && B.f.conds.has(c);
        B.f.printings.clear(); B.f.conds.clear();
        if (!same) { B.f.printings.add(pr); B.f.conds.add(c); }
        refilter(); return;
      }
      const fp = e.target.closest('[data-fp]');
      if (fp) { const v = fp.dataset.fp; B.f.printings.has(v) ? B.f.printings.delete(v) : B.f.printings.add(v); refilter(); return; }
      const fc = e.target.closest('[data-fc]');
      if (fc) { const v = fc.dataset.fc; B.f.conds.has(v) ? B.f.conds.delete(v) : B.f.conds.add(v); refilter(); return; }
      if (e.target.closest('.bv-more')) { loadRows(false); return; }
      if (e.target.closest('.bv-send') && B.sel) ctx.sendToBuyer({ type: 'product', id: B.sel.id, n: B.sel.n, s: B.sel.s, r: B.sel.r, num: B.sel.num, line: B.sel.line });
    });
    rightEl.addEventListener('change', (e) => {
      const t = e.target;
      if (t.classList.contains('bf-lang')) { B.f.lang = t.value; savePrefs(); B.f.printings.clear(); B.f.conds.clear(); reloadAll(); }
      else if (t.classList.contains('bf-direct')) { B.f.direct = t.checked; savePrefs(); reloadAll(); }
      else if (t.classList.contains('bf-gold')) { B.f.gold = t.checked; savePrefs(); reloadAll(); }
      else if (t.classList.contains('bf-qty')) { B.f.minQty = Math.max(1, Math.min(99, parseInt(t.value, 10) || 1)); t.value = B.f.minQty; savePrefs(); reloadAll(); }
      else if (t.classList.contains('bf-sort')) {
        // price/quantity sorts are done by TCGplayer (so you get the true top of the list); the rest re-order what's loaded
        const prev = SERVER_SORT[B.sort] || SERVER_SORT.total, prevBal = B.balanced;
        B.sort = t.value; B.prefSort = B.sort; savePrefs();
        if (prev === (SERVER_SORT[B.sort] || SERVER_SORT.total) && prevBal === isBalanced()) renderTable(); else loadRows(true);
        if (priceOnly() !== !!B.mxPriceOnly) reloadMatrix(); // the grid follows: with or without shipping
      }
      else if (t.classList.contains('bf-group')) {
        const prevBal = B.balanced;
        B.group = t.checked; savePrefs();
        if (prevBal === isBalanced()) renderTable(); else loadRows(true);
      }
    });

    /* ---------------------------------------------------------------- showing + deep links */
    function productFromPage() {
      const m = (ctx.pathname || '').match(/\/product\/(\d+)/);
      if (!m) return null;
      const t = (ctx.title || '').replace(/\s*-\s*TCGplayer\.com.*$/i, '').split(' - ');
      return { id: Number(m[1]), n: t[0] || 'Card ' + m[1], s: t[1] || '', r: '', num: '', line: t[2] || '' };
    }
    function onShow() {
      if (!isStore && !B.sel) {
        const p = productFromPage();
        if (p) {
          const g = (k) => { const m = new RegExp('[?&]' + k + '=([^&]*)').exec(ctx.search || ''); return m ? decodeURIComponent(m[1].replace(/\+/g, ' ')) : ''; };
          selectProduct(p, { printing: g('tqa_print'), cond: g('tqa_cond'), sort: g('tqa_print') || g('tqa_cond') ? 'priceAsc' : '' });
        }
      }
      renderList(); if (!B.sel) renderRight();
      qEl.focus();
    }

    /** Start with a search already typed (used when the seller portal sends you here). */
    function prefill(q) {
      B.q = q; qEl.value = q; syncOpenAll(); runSearch();
    }

    renderList(); renderRight();
    /** Open a specific card (sent from the seller tab). */
    function openProduct(p, opts) {
      B.q = ''; qEl.value = '';
      selectProduct(p, opts);
    }

    return { load, onShow, prefill, openProduct, B, selectProduct, reloadAll, loadRows, render: () => { renderList(); renderRight(); } };
  }

  root.TQA_BUY = { create, CSS };
})(globalThis);
