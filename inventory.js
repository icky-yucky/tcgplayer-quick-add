/* TCGplayer Quick Add - Inventory tab.
 * Loaded before content.js, which calls TQA_INV.create(ctx) once the overlay exists.
 * Reads your listings through the same pages the portal uses, shows them in a fast editable table,
 * and sends every change through the shared, verified save queue (kind: 'set'). */
(function (root) {
  'use strict';

  const CSS = `
.shell[data-tab="inv"] main,.shell.v-grid[data-tab="inv"] main{grid-template-columns:minmax(0,1fr) 320px}
.shell[data-tab="inv"] .invview{grid-column:1}
.invview{flex-direction:column;overflow:hidden}
.ivbar{display:flex;gap:10px;align-items:center;padding:16px 16px 8px;flex-wrap:wrap}
.ivbar .txt{flex:1;min-width:220px}
.seg.tx button{width:auto;padding:0 12px;height:32px;font-weight:700;font-size:12.5px;white-space:nowrap}
.ivbar2{display:flex;gap:8px;align-items:center;padding:0 16px 10px;flex-wrap:wrap;color:var(--mute);font-size:12.5px}
.ivbar2 select,.ivbar select{padding:6px 9px;font-size:13px}
.ivc{border:1px solid var(--line);background:var(--panel2);color:var(--mute);border-radius:8px;padding:4px 10px;font-weight:700;font-size:12px;cursor:pointer}
.ivc:hover{color:var(--text)}
.ivc.on{background:rgba(139,124,255,.26);color:#fff;border-color:rgba(139,124,255,.6)}
.ivstats{display:flex;gap:8px;padding:0 16px 10px;flex-wrap:wrap;min-height:30px}
.ivbulk{margin:0 16px 10px;padding:10px 12px;border:1px solid rgba(139,124,255,.5);background:rgba(139,124,255,.1);border-radius:12px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;font-size:13px}
.ivbulk[hidden]{display:none}
.ivbulk input{width:62px;background:var(--panel2);border:1px solid var(--line);border-radius:8px;padding:5px 8px;outline:none;color:var(--text)}
.ivbulk .mini.go{background:linear-gradient(135deg,var(--acc),var(--acc2));color:#0b0c12;border:0;font-weight:800}
.ivbulk .mini.warn{border-color:rgba(255,107,122,.5);color:#ffd5da}
.ivbulk .mini.arm{background:#ff4d5e;color:#fff;border-color:#ff4d5e}
.ivhead,.ivr{display:grid;grid-template-columns:28px 40px minmax(150px,2.4fr) 74px 70px 92px 66px 66px 70px 74px;gap:10px;align-items:center;padding:0 16px}
.ivhead{height:32px;font-size:11px;letter-spacing:.8px;text-transform:uppercase;color:var(--dim);border-bottom:1px solid var(--line);background:rgba(255,255,255,.015);flex:none}
.ivhead .r{text-align:right}
.ivrows{flex:1;overflow:auto;position:relative}
.ivr{height:62px;border-bottom:1px solid rgba(255,255,255,.04);contain:layout paint style}
.ivr:hover{background:rgba(255,255,255,.025)}
.ivr.sel{background:rgba(139,124,255,.12)}
.ivr.pend{opacity:.5}
.ivr.old{background:linear-gradient(90deg,rgba(255,77,94,.16),rgba(255,140,0,.05) 55%,transparent);box-shadow:inset 3px 0 0 #ff4d5e}
.ivr.old.sel{background:linear-gradient(90deg,rgba(255,77,94,.2),rgba(139,124,255,.14))}
button.op{border:0;cursor:pointer;font-family:inherit}
button.op.old:hover{filter:brightness(1.12)}
.stat.old{cursor:pointer;color:#ffd5da;border-color:rgba(255,77,94,.6);background:rgba(255,77,94,.16);font-family:inherit}
.stat.old b{color:#fff}
.ivbase{margin:0 16px 10px;padding:9px 12px;border:1px solid var(--line);background:var(--panel2);border-radius:12px;display:flex;gap:10px;align-items:center;justify-content:space-between;font-size:12.5px;color:var(--mute)}
.ivbase[hidden]{display:none}
.ivbase input[type=date]{background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:4px 8px;color:var(--text);outline:none;margin:0 4px}
.ivr img{width:34px;height:48px;border-radius:5px;object-fit:cover;background:#1a1e29;display:block}
.ivr .t{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ivr .m{color:var(--mute);font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ivr .c-card{min-width:0}
.ivr .c-kind{display:flex;gap:6px;align-items:center}
.ivr .c-kind b{font-size:13px}
.ivr input[type=checkbox],.ivhead input[type=checkbox]{width:16px;height:16px;accent-color:#8b7cff;cursor:pointer}
.cell{width:100%;background:transparent;border:1px solid transparent;border-radius:8px;padding:6px 8px;color:var(--text);font:inherit;font-variant-numeric:tabular-nums;outline:none;text-align:right}
.cell:hover{border-color:var(--line)}
.cell:focus{background:var(--panel2);border-color:rgba(139,124,255,.7);box-shadow:0 0 0 3px rgba(139,124,255,.18)}
.cell.bad{border-color:var(--err);box-shadow:0 0 0 3px rgba(255,107,122,.2)}
.pm{position:relative}
.pm i{position:absolute;left:9px;top:50%;transform:translateY(-50%);color:var(--dim);font-style:normal;pointer-events:none}
.pm .cell{padding-left:20px}
.num{text-align:right;font-variant-numeric:tabular-nums;color:var(--mute)}
.dl{font-weight:800;font-size:11.5px;padding:3px 7px;border-radius:6px;white-space:nowrap}
.dl.hi{background:rgba(255,180,84,.16);color:var(--warn)}
.dl.lo{background:rgba(82,199,240,.14);color:var(--acc2)}
.dl.ok{color:var(--dim)}
.ivfoot{padding:8px 16px;border-top:1px solid var(--line);display:flex;gap:12px;align-items:center;color:var(--dim);font-size:12px;flex:none}
.ivfoot .bar{flex:1;height:4px;border-radius:4px;background:rgba(255,255,255,.08);overflow:hidden}
.ivfoot .bar i{display:block;height:100%;background:linear-gradient(90deg,var(--acc),var(--acc2));width:0;transition:width .2s}
.ivfoot .e{color:var(--err)}
.ivempty{display:grid;place-items:center;text-align:center;color:var(--dim);padding:48px 24px;height:100%}
.ivempty b{display:block;color:var(--mute);font-size:15px;margin-bottom:6px}
`;

  function create(ctx) {
    const { L, state, store, esc, img, toast, mount } = ctx;
    const CHUNK = 80;
    const S = {
      items: new Map(), // productId -> {id,n,s,r,num,line,t,rows:[{sku,cond,finish,name,qty,price,market,low,last}]}
      syncedAt: 0, syncing: false, prog: null, err: '',
      q: '', scope: 'all', sort: 'name', conds: new Set(), finish: '', line: '', showEmpty: false,
      selected: new Set(), view: [], bySku: new Map(), shown: CHUNK,
      els: new Map(), handled: new Set(), armed: null, autoTried: false,
      ages: new Map(), // sku -> {p: price when last seen, t: when that price was (first seen / last changed), k: 1 if a change was observed}
      subs: [],
    };

    /* ---------------------------------------------------------------- price age
     * TCGplayer exposes no "price last set" date, so we keep our own: the first time we see a price we date it
     * to your baseline (or today), and whenever we see it change, or you re-price it here, the clock restarts. */
    const DAY = 864e5;
    const thrMs = () => (Number(state.s.outdatedDays) || 30) * DAY;
    const baselineT = () => (state.s.priceBaseline > 0 ? Math.min(state.s.priceBaseline, Date.now()) : Date.now());
    const ageMs = (sku) => { const a = S.ages.get(sku); return a ? Math.max(0, Date.now() - a.t) : 0; };
    const isOld = (sku) => ageMs(sku) > thrMs();
    const ageDays = (sku) => Math.floor(ageMs(sku) / DAY);
    function productOld(pid) {
      const it = S.items.get(pid);
      let n = 0, days = 0;
      if (it) for (const r of it.rows) if (r.qty > 0 && isOld(r.sku)) { n++; days = Math.max(days, ageDays(r.sku)); }
      return { n, days };
    }
    let agesT;
    function saveAges() {
      clearTimeout(agesT);
      agesT = setTimeout(() => {
        const o = {};
        S.ages.forEach((a, sku) => { o[sku] = [a.p, a.t, a.k]; });
        store.set('ages', o);
      }, 1500);
    }
    function emit() { for (const f of S.subs) { try { f(); } catch (e) { /* ignore */ } } }
    function notePrices(mrows) {
      let changed = false;
      for (const r of mrows) {
        if (!(r.qty > 0) || !(r.price > 0)) continue;
        const a = S.ages.get(r.sku);
        if (!a) { S.ages.set(r.sku, { p: r.price, t: baselineT(), k: 0 }); changed = true; }
        else if (Math.abs(a.p - r.price) >= 0.005) { S.ages.set(r.sku, { p: r.price, t: Date.now(), k: 1 }); changed = true; }
      }
      if (changed) saveAges();
    }
    function touch(sku, price) { S.ages.set(sku, { p: price, t: Date.now(), k: 1 }); saveAges(); emit(); schedule(); }
    function markCurrent(skus) {
      let n = 0;
      for (const sku of skus) { const r = S.bySku.get(sku); if (r && r.price > 0) { S.ages.set(sku, { p: r.price, t: Date.now(), k: 1 }); n++; } }
      if (n) { saveAges(); emit(); toast(`Marked ${n} price${n > 1 ? 's' : ''} as current`); }
      S.selected.clear();
      render();
    }
    function settingsChanged() {
      // a new baseline re-dates every price we've never seen change
      S.ages.forEach((a) => { if (!a.k) a.t = baselineT(); });
      saveAges(); emit(); render();
    }

    mount.innerHTML = `
      <div class="ivbar">
        <input class="txt iv-q" placeholder="Search your inventory: name or number…" autocomplete="off" spellcheck="false">
        <div class="seg tx iv-scope" role="group" aria-label="Scope">
          <button type="button" data-scope="all" class="on">All</button>
          <button type="button" data-scope="old" title="Prices set more than the 'outdated after' number of days ago">Outdated</button>
          <button type="button" data-scope="tonight" title="Cards you added tonight with this tool">Tonight</button>
        </div>
        <select class="iv-sort" aria-label="Sort">
          <option value="oldest">Sort: oldest price first</option>
          <option value="name">Sort: name</option>
          <option value="set">Sort: set and number</option>
          <option value="priceDesc">Sort: price high to low</option>
          <option value="priceAsc">Sort: price low to high</option>
          <option value="qtyDesc">Sort: quantity</option>
          <option value="valueDesc">Sort: total value</option>
          <option value="over">Sort: most over market</option>
          <option value="under">Sort: most under market</option>
        </select>
        <button type="button" class="mini iv-sync">Sync</button>
      </div>
      <div class="ivbar2">
        <span class="iv-conds"></span>
        <select class="iv-finish" aria-label="Finish"><option value="">Any finish</option></select>
        <select class="iv-line" aria-label="Game" hidden><option value="">All games</option></select>
        <label style="display:flex;gap:6px;align-items:center;cursor:pointer"><input type="checkbox" class="iv-empty"> include qty 0</label>
      </div>
      <div class="ivstats"></div>
      <div class="ivbase" hidden>
        <span>TCGplayer doesn't record when a price was set, so ages count from when this tool first saw each listing. If you know when you last repriced, say so:
          <input type="date" class="iv-base-date" aria-label="Date your current prices were set">
          <button type="button" class="mini go iv-base-go">Use this date</button></span>
        <button type="button" class="mini iv-base-x" title="Hide this">✕</button>
      </div>
      <div class="ivbulk" hidden>
        <b class="iv-n"></b>
        <span>Price to <input class="iv-pct" value="100" inputmode="numeric" aria-label="Percent">% of
          <select class="iv-base"><option value="market">market</option><option value="lowest">lowest listing</option></select></span>
        <button type="button" class="mini go iv-apply">Reprice</button>
        <button type="button" class="mini iv-cur" title="Keep the price as it is, but reset its age">Mark prices current</button>
        <button type="button" class="mini warn iv-zero">Set qty to 0</button>
        <button type="button" class="mini iv-desel">Clear selection</button>
      </div>
      <div class="ivhead">
        <span><input type="checkbox" class="iv-all" aria-label="Select all shown"></span><span></span><span>Card</span><span>Cond</span><span class="r">Qty</span><span class="r">Your price</span><span class="r">Market</span><span class="r">Lowest</span><span class="r">vs mkt</span><span class="r">Value</span>
      </div>
      <div class="ivrows"></div>
      <div class="ivfoot"></div>`;
    const q$ = (sel) => mount.querySelector(sel);
    const rowsEl = q$('.ivrows');

    /* ---------------------------------------------------------------- persistence */
    let saveT;
    function save() {
      clearTimeout(saveT);
      saveT = setTimeout(() => {
        const items = [...S.items.values()].map((it) => ({
          id: it.id, n: it.n, s: it.s, r: it.r, num: it.num, line: it.line, t: it.t,
          rows: it.rows.map((r) => [r.sku, r.cond, r.finish, r.name, r.qty, r.price, r.market, r.low, r.last]),
        }));
        store.set('inv', { t: S.syncedAt, items });
      }, 1500);
    }
    async function load() {
      const d = await store.get('inv', null);
      if (d && Array.isArray(d.items)) {
        for (const it of d.items) {
          S.items.set(it.id, {
            id: it.id, n: it.n, s: it.s, r: it.r, num: it.num, line: it.line, t: it.t || 0,
            rows: (it.rows || []).map((a) => ({ sku: a[0], cond: a[1], finish: a[2], name: a[3], qty: a[4], price: a[5], market: a[6], low: a[7], last: a[8] })),
          });
        }
        S.syncedAt = d.t || 0;
      }
      const ag = await store.get('ages', null);
      if (ag) for (const [sku, a] of Object.entries(ag)) S.ages.set(Number(sku), { p: a[0], t: a[1], k: a[2] });
      for (const x of state.queue) S.handled.add(x.id); // old log entries shouldn't trigger edit toasts
      schedule();
    }

    /* ---------------------------------------------------------------- data: fresh reads keep the table current */
    ctx.manageHooks.push((id, mrows) => {
      notePrices(mrows);
      const total = mrows.reduce((n, r) => n + (r.qty || 0), 0);
      let it = S.items.get(id);
      if (!it && total <= 0) return;
      const meta = ctx.metaCache.get(id) || {};
      if (!it) it = { id, n: meta.n || (mrows[0] && mrows[0].productName) || 'Card ' + id, s: meta.s || '', r: meta.r || '', num: meta.num || '', line: meta.line || (mrows[0] && mrows[0].category) || '', t: 0, rows: [] };
      it.rows = mrows.map((r) => ({ sku: r.sku, cond: r.cond, finish: r.finish, name: r.name, qty: r.qty || 0, price: r.price, market: r.market, low: r.low, last: r.last }));
      it.t = Date.now();
      S.items.set(id, it);
      save();
      schedule();
    });

    async function sync() {
      if (S.syncing) return;
      S.syncing = true; S.err = ''; S.prog = { phase: 'Listing your cards…', done: 0, total: 0 };
      renderFoot();
      try {
        const prods = [];
        for (let page = 1; page < 30; page++) {
          const j = await ctx.postJSON(ctx.URLS.search, { SearchOptions: { SearchValue: '', CategoryId: 0, SetNameId: 0, ItemsPerPage: 1000, CurrentPageIndex: page, PageIndex: page, OnlyMyInventory: true } });
          const ps = j.Products || [];
          prods.push(...ps);
          if (!ps.length || prods.length >= j.TotalResults) break;
        }
        for (const p of prods) ctx.metaCache.set(p.ProductId, { id: p.ProductId, n: p.ProductName, s: p.SetName, r: p.Rarity, num: p.Number, line: p.ProductLine });
        const ids = prods.map((p) => p.ProductId);
        S.prog = { phase: 'Counting…', done: 0, total: ids.length };
        renderFoot();
        const qty = await ctx.fetchOwned(ids);
        const live = ids.filter((id) => (qty.get(id) || 0) > 0);
        const keep = new Set(live);
        for (const id of [...S.items.keys()]) if (!keep.has(id)) S.items.delete(id);
        S.prog = { phase: 'Reading listings…', done: 0, total: live.length };
        let next = 0, failed = 0;
        const worker = async () => {
          while (next < live.length) {
            const id = live[next++];
            try { await ctx.loadManage(id, { fresh: true }); } catch (e) { failed++; if (/expired/i.test(e.message)) throw e; }
            S.prog.done++;
            renderFoot();
          }
        };
        await Promise.all([worker(), worker()]);
        S.syncedAt = Date.now();
        if (failed) S.err = `${failed} listing${failed > 1 ? 's' : ''} couldn’t be read. Sync again to retry.`;
        save();
      } catch (e) {
        S.err = e.message;
      }
      S.syncing = false; S.prog = null;
      schedule();
    }

    /* ---------------------------------------------------------------- view model */
    let schedT = 0;
    function schedule() {
      if (schedT) return;
      schedT = setTimeout(() => { schedT = 0; render(); }, 120);
    }

    function computeView() {
      const all = L.invRows([...S.items.values()], S.showEmpty ? 0 : 1);
      S.bySku = new Map(all.map((r) => [r.sku, r]));
      S.all = all;
      const oldSet = new Set();
      for (const r of all) if (isOld(r.sku)) oldSet.add(r.sku);
      S.oldSet = oldSet;
      S.view = L.invQuery(all, { q: S.q, conds: S.conds, finish: S.finish, line: S.line, scope: S.scope, tn: ctx.getTonight().bySku, oldSet }, S.sort === 'oldest' ? 'name' : S.sort);
      if (S.sort === 'oldest') S.view.sort((a, b) => ageMs(b.sku) - ageMs(a.sku) || L.SORTS.name(a, b));
    }

    const money = (n) => '$' + (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    function rowSig(r) {
      const tn = Math.min(r.qty, ctx.getTonight().bySku.get(r.sku) || 0);
      return [r.qty, r.price, r.market, r.low, tn, S.selected.has(r.sku) ? 1 : 0, isOld(r.sku) ? ageDays(r.sku) : -1].join('|');
    }
    function rowHTML(r) {
      const tn = Math.min(r.qty, ctx.getTonight().bySku.get(r.sku) || 0);
      const old = isOld(r.sku);
      const d = L.deltaPct(r.price, L.refPrice(r));
      const dl = d == null ? '<span class="dl ok">–</span>'
        : Math.abs(d) < 0.1 ? '<span class="dl ok" title="Within 10% of market">≈</span>'
        : d > 0 ? `<span class="dl hi" title="Priced ${Math.round(d * 100)}% above market">↑${Math.round(d * 100)}%</span>`
        : `<span class="dl lo" title="Priced ${Math.round(-d * 100)}% below market">↓${Math.round(-d * 100)}%</span>`;
      const fb = L.finishBadge(r.finish || 'Normal');
      return `<span><input type="checkbox" class="iv-ck" ${S.selected.has(r.sku) ? 'checked' : ''} aria-label="Select"></span>
        <div class="c-art"><img loading="lazy" decoding="async" src="${img(r.pid, 75)}" alt=""></div>
        <div class="c-card"><div class="t">${esc(r.n)}</div><div class="m">${esc(r.s)}${r.num ? ' · #' + esc(r.num) : ''}${r.r ? ' · ' + esc(r.r) : ''}</div>${old || tn ? `<div class="ownrow">${old ? `<button type="button" class="op old" data-cur="${r.sku}" title="Price last set ${ageDays(r.sku)} days ago. Click to mark it as reviewed.">⏱ ${ageDays(r.sku)}d old ✓</button>` : ''}${tn ? `<span class="op tn">Tonight ×${tn}</span>` : ''}</div>` : ''}</div>
        <div class="c-kind"><b>${esc(r.cond || r.name || '')}</b><span class="fb ${fb.kind}" title="${esc(fb.title)}">${esc(fb.code)}</span></div>
        <div><input class="cell iv-qty" inputmode="numeric" value="${r.qty}" aria-label="Quantity"></div>
        <div class="pm"><i>$</i><input class="cell iv-price" inputmode="decimal" value="${r.price > 0 ? Number(r.price).toFixed(2) : ''}" aria-label="Your price"></div>
        <div class="num">${r.market > 0 ? money(r.market) : '–'}</div>
        <div class="num">${r.low > 0 ? money(r.low) : '–'}</div>
        <div class="r" style="text-align:right">${dl}</div>
        <div class="num" style="color:var(--text)">${money(r.qty * (r.price || 0))}</div>`;
    }

    /** Keyed update: only rows whose data changed are rebuilt, and a row you're typing in is never touched. */
    function patchRows() {
      const want = S.view.slice(0, S.shown);
      const frag = rowsEl;
      if (!want.length) {
        S.els.clear();
        const empty = !S.items.size
          ? (S.syncing ? '<b>Reading your listings…</b>They appear here as they load.' : '<b>No inventory loaded yet</b>Press Sync to read everything you currently list.')
          : '<b>Nothing matches</b>Try clearing a filter.';
        rowsEl.innerHTML = `<div class="ivempty"><div>${empty}</div></div>`;
        return;
      }
      rowsEl.querySelector('.ivempty')?.remove();
      want.forEach((r, i) => {
        let el = S.els.get(r.sku);
        const sig = rowSig(r);
        if (!el) {
          el = document.createElement('div');
          el.dataset.sku = r.sku; el.dataset.pid = r.pid;
          S.els.set(r.sku, el);
        } else if (el.dataset.sig === sig) {
          if (frag.children[i] !== el) frag.insertBefore(el, frag.children[i] || null);
          return;
        } else if (ctx.root.activeElement && el.contains(ctx.root.activeElement)) {
          if (frag.children[i] !== el) frag.insertBefore(el, frag.children[i] || null);
          return; // you're editing this row; update it when you leave
        }
        el.className = 'ivr' + (S.selected.has(r.sku) ? ' sel' : '') + (inflight.has(r.sku) ? ' pend' : '') + (isOld(r.sku) ? ' old' : '');
        el.innerHTML = rowHTML(r);
        el.dataset.sig = sig;
        if (frag.children[i] !== el) frag.insertBefore(el, frag.children[i] || null);
      });
      while (frag.children.length > want.length) {
        const last = frag.lastElementChild;
        S.els.delete(Number(last.dataset.sku));
        last.remove();
      }
    }

    function renderToolbar() {
      mount.querySelectorAll('.iv-scope button').forEach((b) => b.classList.toggle('on', b.dataset.scope === S.scope));
      const condsEl = q$('.iv-conds');
      if (!condsEl.children.length) {
        condsEl.innerHTML = L.CONDS.map(([c, full]) => `<button type="button" class="ivc" data-c="${c}" title="${full}">${c}</button>`).join(' ');
      }
      condsEl.querySelectorAll('.ivc').forEach((b) => b.classList.toggle('on', S.conds.has(b.dataset.c)));
      const fillSelect = (sel, vals, current, label) => {
        const want = ['', ...vals].join('|');
        if (sel.dataset.opts !== want) {
          sel.innerHTML = `<option value="">${label}</option>` + vals.map((v) => `<option value="${esc(v)}">${esc(v)}</option>`).join('');
          sel.dataset.opts = want;
        }
        sel.value = current;
      };
      const finishes = [...new Set((S.all || []).map((r) => r.finish).filter(Boolean))].sort();
      const lines = [...new Set((S.all || []).map((r) => r.line).filter(Boolean))].sort();
      fillSelect(q$('.iv-finish'), finishes, S.finish, 'Any finish');
      fillSelect(q$('.iv-line'), lines, S.line, 'All games');
      q$('.iv-line').hidden = lines.length < 2;
      q$('.iv-sort').value = S.sort;
    }

    function renderStats() {
      const st = L.invStats(S.view);
      const all = L.invStats(S.all || []);
      const filtered = S.view.length !== (S.all || []).length;
      const d = st.market > 0 ? (st.value - st.market) / st.market : null;
      q$('.ivstats').innerHTML = S.items.size
        ? `<span class="stat"><b>${filtered ? `${S.view.length} of ${all.listings}` : all.listings}</b> listings</span>` +
          `<span class="stat"><b>${st.cards}</b> cards</span>` +
          `<span class="stat"><b>${money(st.value)}</b> listed</span>` +
          `<span class="stat"><b>${money(st.market)}</b> market${d == null ? '' : ` · you're ${d >= 0 ? '+' : ''}${Math.round(d * 100)}%`}</span>` +
          (S.oldSet.size ? `<button type="button" class="stat old" data-scope="old" title="Show only listings with outdated prices"><b>${S.oldSet.size}</b> outdated (${Number(state.s.outdatedDays) || 30}+ days)</button>` : '')
        : '';
      // ask when they last repriced, but only while we're guessing and they haven't said
      const unknown = (S.all || []).some((r) => { const a = S.ages.get(r.sku); return a && !a.k; });
      q$('.ivbase').hidden = !(unknown && !state.s.priceBaseline && !state.s.baseDismissed);
    }

    function renderBulk() {
      const n = S.selected.size;
      const b = q$('.ivbulk');
      b.hidden = !n;
      q$('.iv-n').textContent = `${n} selected`;
      const all = q$('.iv-all');
      const shownKeys = S.view.map((r) => r.sku);
      all.checked = shownKeys.length > 0 && shownKeys.every((k) => S.selected.has(k));
    }

    function ago(t) {
      if (!t) return 'never';
      const m = Math.round((Date.now() - t) / 60000);
      return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
    }
    function renderFoot() {
      const el = q$('.ivfoot');
      if (S.syncing && S.prog) {
        const pct = S.prog.total ? Math.round((S.prog.done / S.prog.total) * 100) : 5;
        el.innerHTML = `<span>${esc(S.prog.phase)}${S.prog.total ? ` ${S.prog.done}/${S.prog.total}` : ''}</span><div class="bar"><i style="width:${pct}%"></i></div>`;
      } else {
        el.innerHTML = `<span>Synced ${ago(S.syncedAt)}</span>${S.err ? `<span class="e">${esc(S.err)}</span>` : ''}<span style="margin-left:auto">Edit any qty or price and press <kbd>Enter</kbd>. Changes go through the save queue.</span>`;
      }
      q$('.iv-sync').textContent = S.syncing ? 'Syncing…' : 'Sync';
      q$('.iv-sync').disabled = S.syncing;
    }

    function render() {
      computeView();
      renderToolbar();
      renderStats();
      patchRows();
      renderBulk();
      renderFoot();
      emit(); // the Add tab's search highlights follow the same data
    }

    /* ---------------------------------------------------------------- edits */
    const inflight = new Set();
    function rowOf(el) { return el.closest('.ivr'); }
    function flashBad(el) { el.classList.remove('bad'); void el.offsetWidth; el.classList.add('bad'); setTimeout(() => el.classList.remove('bad'), 900); }

    function commit(rowEl, force) {
      const r = S.bySku.get(Number(rowEl.dataset.sku));
      if (!r) return;
      const qEl = rowEl.querySelector('.iv-qty'), pEl = rowEl.querySelector('.iv-price');
      const qty = /^\d+$/.test(qEl.value.trim()) ? parseInt(qEl.value, 10) : NaN;
      const price = parseFloat(String(pEl.value).replace(/[$,]/g, ''));
      if (!(qty >= 0 && qty < 100000)) { flashBad(qEl); toast('Quantity must be a whole number, 0 or more'); return; }
      if (!(price > 0)) { flashBad(pEl); toast('Enter a price above $0.00'); return; }
      const same = qty === r.qty && Math.abs(price - (r.price || 0)) < 0.005;
      if (same) { qEl.value = r.qty; pEl.value = r.price > 0 ? Number(r.price).toFixed(2) : ''; return; }
      const ref = L.refPrice(r);
      if (!force && ref >= 1 && (price > ref * 3 || price < ref / 3) && rowEl.dataset.warn !== String(price)) {
        rowEl.dataset.warn = String(price);
        flashBad(pEl);
        toast(`$${price.toFixed(2)} is ${(price / ref).toFixed(1)}× the market price. Commit again to confirm.`);
        return;
      }
      rowEl.dataset.warn = '';
      // Enter fires both keydown and change; don't queue the same edit twice while it's still in flight.
      const key = qty + '|' + price.toFixed(2);
      if (rowEl.dataset.sent === key && inflight.has(r.sku)) return;
      rowEl.dataset.sent = key;
      ctx.enqueue({ kind: 'set', productId: r.pid, name: r.n, set: r.s, num: r.num, sku: r.sku, cond: r.cond, finish: r.finish, condName: r.name, qty, price: +price.toFixed(2), prev: r.price, market: r.market, low: r.low });
      inflight.add(r.sku);
      rowEl.classList.add('pend');
    }

    function onQueue() {
      const now = new Set();
      const revert = new Set();
      let dry = 0;
      for (const x of state.queue) {
        if (x.kind !== 'set') continue;
        if (x.status === 'pending' || x.status === 'saving') now.add(x.sku);
        else if (!S.handled.has(x.id)) {
          S.handled.add(x.id);
          if (x.status === 'error' || x.status === 'dry') revert.add(x.sku);
          if (x.status === 'dry') dry++;
        }
      }
      inflight.clear(); now.forEach((k) => inflight.add(k));
      mount.querySelectorAll('.ivr').forEach((el) => el.classList.toggle('pend', inflight.has(Number(el.dataset.sku))));
      if (revert.size) {
        for (const sku of revert) {
          const el = S.els.get(sku), r = S.bySku.get(sku);
          if (el && r) { el.innerHTML = rowHTML(r); el.dataset.sig = rowSig(r); el.classList.remove('pend'); }
        }
      }
      if (dry) toast(`Dry run: ${dry} edit${dry > 1 ? 's' : ''} not sent. Go LIVE to apply.`);
      // the tonight tags depend on the queue too
      schedule();
    }
    ctx.queueListeners.push(onQueue);

    function arm(key, btn, label, run) {
      if (S.armed && S.armed.key === key && Date.now() < S.armed.until) { clearTimeout(S.armed.t); const a = S.armed; S.armed = null; a.reset(); run(); return; }
      if (S.armed) { clearTimeout(S.armed.t); S.armed.reset(); }
      const orig = btn.textContent;
      btn.classList.add('arm'); btn.textContent = label;
      const reset = () => { btn.classList.remove('arm'); btn.textContent = orig; };
      S.armed = { key, until: Date.now() + 4000, reset, t: setTimeout(() => { if (S.armed && S.armed.key === key) S.armed = null; reset(); }, 4000) };
    }

    function bulkReprice() {
      const pct = Math.max(1, Math.min(500, parseFloat(q$('.iv-pct').value) || 100));
      const base = q$('.iv-base').value;
      const changes = [];
      for (const sku of S.selected) {
        const r = S.bySku.get(sku); if (!r) continue;
        const p = L.repriceTo(r, base, pct, state.s.minPrice, state.s.shaveCent);
        if (p != null && Math.abs(p - (r.price || 0)) >= 0.01) changes.push([r, p]);
      }
      if (!changes.length) { toast('Nothing to change: prices already match, or there is no market data.'); return; }
      arm('apply', q$('.iv-apply'), `Confirm ${changes.length} price change${changes.length > 1 ? 's' : ''}`, () => {
        for (const [r, p] of changes) {
          ctx.enqueue({ kind: 'set', productId: r.pid, name: r.n, set: r.s, num: r.num, sku: r.sku, cond: r.cond, finish: r.finish, condName: r.name, qty: r.qty, price: p, prev: r.price, market: r.market, low: r.low });
          inflight.add(r.sku);
        }
        toast(`Queued ${changes.length} price change${changes.length > 1 ? 's' : ''}`);
        S.selected.clear(); schedule();
      });
    }
    function bulkZero() {
      const rows = [...S.selected].map((k) => S.bySku.get(k)).filter((r) => r && r.price > 0);
      if (!rows.length) return;
      arm('zero', q$('.iv-zero'), `Confirm: set ${rows.length} to qty 0`, () => {
        for (const r of rows) {
          ctx.enqueue({ kind: 'set', productId: r.pid, name: r.n, set: r.s, num: r.num, sku: r.sku, cond: r.cond, finish: r.finish, condName: r.name, qty: 0, price: r.price, prev: r.price, market: r.market, low: r.low });
          inflight.add(r.sku);
        }
        toast(`Queued ${rows.length} removal${rows.length > 1 ? 's' : ''}`);
        S.selected.clear(); schedule();
      });
    }

    /* ---------------------------------------------------------------- events */
    q$('.iv-q').addEventListener('input', (e) => { S.q = e.target.value; S.shown = CHUNK; rowsEl.scrollTop = 0; render(); });
    q$('.iv-scope').addEventListener('click', (e) => { const b = e.target.closest('[data-scope]'); if (b) { S.scope = b.dataset.scope; S.shown = CHUNK; render(); } });
    q$('.iv-conds').addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (!b) return; S.conds.has(b.dataset.c) ? S.conds.delete(b.dataset.c) : S.conds.add(b.dataset.c); S.shown = CHUNK; render(); });
    q$('.iv-sort').addEventListener('change', (e) => { S.sort = e.target.value; render(); });
    q$('.iv-finish').addEventListener('change', (e) => { S.finish = e.target.value; render(); });
    q$('.iv-line').addEventListener('change', (e) => { S.line = e.target.value; render(); });
    q$('.iv-empty').addEventListener('change', (e) => { S.showEmpty = e.target.checked; render(); });
    q$('.iv-sync').addEventListener('click', () => sync());
    q$('.iv-apply').addEventListener('click', bulkReprice);
    q$('.iv-zero').addEventListener('click', bulkZero);
    q$('.iv-cur').addEventListener('click', () => markCurrent([...S.selected]));
    q$('.ivstats').addEventListener('click', (e) => { const b = e.target.closest('[data-scope]'); if (b) { S.scope = b.dataset.scope; S.shown = CHUNK; render(); } });
    q$('.iv-base-go').addEventListener('click', () => {
      const v = q$('.iv-base-date').value;
      const t = v ? new Date(v + 'T12:00:00').getTime() : 0;
      if (!(t > 0 && t <= Date.now())) { toast('Pick a date in the past'); return; }
      state.s.priceBaseline = t; ctx.saveSettings(); settingsChanged();
      toast('Prices counted from ' + new Date(t).toLocaleDateString());
    });
    q$('.iv-base-x').addEventListener('click', () => { state.s.baseDismissed = true; ctx.saveSettings(); render(); });
    rowsEl.addEventListener('click', (e) => {
      const b = e.target.closest('[data-cur]');
      if (b) markCurrent([Number(b.dataset.cur)]);
    });
    q$('.iv-desel').addEventListener('click', () => { S.selected.clear(); render(); });
    q$('.iv-all').addEventListener('change', (e) => {
      if (e.target.checked) S.view.forEach((r) => S.selected.add(r.sku)); else S.view.forEach((r) => S.selected.delete(r.sku));
      render();
    });
    rowsEl.addEventListener('change', (e) => {
      const rowEl = rowOf(e.target); if (!rowEl) return;
      if (e.target.classList.contains('iv-ck')) {
        const sku = Number(rowEl.dataset.sku);
        e.target.checked ? S.selected.add(sku) : S.selected.delete(sku);
        rowEl.classList.toggle('sel', e.target.checked);
        rowEl.dataset.sig = ''; // force a refresh next patch
        renderBulk();
      } else if (e.target.classList.contains('cell')) {
        commit(rowEl);
      }
    });
    rowsEl.addEventListener('keydown', (e) => {
      const t = e.target;
      if (!t.classList || !t.classList.contains('cell')) return;
      const rowEl = rowOf(t);
      const cls = t.classList.contains('iv-qty') ? '.iv-qty' : '.iv-price';
      const go = (dir) => {
        let n = dir > 0 ? rowEl.nextElementSibling : rowEl.previousElementSibling;
        if (n && n.querySelector(cls)) { const f = n.querySelector(cls); f.focus(); f.select(); }
      };
      if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); commit(rowEl, false); go(1); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); go(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); go(-1); }
      else if (e.key === 'Escape') {
        e.preventDefault(); e.stopPropagation();
        const r = S.bySku.get(Number(rowEl.dataset.sku));
        if (r) { rowEl.querySelector('.iv-qty').value = r.qty; rowEl.querySelector('.iv-price').value = r.price > 0 ? Number(r.price).toFixed(2) : ''; }
        t.blur();
      }
    });
    // Wheel on a cell you've clicked into: up = more, down = less (qty 1, price 1¢, Shift 10¢). It saves a moment after you stop.
    // Only the focused cell reacts, so scrolling the table with the mouse over a price can never edit it by accident.
    let wAcc = 0, wReset, wSave;
    rowsEl.addEventListener('wheel', (e) => {
      const t = e.target;
      if (!t.classList || !t.classList.contains('cell') || ctx.root.activeElement !== t) return;
      e.preventDefault();
      const dy = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaMode === 2 ? e.deltaY * 100 : e.deltaY;
      wAcc += dy;
      clearTimeout(wReset); wReset = setTimeout(() => { wAcc = 0; }, 250);
      const steps = Math.trunc(Math.abs(wAcc) / 100);
      if (!steps) return;
      const dir = wAcc < 0 ? 1 : -1;
      wAcc = 0;
      if (t.classList.contains('iv-qty')) {
        t.value = String(Math.max(0, Math.min(99999, (parseInt(t.value, 10) || 0) + dir * steps)));
      } else {
        const step = e.shiftKey ? 0.1 : 0.01;
        const cur = parseFloat(String(t.value).replace(/[$,]/g, '')) || 0.01;
        t.value = Math.max(0.01, Math.round((cur + dir * steps * step) * 100) / 100).toFixed(2);
      }
      const rowEl = rowOf(t);
      clearTimeout(wSave);
      wSave = setTimeout(() => commit(rowEl, false), 700); // same checks as pressing Enter (odd prices still ask twice)
    }, { passive: false });
    rowsEl.addEventListener('focusin', (e) => { if (e.target.select && e.target.classList.contains('cell')) e.target.select(); });
    rowsEl.addEventListener('scroll', () => {
      if (S.shown < S.view.length && rowsEl.scrollTop + rowsEl.clientHeight > rowsEl.scrollHeight - 300) { S.shown += CHUNK; patchRows(); }
    }, { passive: true });
    /** Read your listings in the background if we haven't lately, so price ages are known everywhere (also in search). */
    function maybeSync() {
      const fresh = S.syncedAt && Date.now() - S.syncedAt < 6 * 3600 * 1000;
      if (!S.syncing && !S.autoTried && !fresh) { S.autoTried = true; sync(); }
    }
    function onShow() {
      render();
      maybeSync();
      const f = q$('.iv-q'); if (f) f.focus();
    }

    return {
      load, onShow, maybeSync, sync, render, S,
      subscribe: (f) => S.subs.push(f),
      productOld, isOld, ageDays, touch, markCurrent, settingsChanged,
      // every in-stock listing as last read (the Reprice tab exports and compares against these)
      rows: () => L.invRows([...S.items.values()], 1),
      syncedAt: () => S.syncedAt, isSyncing: () => S.syncing,
      // what you list of a card right now, per finish and condition (from the last read of that card)
      stockOf: (pid) => { const it = S.items.get(pid); return it ? it.rows.filter((r) => r.qty > 0).map((r) => ({ cond: r.cond, finish: r.finish, qty: r.qty, name: r.name })) : []; },
      hasStock: (pid) => { const it = S.items.get(pid); return !!it && it.rows.some((r) => r.qty > 0); },
    };
  }

  root.TQA_INV = { create, CSS };
})(globalThis);
