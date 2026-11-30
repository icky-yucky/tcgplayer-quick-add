/* TCGplayer Quick Add - Reprice tab.
 * Loaded before content.js, which calls TQA_REP.create(ctx) once the overlay exists.
 * The loop: export your in-stock listings as a CSV, give it to your AI assistant with the prompt, bring its CSV back,
 * review every change (with value metrics), then apply. Applying goes through the same verified save queue as every
 * other edit: price only, one listing at a time with a pause between, and it can be undone. */
(function (root) {
  'use strict';

  const CSS = `
.shell[data-tab="rep"] main,.shell.v-grid[data-tab="rep"] main{grid-template-columns:minmax(0,1fr) 320px}
.repview{display:none;grid-column:1/3;min-width:0;flex-direction:column;overflow:hidden}
.shell[data-tab="rep"] .searchcol,.shell[data-tab="rep"] .entry,.shell[data-tab="rep"] #game,.shell[data-tab="rep"] .setwrap{display:none}
.shell[data-tab="rep"] .repview{display:flex;grid-column:1}
.rp-scroll{flex:1;overflow:auto;padding:16px;display:flex;flex-direction:column;gap:14px}
.rp-mode{border-radius:12px;padding:9px 13px;font-size:12.5px;border:1px solid var(--line);background:var(--panel2);color:var(--mute)}
.rp-mode b{color:var(--text)}
.rp-mode.live{border-color:rgba(255,180,84,.5);background:rgba(255,180,84,.08);color:#ffe2b8}
.rp-mode.dry{border-color:rgba(82,199,240,.4);background:rgba(82,199,240,.07)}
.rp-card{border:1px solid var(--line);background:var(--panel);border-radius:14px;padding:14px 16px;display:flex;flex-direction:column;gap:12px}
.rp-card.off{opacity:.55}
.rp-h{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}
.rp-h b{font-size:14px}
.rp-h small{color:var(--dim);font-size:12px}
.rp-n{display:inline-grid;place-items:center;width:22px;height:22px;border-radius:50%;background:rgba(139,124,255,.25);color:#fff;font-weight:800;font-size:12px;flex:none}
.rp-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px}
.rp-grid label{display:flex;flex-direction:column;gap:4px;font-size:11.5px;color:var(--mute);letter-spacing:.2px}
.rp-grid label[hidden],.rp-card[hidden]{display:none}
.rp-grid select,.rp-grid input,.rp-card textarea{background:var(--panel2);border:1px solid var(--line);color:var(--text);border-radius:8px;padding:7px 9px;font:inherit;font-size:13px;outline:none;min-width:0}
.rp-grid input:focus,.rp-grid select:focus,.rp-card textarea:focus{border-color:rgba(139,124,255,.7)}
.rp-card textarea{width:100%;resize:vertical;font:12px/1.45 ui-monospace,Consolas,monospace}
.rp-row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.rp-hint{color:var(--dim);font-size:12px;flex:1;min-width:200px}
.rp-card details summary{cursor:pointer;color:var(--mute);font-size:12.5px}
.rp-card details[open] summary{margin-bottom:8px}
.rp-warn{color:var(--warn);font-size:12.5px}
.rp-err{color:var(--err);font-size:12.5px}
.rp-ok{color:var(--ok);font-size:12.5px}
.rp-card .mini.go,.rp-apply{background:linear-gradient(135deg,var(--acc),var(--acc2));color:#0b0c12;border:0;font-weight:800}
.rp-card .mini:disabled,.rp-apply:disabled{opacity:.4;cursor:default}
.rp-apply{padding:9px 18px;border-radius:10px;font-size:13.5px;cursor:pointer}
.rp-apply.arm{background:#ff4d5e;color:#fff}
.rp-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px}
.rp-tile{border:1px solid var(--line);background:var(--panel2);border-radius:12px;padding:10px 12px;display:flex;flex-direction:column;gap:3px;min-width:0}
.rp-tile small{font-size:10.5px;letter-spacing:.8px;text-transform:uppercase;color:var(--dim)}
.rp-tile b{font-size:17px;font-variant-numeric:tabular-nums;white-space:nowrap}
.rp-tile span{font-size:12px;color:var(--mute);font-variant-numeric:tabular-nums}
.rp-tile .up{color:var(--ok)} .rp-tile .dn{color:var(--acc2)} .rp-tile .wn{color:var(--warn)}
.rp-bar{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.rp-bar select{background:var(--panel2);border:1px solid var(--line);color:var(--text);border-radius:8px;padding:6px 9px;font-size:13px}
.rp-bar .sp{flex:1}
.rp-th,.rp-r{display:grid;grid-template-columns:26px minmax(160px,2.2fr) 78px 44px 74px 74px 86px 62px minmax(120px,1.6fr);gap:10px;align-items:center;padding:0 10px}
.rp-th{height:30px;font-size:10.5px;letter-spacing:.8px;text-transform:uppercase;color:var(--dim);border-bottom:1px solid var(--line);position:sticky;top:0;background:var(--panel);z-index:2}
.rp-th .r,.rp-r .r{text-align:right}
.rp-r{min-height:54px;padding-top:6px;padding-bottom:6px;border-bottom:1px solid rgba(255,255,255,.04)}
.rp-r:hover{background:rgba(255,255,255,.025)}
.rp-r.off{opacity:.45}
.rp-r input[type=checkbox]{width:16px;height:16px;accent-color:#8b7cff;cursor:pointer}
.rp-r .t{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rp-r .m{color:var(--mute);font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rp-r .c0{min-width:0;display:flex;gap:9px;align-items:center}
.rp-r .c0 img{width:30px;height:42px;border-radius:4px;object-fit:cover;background:#1a1e29;flex:none}
.rp-r .c0 div{min-width:0}
.rp-r .nm{font-variant-numeric:tabular-nums;text-align:right;color:var(--mute)}
.rp-r .nw{font-variant-numeric:tabular-nums;text-align:right;font-weight:800}
.rp-r .dl2{text-align:right;font-variant-numeric:tabular-nums;font-size:12px;line-height:1.25}
.rp-r .up{color:var(--ok)} .rp-r .dn{color:var(--acc2)}
.rp-r .why{font-size:12px;color:var(--mute);min-width:0}
.rp-fl{display:inline-block;font:800 9.5px/1 ui-sans-serif,system-ui,sans-serif;letter-spacing:.3px;text-transform:uppercase;padding:3px 6px;border-radius:5px;margin:0 4px 3px 0;background:rgba(255,180,84,.16);color:var(--warn)}
.rp-fl.bad{background:rgba(255,107,122,.18);color:var(--err)}
.rp-skips{font-size:12px;color:var(--mute)}
.rp-skips ul{margin:6px 0 0;padding-left:18px;max-height:120px;overflow:auto}
.rp-foot{display:flex;gap:12px;align-items:center;flex-wrap:wrap;justify-content:space-between;border-top:1px solid var(--line);padding-top:12px}
.rp-foot .net{font-size:13px;color:var(--mute);font-variant-numeric:tabular-nums}
.rp-foot .net b{color:var(--text)}
.rp-prog{height:6px;border-radius:6px;background:rgba(255,255,255,.08);overflow:hidden}
.rp-prog i{display:block;height:100%;background:linear-gradient(90deg,var(--acc),var(--acc2));transition:width .2s}
.rp-empty{color:var(--dim);text-align:center;padding:22px 10px;font-size:13px}
.rp-link{background:none;border:0;padding:0;font:inherit;color:var(--acc2);cursor:pointer;text-decoration:underline dotted}
.rp-chips{display:flex;gap:6px;flex-wrap:wrap}
.rp-tbl{border-collapse:collapse;width:100%;font-size:12.5px;font-variant-numeric:tabular-nums}
.rp-tbl th{font-size:10.5px;letter-spacing:.8px;text-transform:uppercase;color:var(--dim);text-align:right;padding:4px 10px;border-bottom:1px solid var(--line);font-weight:600}
.rp-tbl td{text-align:right;padding:5px 10px;border-bottom:1px solid rgba(255,255,255,.04);color:var(--mute)}
.rp-tbl th:first-child,.rp-tbl td:first-child{text-align:left}
.rp-tbl td.net{color:var(--text);font-weight:800}
.rp-tbl tr.flip td{border-top:1px solid rgba(255,180,84,.5)}
`;

  function create(ctx) {
    const { L, state, store, esc, img, toast, mount, inv } = ctx;
    const PER_FILE = 700; // rows per exported file, so each one fits comfortably in one chat message
    const S = {
      opts: { goal: 'balanced', scope: 'fresh', floor: 0.05, maxMove: 25, noise: 3, part: 1, level: 3, discount: 5, premium: 0.25, shipRate: 0.99, postage: 0.84, postageTracked: 4.29 },
      prompt: '', promptEdited: false,
      text: '', name: '', parsed: null, diff: null, ov: new Map(), // ov: sku -> true/false (rows you switched on or off)
      filter: 'all', sort: 'impact', shown: 100, armed: null,
      batch: null, // the last applied batch: {at, dry, items:[{qid, sku, pid, ... prev, neu}], undone}
    };

    mount.innerHTML = `
      <div class="rp-scroll">
        <div class="rp-mode" id="rp-mode"></div>

        <section class="rp-card" id="rp-s1">
          <div class="rp-h"><span class="rp-n">1</span><b>Export for your AI assistant</b><small>your in-stock listings with market, lowest and last-sold prices</small></div>
          <div class="rp-grid">
            <label>Listings<select id="rp-scope"><option value="fresh">Re-checked only</option><option value="all">Everything in stock</option><option value="old">Outdated prices only</option></select></label>
            <label>Goal<select id="rp-goal"><option value="balanced">Balanced</option><option value="faster">Sell faster</option><option value="margin">Protect margin</option><option value="tiers">Wide net: market-based (cart optimizer)</option></select></label>
            <label>Never below $<input id="rp-floor" inputmode="decimal"></label>
            <label id="rp-lb-disc" hidden>Under market by %<input id="rp-disc" inputmode="decimal"></label>
            <label id="rp-lb-prem" hidden>At most above lowest $<input id="rp-prem" inputmode="decimal"></label>
            <label>Biggest single move %<input id="rp-max" inputmode="numeric"></label>
            <label>Leave alone within %<input id="rp-noise" inputmode="numeric"></label>
            <label>Seller level<select id="rp-level"><option value="0">Not set</option><option value="1">Level 1</option><option value="2">Level 2</option><option value="3">Level 3</option><option value="4">Level 4</option></select></label>
            <label id="rp-partwrap" hidden>File part<select id="rp-part"></select></label>
          </div>
          <div id="rp-cap" class="rp-hint"></div>
          <div class="rp-row">
            <button type="button" class="mini go" id="rp-dl">Download CSV</button>
            <button type="button" class="mini" id="rp-copy">Copy prompt</button>
            <span class="rp-hint" id="rp-hint1"></span>
          </div>
          <div id="rp-goalnote" class="rp-hint"></div>
          <div id="rp-sync" class="rp-hint"></div>
          <details><summary>See or edit the prompt</summary>
            <textarea id="rp-prompt" rows="16" spellcheck="false" aria-label="Prompt for your assistant"></textarea>
            <div class="rp-row" style="margin-top:8px"><button type="button" class="mini" id="rp-preset">Reset to the standard prompt</button></div>
          </details>
        </section>

        <section class="rp-card" id="rp-math">
          <details><summary>Order math: what one order nets after fees</summary>
            <div class="rp-grid" style="margin:10px 0">
              <label>Your shipping on orders of $5+<input id="rp-m-ship" inputmode="decimal"></label>
              <label>Postage, untracked (under $49.99)<input id="rp-m-post" inputmode="decimal"></label>
              <label>Postage, tracked ($49.99+)<input id="rp-m-track" inputmode="decimal"></label>
            </div>
            <div style="overflow:auto"><table class="rp-tbl" id="rp-mt"></table></div>
            <div class="rp-hint" id="rp-mnote" style="margin-top:8px"></div>
          </details>
        </section>

        <section class="rp-card" id="rp-s2">
          <div class="rp-h"><span class="rp-n">2</span><b>Import the assistant’s answer</b><small>choose the CSV file, or paste its whole reply</small></div>
          <div class="rp-row">
            <input type="file" id="rp-file" accept=".csv,.tsv,.txt,text/csv,text/plain" style="max-width:260px">
            <button type="button" class="mini go" id="rp-go">Preview changes</button>
            <button type="button" class="mini" id="rp-clear">Clear</button>
            <span class="rp-hint" id="rp-hint2"></span>
          </div>
          <textarea id="rp-text" rows="4" spellcheck="false" placeholder="…or paste the CSV (or the assistant’s whole reply) here"></textarea>
        </section>

        <section class="rp-card" id="rp-s3" hidden></section>
        <section class="rp-card" id="rp-s4" hidden></section>
      </div>`;
    const $q = (sel) => mount.querySelector(sel);
    const scrollEl = $q('.rp-scroll');
    const money = (n) => '$' + (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const smoney = (n) => (n < 0 ? '−' : '+') + money(Math.abs(n));
    const pct = (n, d = 0) => (n == null ? '–' : (n < 0 ? '−' : '+') + Math.abs(n * 100).toFixed(d) + '%');

    /* ---------------------------------------------------------------- persistence */
    let saveT;
    function save() {
      clearTimeout(saveT);
      saveT = setTimeout(() => {
        store.set('rep', { opts: S.opts, prompt: S.promptEdited ? S.prompt : '', text: S.text, name: S.name, ov: [...S.ov], batch: S.batch });
      }, 400);
    }
    async function load() {
      const d = await store.get('rep', null);
      if (d) {
        Object.assign(S.opts, d.opts || {});
        if (d.prompt) { S.prompt = d.prompt; S.promptEdited = true; }
        S.text = d.text || ''; S.name = d.name || '';
        S.ov = new Map(Array.isArray(d.ov) ? d.ov : []);
        S.batch = d.batch || null;
        if (S.text) { $q('#rp-text').value = S.text; }
      }
      syncControls();
      if (S.text) parse(true);
      renderAll();
    }

    /* ---------------------------------------------------------------- step 1: export */
    const rowsAll = () => inv.rows();
    const ageOf = (sku) => {
      const a = inv.S.ages.get(sku);
      if (!a || (!a.k && !(state.s.priceBaseline > 0))) return ''; // never seen to change and no baseline: unknown
      return inv.ageDays(sku);
    };
    // "Re-checked only" leaves out listings still flagged outdated: those are cards whose old data you haven't re-entered yet, so their price, quantity and age say nothing reliable.
    const scoped = () => rowsAll().filter((r) => S.opts.scope === 'old' ? inv.isOld(r.sku) : S.opts.scope === 'all' ? true : !inv.isOld(r.sku));
    const parts = () => Math.max(1, Math.ceil(scoped().length / PER_FILE));
    function partRows() {
      const all = scoped().sort(L.SORTS.set);
      const n = parts();
      if (S.opts.part > n) S.opts.part = 1;
      return n > 1 ? all.slice((S.opts.part - 1) * PER_FILE, S.opts.part * PER_FILE) : all;
    }
    function buildPrompt() {
      return L.repPrompt({ goal: S.opts.goal, floor: S.opts.floor, maxMove: S.opts.maxMove, noise: S.opts.noise, outdated: Number(state.s.outdatedDays) || 30, discount: S.opts.discount, premium: S.opts.premium });
    }
    function syncControls() {
      $q('#rp-scope').value = S.opts.scope; $q('#rp-goal').value = S.opts.goal;
      $q('#rp-floor').value = Number(S.opts.floor).toFixed(2); $q('#rp-max').value = S.opts.maxMove; $q('#rp-noise').value = S.opts.noise;
      $q('#rp-level').value = String(S.opts.level || 0);
      $q('#rp-disc').value = S.opts.discount; $q('#rp-prem').value = Number(S.opts.premium).toFixed(2);
      $q('#rp-m-ship').value = Number(S.opts.shipRate).toFixed(2); $q('#rp-m-post').value = Number(S.opts.postage).toFixed(2); $q('#rp-m-track').value = Number(S.opts.postageTracked).toFixed(2);
      if (!S.promptEdited) S.prompt = buildPrompt();
      $q('#rp-prompt').value = S.prompt;
    }
    /* ---------------------------------------------------------------- level limits and order math */
    function renderCap() {
      const el = $q('#rp-cap'), lv = Number(S.opts.level) || 0;
      if (!lv) { el.textContent = 'Set your seller level to see how much room you have: every copy counts toward the item limit.'; return; }
      const lim = L.LEVELS[lv], rows = rowsAll();
      const items = rows.reduce((n, r) => n + r.qty, 0), val = rows.reduce((n, r) => n + r.qty * (Number(r.price) || 0), 0);
      if (lv === 4) { el.innerHTML = `Level 4: no item limit. You list ${items.toLocaleString()} cards worth ${money(val)}.`; return; }
      const hot = items >= lim.items * 0.9 || val >= lim.value * 0.9;
      let t = `Listed: <b class="${hot ? 'rp-warn' : ''}">${items.toLocaleString()} of ${lim.items.toLocaleString()} items</b> (each copy counts) · ${money(val)} of ${money(lim.value)}. Next level: ${lim.next}.`;
      if (lv <= 2 && S.opts.goal === 'tiers') t += ` A bulk card nets only a few cents after fees but uses a whole slot, so the wide net really opens at Level 3 (${L.LEVELS[3].items.toLocaleString()} items). Until then, spend slots on cards worth about $0.50 or more.`;
      el.innerHTML = t;
    }
    function renderMath() {
      const o = { shipRate: S.opts.shipRate, postage: S.opts.postage, postageTracked: S.opts.postageTracked };
      const rows = [0.05, 1, 2.5, 4.99, 5, 10, 20, 49.99, 100];
      const label = { 0.05: '$0.05 (one bulk card)', 4.99: '$4.99', 5: '$5.00 (shipping drops)', 49.99: '$49.99 (tracking)' };
      const body = rows.map((s) => {
        const r = L.orderNet(s, o);
        return `<tr class="${s === 5 ? 'flip' : ''}"><td>${label[s] || money(s)}</td><td>${money(r.ship)}</td><td>${money(r.commission + r.txn)}</td><td>${money(r.postage)}</td><td class="net">${money(r.net)}</td></tr>`;
      }).join('');
      $q('#rp-mt').innerHTML = `<tr><th>Cards total</th><th>Buyer pays shipping</th><th>TCGplayer fees</th><th>Your postage</th><th>You net</th></tr>${body}`;
      const under = L.orderNet(4.99, o).net, over = L.orderNet(5, o).net;
      $q('#rp-mnote').textContent = `Fees: 10.75% of the card total, plus 2.5% of cards + shipping, plus $0.30 per order. Under $5 the buyer always pays at least $1.49 shipping; from $5 it is your own rate, so the order that just reaches $5 nets about ${money(under - over)} less than one just under it. Each extra card adds about 87% of its price. TCGplayer's postage examples are for one card; heavier orders cost more, so put in your real figure. Sales tax is ignored.`;
    }
    const GOAL_NOTES = {
      balanced: '',
      faster: '',
      margin: '',
      tiers: 'Built for the cart optimizer and based on where sales happen: the market price (or the average of market and last sold when a card is cooling off), a little under it, but never far above the lowest listing. The first pass can move prices a lot, so raise “Biggest single move” or apply in stages.',
    };
    function render1() {
      $q('#rp-goalnote').textContent = GOAL_NOTES[S.opts.goal] || '';
      $q('#rp-lb-disc').hidden = $q('#rp-lb-prem').hidden = S.opts.goal !== 'tiers';
      renderCap(); renderMath();
      const rows = rowsAll(), sc = scoped(), n = parts();
      const oldN = rows.filter((r) => inv.isOld(r.sku)).length;
      const opt = (v) => [...$q('#rp-scope').options].find((o) => o.value === v);
      opt('fresh').textContent = `Re-checked only (${rows.length - oldN})`;
      opt('all').textContent = `Everything in stock (${rows.length})`;
      opt('old').textContent = `Outdated prices only (${oldN})`;
      const pw = $q('#rp-partwrap'), ps = $q('#rp-part');
      pw.hidden = n < 2;
      if (n > 1) ps.innerHTML = Array.from({ length: n }, (_, i) => `<option value="${i + 1}">Part ${i + 1} of ${n} (rows ${i * PER_FILE + 1}–${Math.min(sc.length, (i + 1) * PER_FILE)})</option>`).join('');
      ps.value = String(S.opts.part);
      const pr = partRows();
      const kb = Math.max(1, Math.round(L.repExport(pr, ageOf).length / 1024));
      $q('#rp-hint1').textContent = pr.length ? `${pr.length} listing${pr.length === 1 ? '' : 's'}, about ${kb} KB. In your assistant: paste the prompt, attach the file, then bring its CSV to step 2.` : 'Nothing to export yet.';
      $q('#rp-dl').disabled = !pr.length;
      const at = inv.syncedAt(), sy = inv.isSyncing();
      const sync = $q('#rp-sync');
      if (sy) sync.innerHTML = 'Reading your listings from TCGplayer…';
      else if (!rows.length) sync.innerHTML = `<span class="rp-warn">No listings read yet.</span> <button type="button" class="rp-link" data-act="sync">Read my inventory</button>`;
      else {
        const hrs = (Date.now() - at) / 3600000;
        sync.innerHTML = `Inventory read ${at ? ago(at) : 'earlier'}. ${hrs > 4 ? '<span class="rp-warn">That is a while ago: market prices move.</span> ' : ''}<button type="button" class="rp-link" data-act="sync">Read again</button>`;
      }
    }
    const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' days ago'; };

    function download(name, text) {
      const url = URL.createObjectURL(new Blob(['\uFEFF' + text], { type: 'text/csv;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url; a.download = name; a.style.display = 'none';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    }
    function doDownload() {
      const pr = partRows(); if (!pr.length) { toast('Nothing to export yet. Read your inventory first.'); return; }
      const d = new Date(), p = (n) => String(n).padStart(2, '0');
      const n = parts();
      const name = `tcgplayer-reprice-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}${n > 1 ? '-part' + S.opts.part : ''}.csv`;
      const csv = L.repExport(pr, ageOf);
      download(name, csv);
      toast(`Saved ${pr.length} listing${pr.length === 1 ? '' : 's'} to ${name}`);
      return csv;
    }
    async function doCopy() {
      const text = $q('#rp-prompt').value;
      try { await navigator.clipboard.writeText(text); toast('Prompt copied. Paste it into your assistant and attach the CSV.'); }
      catch (e) {
        const ta = $q('#rp-prompt'); ta.closest('details').open = true; ta.focus(); ta.select();
        try { document.execCommand('copy'); toast('Prompt copied.'); } catch (e2) { toast('Select the prompt and copy it (Ctrl+C).'); }
      }
    }

    /* ---------------------------------------------------------------- step 2: import and compare */
    function parse(silent) {
      S.text = $q('#rp-text').value;
      if (!S.text.trim()) { S.parsed = null; S.diff = null; renderAll(); save(); return; }
      S.parsed = L.repParse(S.text);
      if (!S.parsed.problems.length && !rowsAll().length) S.parsed.problems.push('Your inventory hasn’t been read yet, so there is nothing to compare with. Use “Read my inventory” in step 1, then preview again.');
      S.diff = S.parsed.problems.length ? null : L.repDiff(S.parsed, rowsAll(), { floor: floorNow(), bigPct: 0.4 });
      for (const c of S.diff ? S.diff.changes : []) if (S.ov.has(c.sku)) c.include = S.ov.get(c.sku);
      S.shown = 100;
      renderAll();
      save();
      if (!silent && S.diff) toast(S.diff.changes.length ? `${S.diff.changes.length} price change${S.diff.changes.length === 1 ? '' : 's'} to review` : 'No price changes in that file');
    }
    const floorNow = () => Math.max(0.01, Number(S.opts.floor) || 0.01, Number(state.s.minPrice) || 0);
    function reDiff() {
      if (!S.parsed || S.parsed.problems.length) return;
      S.diff = L.repDiff(S.parsed, rowsAll(), { floor: floorNow(), bigPct: 0.4 });
      for (const c of S.diff.changes) if (S.ov.has(c.sku)) c.include = S.ov.get(c.sku);
    }
    function clearImport() {
      S.text = ''; S.name = ''; S.parsed = null; S.diff = null; S.ov = new Map();
      $q('#rp-text').value = ''; $q('#rp-file').value = '';
      renderAll(); save();
    }

    /* ---------------------------------------------------------------- step 3: review */
    const FLAGS = {
      stale: ['Changed since export', 'bad', 'The price on TCGplayer is no longer the “Your price” in the file, so this is switched off. Export again, or switch it on yourself.'],
      floor: ['Below your floor', 'bad', 'This is below your “Never below” price, so it is switched off.'],
      big: ['Big move', '', 'More than 40% up or down.'],
      far: ['Far from market', '', 'More than 3× or under a third of the market price.'],
      ladder: ['Condition order', '', 'A worse condition would be priced above a better one.'],
    };
    function visible() {
      const ch = S.diff ? S.diff.changes : [];
      let out = ch.filter((c) => {
        if (S.filter === 'up') return c.neu > c.old;
        if (S.filter === 'down') return c.neu < c.old;
        if (S.filter === 'flag') return c.flags.length > 0;
        if (S.filter === 'off') return !c.include;
        return true;
      });
      const impact = (c) => Math.abs((c.row.qty || 0) * c.d);
      out = out.slice().sort(S.sort === 'pct' ? (a, b) => Math.abs(b.pct ?? 9) - Math.abs(a.pct ?? 9) : S.sort === 'name' ? (a, b) => L.naturalCompare(a.row.n, b.row.n) || a.sku - b.sku : (a, b) => impact(b) - impact(a));
      return out;
    }
    function rowHTML(c) {
      const r = c.row, fb = L.finishBadge(r.finish || 'Normal');
      const up = c.neu > c.old;
      const flags = c.flags.map((f) => `<span class="rp-fl ${FLAGS[f][1]}" title="${esc(c.ladder && f === 'ladder' ? c.ladder : FLAGS[f][2])}">${esc(FLAGS[f][0])}</span>`).join('');
      return `<div class="rp-r ${c.include ? '' : 'off'}" data-sku="${c.sku}">
        <span><input type="checkbox" ${c.include ? 'checked' : ''} aria-label="Apply this change"></span>
        <div class="c0"><img loading="lazy" decoding="async" src="${img(r.pid, 75)}" alt=""><div><div class="t">${esc(r.n)}</div><div class="m">${esc(r.s)}${r.num ? ' · #' + esc(r.num) : ''}</div></div></div>
        <div><b>${esc(r.cond || r.name || '')}</b> <span class="fb ${fb.kind}" title="${esc(fb.title)}">${esc(fb.code)}</span></div>
        <div class="nm">×${r.qty}</div>
        <div class="nm">${money(c.old)}</div>
        <div class="nw">${money(c.neu)}</div>
        <div class="dl2 ${up ? 'up' : 'dn'}">${smoney(c.d)}<br>${c.pct == null ? '' : pct(c.pct, 1)}</div>
        <div class="nm" title="New price as a share of the market price (was ${c.vsOld == null ? '–' : Math.round(c.vsOld * 100) + '%'})">${c.vs == null ? '–' : Math.round(c.vs * 100) + '%'}</div>
        <div class="why">${flags}${esc(c.reason)}</div>
      </div>`;
    }
    function render3() {
      const el = $q('#rp-s3');
      if (S.parsed && S.parsed.problems.length) {
        el.hidden = false;
        el.innerHTML = `<div class="rp-h"><span class="rp-n">3</span><b>Review</b></div><div class="rp-err">${S.parsed.problems.map(esc).join('<br>')}</div>`;
        return;
      }
      if (!S.diff) { el.hidden = true; el.innerHTML = ''; return; }
      el.hidden = false;
      const d = S.diff, ch = d.changes, on = ch.filter((c) => c.include);
      const m = L.repMetrics(on, rowsAll());
      const cnt = (f) => ch.filter(f).length;
      const dryNote = ctx.isDry() ? ' (dry run)' : '';
      const tile = (k, big, sub) => `<div class="rp-tile"><small>${k}</small><b>${big}</b><span>${sub}</span></div>`;
      const flagged = cnt((c) => c.flags.length), off = ch.length - on.length;
      const skipTxt = [
        d.unchanged ? `${d.unchanged} left as they are` : '',
        d.skipped.length ? `${d.skipped.length} skipped` : '',
      ].filter(Boolean).join(' · ');
      el.innerHTML = `
        <div class="rp-h"><span class="rp-n">3</span><b>Review the changes</b><small>${esc(S.name || 'pasted text')} · ${d.parsed} rows read${skipTxt ? ' · ' + skipTxt : ''}</small></div>
        ${ch.length ? `
        <div class="rp-tiles">
          ${tile('Prices changing', `${m.n}<span style="font-weight:400;font-size:12px"> of ${ch.length}</span>`, `${m.units} cards across ${m.n} listing${m.n === 1 ? '' : 's'}`)}
          ${tile('Value of those listings', `${money(m.before)} → ${money(m.after)}`, `<span class="${m.delta >= 0 ? 'up' : 'dn'}">${smoney(m.delta)} (${pct(m.deltaPct, 1)})</span>`)}
          ${tile('Raises and cuts', `<span class="up">↑${m.up}</span> · <span class="dn">↓${m.down}</span>`, `<span class="up">+${money(m.upValue)}</span> · <span class="dn">−${money(m.downValue)}</span>`)}
          ${tile('Priced vs market', m.vsBefore == null ? '–' : `${Math.round(m.vsBefore * 100)}% → ${Math.round(m.vsAfter * 100)}%`, `average change per listing ${pct(m.avgPct, 1)}`)}
          ${tile('Whole inventory', `${money(m.invBefore)} → ${money(m.invAfter)}`, `${pct(m.invDeltaPct, 1)} at current quantities`)}
          ${tile('Needs a look', `<span class="${flagged ? 'wn' : ''}">${flagged}</span>`, `${off} switched off`)}
        </div>
        <div class="rp-bar">
          <div class="rp-chips" id="rp-chips">
            <button type="button" class="ivc ${S.filter === 'all' ? 'on' : ''}" data-f="all">All ${ch.length}</button>
            <button type="button" class="ivc ${S.filter === 'up' ? 'on' : ''}" data-f="up">Raises ${cnt((c) => c.neu > c.old)}</button>
            <button type="button" class="ivc ${S.filter === 'down' ? 'on' : ''}" data-f="down">Cuts ${cnt((c) => c.neu < c.old)}</button>
            <button type="button" class="ivc ${S.filter === 'flag' ? 'on' : ''}" data-f="flag">Needs a look ${flagged}</button>
            <button type="button" class="ivc ${S.filter === 'off' ? 'on' : ''}" data-f="off">Switched off ${off}</button>
          </div>
          <span class="sp"></span>
          <select id="rp-sort" aria-label="Sort"><option value="impact">Sort: biggest $ impact</option><option value="pct">Sort: biggest % change</option><option value="name">Sort: name</option></select>
          <button type="button" class="mini" data-act="all">Switch all on</button>
          <button type="button" class="mini" data-act="none">Switch all off</button>
        </div>
        <div>
          <div class="rp-th"><span></span><span>Card</span><span>Cond</span><span class="r">Qty</span><span class="r">Now</span><span class="r">New</span><span class="r">Change</span><span class="r">vs mkt</span><span>Reason</span></div>
          <div id="rp-rows"></div>
        </div>` : `<div class="rp-empty">No price changes in this file. Every price matches what you list now.</div>`}
        ${d.skipped.length ? `<details class="rp-skips"><summary>${d.skipped.length} row${d.skipped.length === 1 ? '' : 's'} skipped</summary><ul>${d.skipped.slice(0, 60).map((s) => `<li>${esc(s.text)}</li>`).join('')}${d.skipped.length > 60 ? `<li>…and ${d.skipped.length - 60} more</li>` : ''}</ul></details>` : ''}
        ${ch.length ? `<div class="rp-foot">
          <div class="net"><b id="rp-n">${on.length}</b> of ${ch.length} will be applied · <b>${smoney(m.delta)}</b> on listed value${dryNote}</div>
          <button type="button" class="rp-apply" id="rp-apply" ${on.length ? '' : 'disabled'}></button>
        </div>` : ''}`;
      const sel = el.querySelector('#rp-sort'); if (sel) sel.value = S.sort;
      fillRows();
      applyLabel();
    }
    function fillRows() {
      const host = $q('#rp-rows'); if (!host) return;
      const vis = visible();
      host.innerHTML = vis.length ? vis.slice(0, S.shown).map(rowHTML).join('') + (vis.length > S.shown ? `<div class="rp-empty">Scroll for ${vis.length - S.shown} more…</div>` : '') : `<div class="rp-empty">Nothing in this view.</div>`;
    }
    function applyLabel() {
      const b = $q('#rp-apply'); if (!b) return;
      const n = S.diff.changes.filter((c) => c.include).length;
      b.classList.remove('arm');
      b.textContent = ctx.isDry() ? `Try ${n} change${n === 1 ? '' : 's'} (dry run)` : `Apply ${n} change${n === 1 ? '' : 's'}`;
      b.disabled = !n;
    }
    // light update when a checkbox flips: no full re-render, so the scroll position stays
    function refreshTotals() {
      const el = $q('#rp-s3'); if (!el || el.hidden || !S.diff) return;
      render3();
    }

    /* ---------------------------------------------------------------- apply, progress, undo */
    function arm(key, btn, label, run) {
      if (S.armed && S.armed.key === key && Date.now() < S.armed.until) { clearTimeout(S.armed.t); S.armed = null; run(); return; }
      if (S.armed) { clearTimeout(S.armed.t); S.armed.reset(); }
      const orig = btn.textContent;
      btn.classList.add('arm'); btn.textContent = label;
      const reset = () => { btn.classList.remove('arm'); btn.textContent = orig; };
      S.armed = { key, until: Date.now() + 5000, reset, t: setTimeout(() => { if (S.armed && S.armed.key === key) S.armed = null; reset(); }, 5000) };
    }
    const inFlight = new Set(); // skus with a save still going out or being checked
    function busySkus() {
      const s = new Set();
      for (const x of state.queue) if (x.status === 'pending' || x.status === 'saving' || x.status === 'verifying') s.add(x.sku);
      return s;
    }
    function itemFor(r, price, prev, guard) {
      return { id: ctx.uid(), kind: 'set', keepQty: true, slow: true, guardPrev: guard, productId: r.pid, name: r.n, set: r.s, num: r.num, sku: r.sku, cond: r.cond, finish: r.finish, condName: r.name, qty: r.qty, price, prev, market: r.market, low: r.low };
    }
    function doApply() {
      if (!S.diff) return;
      const busy = busySkus();
      const todo = S.diff.changes.filter((c) => c.include && !busy.has(c.sku));
      const held = S.diff.changes.filter((c) => c.include).length - todo.length;
      if (!todo.length) { toast(held ? 'Those listings are still being saved. Wait for the queue to finish.' : 'Nothing is switched on.'); return; }
      const items = todo.map((c) => { const it = itemFor(c.row, c.neu, c.old, c.old); it.why = c.reason; return it; });
      const dry = ctx.isDry();
      for (const it of items) ctx.enqueue(it);
      S.batch = { at: Date.now(), dry, undone: false, items: items.map((it, i) => ({ qid: it.id, sku: it.sku, pid: it.productId, n: it.name, s: it.set, num: it.num, cond: it.cond, finish: it.finish, name: it.condName, qty: it.qty, prev: it.prev, neu: it.price, market: it.market, low: it.low })) };
      toast(dry ? `Dry run: ${items.length} change${items.length === 1 ? '' : 's'} checked, nothing sent. Go LIVE to apply.` : `Applying ${items.length} change${items.length === 1 ? '' : 's'}, about one a second${held ? ` (${held} skipped: still being saved)` : ''}`);
      if (!dry) { S.text = ''; S.name = ''; S.parsed = null; S.diff = null; S.ov = new Map(); $q('#rp-text').value = ''; $q('#rp-file').value = ''; }
      renderAll(); save();
    }
    function batchCounts() {
      const b = S.batch; if (!b) return null;
      const byId = new Map(state.queue.map((x) => [x.id, x]));
      const c = { n: b.items.length, waiting: 0, saving: 0, checking: 0, done: 0, dry: 0, unconfirmed: 0, skipped: 0, error: 0, missing: 0, sent: 0 };
      for (const it of b.items) {
        const x = byId.get(it.qid);
        if (!x) { c.missing++; continue; }
        if (x.status === 'pending') c.waiting++;
        else if (x.status === 'saving') c.saving++;
        else if (x.status === 'verifying') { c.checking++; c.sent++; }
        else if (x.status === 'done') { c.done++; c.sent++; }
        else if (x.status === 'dry') c.dry++;
        else if (x.status === 'unconfirmed') { c.unconfirmed++; c.sent++; }
        else if (x.status === 'error') { if (/^Skipped:/.test(x.msg || '')) c.skipped++; else { c.error++; if (x.sent) c.sent++; } }
      }
      return c;
    }
    function render4() {
      const el = $q('#rp-s4');
      const b = S.batch;
      if (!b) { el.hidden = true; el.innerHTML = ''; return; }
      const c = batchCounts();
      const finished = c.waiting + c.saving === 0;
      const settled = c.done + c.dry + c.unconfirmed + c.skipped + c.error + c.missing;
      const m = L.repMetrics(b.items.map((i) => ({ row: { qty: i.qty, market: i.market, low: i.low }, old: i.prev, neu: i.neu, pct: i.prev > 0 ? (i.neu - i.prev) / i.prev : null })), []);
      el.hidden = false;
      el.innerHTML = `
        <div class="rp-h"><span class="rp-n">✓</span><b>${b.dry ? 'Dry run' : b.undone ? 'Undone' : 'Applied'}</b><small>${new Date(b.at).toLocaleString()} · ${c.n} change${c.n === 1 ? '' : 's'} · ${smoney(m.delta)} on listed value</small></div>
        <div class="rp-prog"><i style="width:${Math.round(100 * (c.n - c.waiting - c.saving) / Math.max(1, c.n))}%"></i></div>
        <div class="rp-row" style="gap:14px;font-size:12.5px;color:var(--mute)">
          ${finished ? '' : `<span>${settled} of ${c.n} · sending about one a second</span>`}
          ${c.done ? `<span class="rp-ok">${c.done} confirmed</span>` : ''}
          ${c.checking ? `<span>${c.checking} being checked</span>` : ''}
          ${c.unconfirmed ? `<span class="rp-warn">${c.unconfirmed} unconfirmed (TCGplayer lags: use the refresh button on the right)</span>` : ''}
          ${c.dry ? `<span>${c.dry} simulated, nothing sent</span>` : ''}
          ${c.skipped ? `<span class="rp-warn">${c.skipped} skipped: price changed on TCGplayer first</span>` : ''}
          ${c.error ? `<span class="rp-err">${c.error} failed</span>` : ''}
        </div>
        ${!b.dry && !b.undone && c.sent ? `<div class="rp-foot"><span class="net">Not what you wanted? Put the ${c.sent} sent price${c.sent === 1 ? '' : 's'} back as they were.</span><button type="button" class="mini" id="rp-undo">Undo this batch</button></div>` : ''}`;
    }
    function doUndo() {
      const b = S.batch; if (!b || b.undone) return;
      const byId = new Map(state.queue.map((x) => [x.id, x]));
      const back = b.items.filter((it) => { const x = byId.get(it.qid); return x && (x.status === 'done' || x.status === 'verifying' || x.status === 'unconfirmed' || (x.status === 'error' && x.sent)); });
      if (!back.length) { toast('Nothing was sent, so there is nothing to undo.'); return; }
      const nb = { at: Date.now(), dry: false, undone: true, items: [] };
      for (const it of back) {
        const q = itemFor({ pid: it.pid, n: it.n, s: it.s, num: it.num, cond: it.cond, finish: it.finish, name: it.name, qty: it.qty, sku: it.sku, market: it.market, low: it.low }, it.prev, it.neu, it.neu);
        ctx.enqueue(q);
        nb.items.push({ ...it, qid: q.id, prev: it.neu, neu: it.prev });
      }
      S.batch = nb;
      toast(`Putting ${back.length} price${back.length === 1 ? '' : 's'} back, about one a second`);
      renderAll(); save();
    }

    /* ---------------------------------------------------------------- render */
    function renderMode() {
      const el = $q('#rp-mode'), dry = ctx.isDry();
      el.className = 'rp-mode ' + (dry ? 'dry' : 'live');
      el.innerHTML = dry
        ? '<b>Dry run.</b> Applying only simulates: nothing is sent to TCGplayer. Click the DRY RUN pill at the top twice to go live.'
        : '<b>Live.</b> Applying sends the new prices to TCGplayer, one listing at a time (about one a second). Quantities are never changed. You can undo a batch.';
    }
    function renderAll() { renderMode(); render1(); render3(); render4(); }
    let schedT = 0;
    const schedule = () => { if (schedT) return; schedT = setTimeout(() => { schedT = 0; reDiffSoft(); render1(); render4(); }, 200); };
    function reDiffSoft() {
      // inventory moved (a sync, or a save landed): keep the review in step, without losing your scroll or switches
      if (!S.parsed || S.parsed.problems.length || !S.diff) return;
      const before = JSON.stringify(S.diff.changes.map((c) => [c.sku, c.old, c.include]));
      reDiff();
      const after = JSON.stringify(S.diff.changes.map((c) => [c.sku, c.old, c.include]));
      if (before !== after) render3();
    }

    /* ---------------------------------------------------------------- events */
    const num = (v, lo, hi, dflt) => { const n = parseFloat(String(v).replace(/[$,]/g, '')); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt; };
    const optChanged = () => { if (!S.promptEdited) { S.prompt = buildPrompt(); $q('#rp-prompt').value = S.prompt; } save(); render1(); };
    $q('#rp-scope').addEventListener('change', (e) => { S.opts.scope = e.target.value; S.opts.part = 1; optChanged(); });
    $q('#rp-goal').addEventListener('change', (e) => { S.opts.goal = e.target.value; optChanged(); });
    $q('#rp-floor').addEventListener('change', (e) => { S.opts.floor = num(e.target.value, 0.01, 10000, 0.05); e.target.value = S.opts.floor.toFixed(2); optChanged(); });
    $q('#rp-max').addEventListener('change', (e) => { S.opts.maxMove = Math.round(num(e.target.value, 1, 300, 25)); e.target.value = S.opts.maxMove; optChanged(); });
    $q('#rp-disc').addEventListener('change', (e) => { S.opts.discount = Math.round(num(e.target.value, 0, 50, 5) * 10) / 10; e.target.value = S.opts.discount; optChanged(); });
    $q('#rp-prem').addEventListener('change', (e) => { S.opts.premium = num(e.target.value, 0, 50, 0.25); e.target.value = S.opts.premium.toFixed(2); optChanged(); });
    $q('#rp-noise').addEventListener('change', (e) => { S.opts.noise = Math.round(num(e.target.value, 0, 50, 3)); e.target.value = S.opts.noise; optChanged(); });
    $q('#rp-level').addEventListener('change', (e) => { S.opts.level = Number(e.target.value) || 0; save(); renderCap(); });
    const moneyOpt = (id, key, dflt) => $q(id).addEventListener('change', (e) => { S.opts[key] = num(e.target.value, 0, 100, dflt); e.target.value = S.opts[key].toFixed(2); save(); renderMath(); });
    moneyOpt('#rp-m-ship', 'shipRate', 0.99); moneyOpt('#rp-m-post', 'postage', 0.84); moneyOpt('#rp-m-track', 'postageTracked', 4.29);
    $q('#rp-part').addEventListener('change', (e) => { S.opts.part = Number(e.target.value) || 1; save(); render1(); });
    $q('#rp-prompt').addEventListener('input', (e) => { S.prompt = e.target.value; S.promptEdited = true; save(); });
    $q('#rp-preset').addEventListener('click', () => { S.promptEdited = false; S.prompt = buildPrompt(); $q('#rp-prompt').value = S.prompt; save(); toast('Prompt reset'); });
    $q('#rp-dl').addEventListener('click', doDownload);
    $q('#rp-copy').addEventListener('click', doCopy);
    $q('#rp-sync').addEventListener('click', (e) => { if (e.target.closest('[data-act="sync"]')) { inv.sync(); render1(); } });
    $q('#rp-go').addEventListener('click', () => { S.ov = new Map(); parse(false); });
    $q('#rp-clear').addEventListener('click', clearImport);
    $q('#rp-text').addEventListener('paste', () => setTimeout(() => { S.name = ''; S.ov = new Map(); parse(false); }, 30));
    $q('#rp-file').addEventListener('change', async (e) => {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      try { const t = await f.text(); $q('#rp-text').value = t; S.name = f.name; S.ov = new Map(); parse(false); }
      catch (err) { toast('Couldn’t read that file'); }
    });
    const s3 = $q('#rp-s3');
    s3.addEventListener('click', (e) => {
      const f = e.target.closest('[data-f]'); if (f) { S.filter = f.dataset.f; S.shown = 100; render3(); return; }
      const a = e.target.closest('[data-act]');
      if (a && S.diff) {
        const on = a.dataset.act === 'all';
        for (const c of S.diff.changes) { c.include = on; S.ov.set(c.sku, on); }
        save(); render3(); return;
      }
      if (e.target.id === 'rp-apply') { const n = S.diff.changes.filter((c) => c.include).length; arm('apply', e.target, ctx.isDry() ? `Run ${n} as a dry run` : `Confirm: change ${n} price${n === 1 ? '' : 's'}`, doApply); }
    });
    s3.addEventListener('change', (e) => {
      if (e.target.id === 'rp-sort') { S.sort = e.target.value; fillRows(); return; }
      const row = e.target.closest('.rp-r'); if (!row || e.target.type !== 'checkbox' || !S.diff) return;
      const c = S.diff.changes.find((x) => x.sku === Number(row.dataset.sku)); if (!c) return;
      c.include = e.target.checked; S.ov.set(c.sku, c.include);
      row.classList.toggle('off', !c.include);
      save();
      // update the numbers without redrawing the table
      const keep = scrollEl.scrollTop; render3(); scrollEl.scrollTop = keep;
    });
    scrollEl.addEventListener('scroll', () => {
      if (!S.diff || scrollEl.scrollTop + scrollEl.clientHeight < scrollEl.scrollHeight - 400) return;
      const vis = visible(); if (S.shown >= vis.length) return;
      S.shown += 100;
      const host = $q('#rp-rows'); if (host) fillRows();
    }, { passive: true });
    $q('#rp-s4').addEventListener('click', (e) => { if (e.target.id === 'rp-undo') arm('undo', e.target, 'Confirm: put prices back', doUndo); });

    ctx.queueListeners.push(() => { if (S.batch) render4(); render3Mode(); });
    function render3Mode() { renderMode(); const b = $q('#rp-apply'); if (b && !b.classList.contains('arm') && S.diff) applyLabel(); }
    inv.subscribe(schedule);

    function onShow() { renderAll(); inv.maybeSync(); }

    return {
      load, onShow, S, parse, doApply, doUndo, doDownload, buildPrompt, clearImport, render: renderAll,
      setText: (t, name) => { $q('#rp-text').value = t; S.name = name || ''; S.ov = new Map(); parse(true); },
    };
  }

  root.TQA_REP = { create, CSS };
})(typeof globalThis !== 'undefined' ? globalThis : this);
