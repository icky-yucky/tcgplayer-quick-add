/* TCGplayer Quick Add - pure logic (no DOM). Shared by content.js. */
(function (root) {
  'use strict';

  const CONDS = [
    ['NM', 'Near Mint'],
    ['LP', 'Lightly Played'],
    ['MP', 'Moderately Played'],
    ['HP', 'Heavily Played'],
    ['DMG', 'Damaged'],
  ];

  /** "Near Mint Reverse Holofoil" -> {cond:'NM', finish:'Reverse Holofoil'} */
  function splitCond(name) {
    const n = String(name || '');
    const low = n.toLowerCase();
    for (const [code, full] of CONDS) {
      if (low.startsWith(full.toLowerCase())) {
        return { cond: code, finish: n.slice(full.length).trim() || 'Normal' };
      }
    }
    return { cond: null, finish: n || 'Default' };
  }

  /** Same wire format jQuery 1.8's $.param produces (what the portal itself sends). */
  function param(obj) {
    const out = [];
    const add = (k, v) => {
      if (v == null) v = '';
      out.push(encodeURIComponent(k) + '=' + encodeURIComponent(v));
    };
    const build = (prefix, v) => {
      if (Array.isArray(v)) {
        v.forEach((x, i) => build(prefix + '[' + (x && typeof x === 'object' ? i : '') + ']', x));
      } else if (v && typeof v === 'object') {
        for (const k in v) build(prefix + '[' + k + ']', v[k]);
      } else {
        add(prefix, v);
      }
    };
    for (const k in obj) build(k, obj[k]);
    return out.join('&').replace(/%20/g, '+');
  }

  /** Pull the JSON array that follows `key` out of an HTML string (string/escape aware). */
  function extractArray(html, key, validate) {
    let from = 0;
    for (;;) {
      const i = html.indexOf(key, from);
      if (i < 0) return null;
      from = i + key.length;
      const start = html.indexOf('[', from);
      if (start < 0) return null;
      let depth = 0, inStr = false, esc = false;
      for (let k = start; k < html.length; k++) {
        const c = html[k];
        if (inStr) {
          if (esc) esc = false;
          else if (c === '\\') esc = true;
          else if (c === '"') inStr = false;
          continue;
        }
        if (c === '"') { inStr = true; continue; }
        if (c === '[') depth++;
        else if (c === ']') {
          depth--;
          if (depth === 0) {
            try {
              const arr = JSON.parse(html.slice(start, k + 1));
              if (!validate || validate(arr)) return arr;
            } catch (e) { /* try next occurrence */ }
            break;
          }
        }
      }
    }
  }

  /** Rows from the manage page's embedded `searchResults` JSON. */
  function parseManage(html) {
    const raw = extractArray(html, 'searchResults:', (a) => a.length && a[0] && 'ProductConditionId' in a[0]);
    if (!raw) return null;
    return raw
      .filter((r) => !r.IsCustomListing)
      .map((r) => {
        const sc = splitCond(r.ConditionName);
        return {
          sku: r.ProductConditionId,
          productId: r.ProductId,
          conditionId: r.ConditionId,
          name: r.ConditionName,
          cond: sc.cond,
          finish: sc.finish,
          market: r.MarketPrice,
          low: r.LowestPrice,
          lowShip: r.LowestShipping,
          last: r.LastSoldPrice,
          qty: r.Quantity,
          price: r.Price,
          category: r.CategoryName,
          productName: r.ProductName,
          storeCustomId: r.StorePriceCustomId,
        };
      });
  }

  /** Body for POST /admin/product/updateinventory - identical shape to the portal's own Save. */
  function buildPayload(row, newQty, price) {
    return {
      productQuantityPrices: [
        {
          ProductId: row.productId,
          ProductName: row.productName,
          AddToQuantity: 0,
          ConditionQuantityPrices: [
            {
              ProductConditionId: row.sku,
              ProductId: row.productId,
              ConditionId: row.conditionId,
              ChannelId: 0,
              CategoryName: row.category,
              Quantity: newQty,
              Price: price,
              ExistingQuantity: 0,
              StorePriceCustomId: row.storeCustomId,
              ReserveQuantity: 0,
            },
          ],
        },
      ],
    };
  }

  const stripZeros = (s) => String(s || '').toLowerCase().replace(/^0+(?=\d)/, '');
  const numKey = (num) => stripZeros(String(num || '').split('/')[0]);

  function naturalCompare(a, b) {
    return String(a || '').localeCompare(String(b || ''), undefined, { numeric: true, sensitivity: 'base' });
  }

  /** Sort a set's cards by collector number, then name. */
  function sortByNumber(list) {
    return list.slice().sort((a, b) => {
      const an = numKey(a.num), bn = numKey(b.num);
      if (an && !bn) return -1;
      if (!an && bn) return 1;
      return naturalCompare(an, bn) || naturalCompare(a.n, b.n);
    });
  }

  /** Local, instant filter: every token must hit name / number / rarity. */
  function rankPool(pool, query, limit) {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return pool.slice(0, limit);
    const toks = q.split(/\s+/).map((t) => t.replace(/^#/, '')).filter(Boolean).map((t) => ({ raw: t, z: stripZeros(t) }));
    const scored = [];
    for (const p of pool) {
      const name = p.n.toLowerCase();
      const num = String(p.num || '').toLowerCase();
      const nk = numKey(p.num);
      const hay = name + ' ' + num + ' ' + String(p.r || '').toLowerCase();
      let score = 0, ok = true;
      for (const t of toks) {
        if (nk && (t.z === nk || (t.raw.includes('/') && stripZeros(t.raw.split('/')[0]) === nk))) score += 6;
        else if (name.startsWith(t.raw)) score += 4;
        else if (name.split(/[\s\-(\[]+/).some((w) => w.startsWith(t.raw))) score += 3;
        else if (hay.includes(t.raw)) score += 1;
        else { ok = false; break; }
      }
      if (ok) scored.push([score, p]);
    }
    scored.sort((a, b) => b[0] - a[0] || naturalCompare(a[1].n, b[1].n));
    return scored.slice(0, limit).map((x) => x[1]);
  }

  /** Starting price for a row based on the user's rule. Returns '' if nothing to go on. */
  function defaultPrice(row, s) {
    if (!row || s.priceSource === 'none') return '';
    const pick = s.priceSource === 'lowest' ? [row.low, row.market] : [row.market, row.low];
    const base = pick.find((v) => typeof v === 'number' && v > 0);
    if (!base) return '';
    return undercut(base, Number(s.priceMult) || 100, Number(s.minPrice) || 0.01, !!s.shaveCent).toFixed(2);
  }

  /**
   * base * pct%, in whole cents, never below `min` or 1 cent. With `shave` on and pct under 100: if the percent
   * leaves the price exactly where it started (cheap cards, e.g. 98% of $0.19 is still $0.19), go 1 cent lower instead,
   * unless it is already 1 cent.
   */
  function undercut(base, pct, min, shave) {
    const b = Math.round(base * 100);
    let c = Math.round((b * pct) / 100);
    if (shave && pct < 100 && c >= b) c = b - 1;
    return Math.max(c, Math.round((min || 0.01) * 100), 1) / 100;
  }

  /** Tiny badge for a finish: "Reverse Holofoil" -> {code:'R', kind:'r'}; sorted N, H, R by `rank`. */
  function finishBadge(name) {
    const n = String(name || '');
    const l = n.toLowerCase();
    const first = /1st edition/.test(l) ? '1' : '';
    if (l.includes('reverse')) return { code: first + 'R', kind: 'r', title: n, rank: 2 };
    if (l.includes('holo')) return { code: first + 'H', kind: 'h', title: n, rank: 1 };
    if (l.includes('foil')) return { code: first + 'F', kind: 'h', title: n, rank: 1 };
    if (l === 'normal' || /(^|\s)normal$/.test(l)) return { code: first + 'N', kind: 'n', title: n, rank: 0 };
    const letter = n.replace(/1st edition\s*/i, '').trim().charAt(0).toUpperCase() || '?';
    return { code: first + letter, kind: 'x', title: n, rank: 3 };
  }

  /** Start of "tonight": the most recent `hour`:00 local time (default 6 AM), as epoch ms. */
  function tonightStart(hour, now) {
    const h = Number.isFinite(Number(hour)) ? Number(hour) : 6;
    const t = new Date(now == null ? Date.now() : now);
    const d = new Date(t);
    d.setHours(h, 0, 0, 0);
    if (d.getTime() > t.getTime()) d.setDate(d.getDate() - 1);
    return d.getTime();
  }

  /** Quantities this tool added since `cutoff` (live, verified adds only; edits and dry runs don't count). */
  function tonightMaps(queue, cutoff) {
    const byProduct = new Map(), bySku = new Map();
    for (const x of queue) {
      // a save that's sent but still being confirmed (TCGplayer's database lags) counts, so a card isn't entered twice
      if (!(x.status === 'done' || x.status === 'verifying' || x.status === 'unconfirmed') || x.kind === 'set' || !(x.t >= cutoff)) continue;
      // an entry sets the quantity, so what it added is how much the count went up; older "add" items added exactly qty
      const added = x.kind === 'entry' ? Math.max(0, x.delta || 0) : x.qty;
      if (!added) continue;
      byProduct.set(x.productId, (byProduct.get(x.productId) || 0) + added);
      bySku.set(x.sku, (bySku.get(x.sku) || 0) + added);
    }
    return { byProduct, bySku };
  }

  /** What you own, split into "added tonight" and "was already listed before tonight". */
  function splitOwn(total, tonight) {
    const t = Math.max(0, total || 0);
    const tn = Math.min(t, Math.max(0, tonight || 0));
    return { total: t, tn, pre: t - tn };
  }

  /* ---- inventory helpers ---- */
  const deltaPct = (price, ref) => (price > 0 && ref > 0 ? (price - ref) / ref : null);
  const refPrice = (r) => (r.market > 0 ? r.market : r.low > 0 ? r.low : 0);

  /** One row per listed SKU from cached inventory items. */
  function invRows(items, minQty) {
    const min = minQty == null ? 1 : minQty;
    const out = [];
    for (const it of items) {
      for (const r of it.rows) {
        if (!((r.qty || 0) >= min)) continue;
        out.push({ key: r.sku, pid: it.id, n: it.n, s: it.s, r: it.r, num: it.num, line: it.line, sku: r.sku, cond: r.cond, finish: r.finish, name: r.name, qty: r.qty || 0, price: r.price, market: r.market, low: r.low, last: r.last });
      }
    }
    return out;
  }

  const SORTS = {
    name: (a, b) => naturalCompare(a.n, b.n) || naturalCompare(a.num, b.num),
    set: (a, b) => naturalCompare(a.s, b.s) || naturalCompare(numKey(a.num), numKey(b.num)) || naturalCompare(a.n, b.n),
    priceDesc: (a, b) => (b.price || 0) - (a.price || 0),
    priceAsc: (a, b) => (a.price || 0) - (b.price || 0),
    qtyDesc: (a, b) => b.qty - a.qty || naturalCompare(a.n, b.n),
    valueDesc: (a, b) => b.qty * (b.price || 0) - a.qty * (a.price || 0),
    over: (a, b) => (deltaPct(b.price, refPrice(b)) ?? -9) - (deltaPct(a.price, refPrice(a)) ?? -9),
    under: (a, b) => (deltaPct(a.price, refPrice(a)) ?? 9) - (deltaPct(b.price, refPrice(b)) ?? 9),
  };

  /** f: {q, conds:Set, finish, line, scope:'all'|'tonight'|'before', tn:Map(sku->qty tonight)} */
  function invQuery(rows, f, sort) {
    const toks = String(f.q || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
    const tn = f.tn || new Map();
    const out = rows.filter((r) => {
      if (f.conds && f.conds.size && !f.conds.has(r.cond)) return false;
      if (f.finish && r.finish !== f.finish) return false;
      if (f.line && r.line !== f.line) return false;
      if (f.scope === 'old' && !(f.oldSet && f.oldSet.has(r.sku))) return false;
      if (f.scope && f.scope !== 'all' && f.scope !== 'old') {
        const t = Math.min(r.qty, tn.get(r.sku) || 0);
        if (f.scope === 'tonight' && !(t > 0)) return false;
        if (f.scope === 'before' && !(r.qty - t > 0)) return false;
      }
      if (toks.length) {
        const hay = (r.n + ' ' + r.s + ' ' + (r.num || '') + ' ' + (r.r || '') + ' ' + (r.finish || '')).toLowerCase();
        const nk = numKey(r.num);
        for (const t of toks) if (!(hay.includes(t) || (nk && stripZeros(t) === nk))) return false;
      }
      return true;
    });
    out.sort(SORTS[sort] || SORTS.name);
    return out;
  }

  function invStats(rows) {
    let cards = 0, value = 0, market = 0;
    const pids = new Set();
    for (const r of rows) {
      cards += r.qty;
      value += r.qty * (r.price || 0);
      market += r.qty * refPrice(r);
      pids.add(r.pid);
    }
    return { listings: rows.length, products: pids.size, cards, value, market };
  }

  /** New price for a row: a % of market (or lowest), never below `min`. null if there is nothing to base it on. */
  function repriceTo(row, mode, pct, min, shave) {
    const base = mode === 'lowest' ? (row.low > 0 ? row.low : row.market) : row.market > 0 ? row.market : row.low;
    if (!(base > 0)) return null;
    return undercut(base, pct, min || 0.01, !!shave);
  }

  /* ---- repricing with an AI assistant: export your listings as CSV, read the new prices back ---- */
  const csvCell = (v) => {
    let s = v == null ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // a spreadsheet must never run a card name as a formula
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const normH = (h) => String(h == null ? '' : h).toLowerCase().replace(/[^a-z0-9]/g, '');
  const money2 = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v).toFixed(2) : '');

  const REP_HEAD = ['SKU', 'Product ID', 'Card', 'Set', 'Number', 'Rarity', 'Finish', 'Condition', 'Qty', 'Your price', 'Market', 'Lowest', 'Last sold', 'Price age (days)', 'New price', 'Reason'];

  /** The file you give your assistant. "New price" starts out equal to your price, so a row left alone stays alone. */
  function repExport(rows, ageOf) {
    const sorted = rows.slice().sort(SORTS.set);
    const lines = [REP_HEAD.join(',')];
    for (const r of sorted) {
      const age = ageOf ? ageOf(r.sku) : null;
      lines.push([
        r.sku, r.pid, r.n, r.s, r.num, r.r, r.finish || 'Normal', r.cond || r.name, r.qty, money2(r.price), money2(r.market), money2(r.low), money2(r.last),
        age == null || age === '' ? '' : age, money2(r.price), '',
      ].map(csvCell).join(','));
    }
    return lines.join('\r\n') + '\r\n';
  }

  /** What the assistant wrote back may be a whole message: take the CSV out of a ``` block, or start at the header line. */
  function extractCsvText(text) {
    let s = String(text == null ? '' : text).replace(/^\uFEFF/, '');
    const blocks = [...s.matchAll(/```[^\n]*\n([\s\S]*?)```/g)].map((m) => m[1]).filter((b) => /sku|tcgplayer\s*id/i.test(b));
    if (blocks.length) s = blocks.sort((a, b) => b.length - a.length)[0];
    const lines = s.split(/\r?\n/);
    const h = lines.findIndex((l) => /(^|[,\t;])\s*"?\s*(sku|tcgplayer id|product condition id|product id)\s*"?\s*([,\t;]|$)/i.test(l));
    return h > 0 ? lines.slice(h).join('\n') : s;
  }

  /** CSV (or tab / semicolon separated) text to rows of strings. Handles quotes, doubled quotes, CRLF and newlines inside cells. */
  function parseCsv(text) {
    const s = extractCsvText(text);
    const first = s.split(/\r?\n/, 1)[0] || '';
    const count = (d) => first.split(d).length - 1;
    const delim = count('\t') > count(',') && count('\t') >= count(';') ? '\t' : count(';') > count(',') ? ';' : ',';
    const rows = []; let row = [], cell = '', q = false;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (q) {
        if (ch === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch;
      } else if (ch === '"' && cell === '') q = true;
      else if (ch === delim) { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && s[i + 1] === '\n') i++;
        row.push(cell); cell = '';
        if (row.length > 1 || row[0].trim() !== '') rows.push(row);
        row = [];
      } else cell += ch;
    }
    if (cell !== '' || row.length) { row.push(cell); if (row.length > 1 || row[0].trim() !== '') rows.push(row); }
    return rows;
  }

  /** "$1,234.50" -> 1234.5; "1,25" -> 1.25; "" -> null (blank); anything else -> NaN */
  function parsePrice(raw) {
    let t = String(raw == null ? '' : raw).trim().replace(/[$£€\s]/g, '');
    if (t === '') return null;
    if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) t = t.replace(/,/g, '');
    else if (/^\d+,\d{1,2}$/.test(t)) t = t.replace(',', '.');
    else t = t.replace(/,/g, '');
    return /^\d*\.?\d+$/.test(t) || /^\d+\.$/.test(t) ? Number(t) : NaN;
  }

  /**
   * Read the assistant's file. Needs a SKU column (or Product ID + Finish + Condition) and a "New price" column.
   * Returns {items:[{line, sku, key, price, raw, was, reason}], problems:[text], cols}. price is null for a blank cell, NaN for junk.
   */
  function repParse(text) {
    const grid = parseCsv(text);
    const out = { items: [], problems: [], cols: {} };
    if (!grid.length) { out.problems.push('There is nothing to read. Paste the CSV, or choose the file.'); return out; }
    const hdr = grid[0].map(normH);
    const find = (...names) => { for (const n of names) { const i = hdr.indexOf(n); if (i >= 0) return i; } return -1; };
    const c = out.cols = {
      sku: find('sku', 'tcgplayerid', 'productconditionid', 'tcgid'),
      pid: find('productid'), fin: find('finish', 'printing'), cond: find('condition'),
      price: find('newprice', 'suggestedprice', 'newmarketplaceprice', 'proposedprice', 'updatedprice', 'finalprice', 'newyourprice', 'tcgmarketplaceprice'),
      was: find('yourprice', 'currentprice', 'oldprice'),
      reason: find('reason', 'reasons', 'notes', 'note', 'why', 'rationale', 'comment', 'comments'),
    };
    if (c.sku < 0 && (c.pid < 0 || c.fin < 0 || c.cond < 0)) { out.problems.push('I can’t find a SKU column in the first row. Keep the header row from the exported file.'); return out; }
    if (c.price < 0) { out.problems.push('I can’t find a “New price” column in the first row. Keep that column from the exported file.'); return out; }
    for (let i = 1; i < grid.length; i++) {
      const g = grid[i], at = (k) => (k >= 0 && k < g.length ? String(g[k]).trim() : '');
      const skuTxt = at(c.sku).replace(/\.0+$/, '');
      const sku = /^\d+$/.test(skuTxt) ? Number(skuTxt) : 0;
      const key = c.pid >= 0 && c.fin >= 0 && c.cond >= 0 ? [at(c.pid), at(c.fin) || 'Normal', at(c.cond)].join('|').toLowerCase() : '';
      if (!sku && !key) continue;
      out.items.push({ line: i + 1, sku, key, raw: at(c.price), price: parsePrice(at(c.price)), was: c.was >= 0 ? parsePrice(at(c.was)) : null, reason: at(c.reason) });
    }
    return out;
  }

  const COND_ORDER = { NM: 0, LP: 1, MP: 2, HP: 3, DMG: 4 };
  const repRef = refPrice;

  /**
   * Compare the assistant's prices with what you list now.
   * rows: your in-stock listings (invRows). opts: {floor, bigPct (0.4 = 40%), maxPrice}.
   * changes[] each: {sku,row,old,neu,d,pct,vs (new price / market),reason,flags:[…],include}. flags that start a row switched off:
   *   'stale' (the price on the file's "Your price" differs from what you list now) and 'floor' (below your never-below price).
   */
  function repDiff(parsed, rows, opts) {
    const o = Object.assign({ floor: 0.01, bigPct: 0.4, maxPrice: 20000 }, opts || {});
    const bySku = new Map(rows.map((r) => [r.sku, r]));
    const byKey = new Map(rows.map((r) => [[r.pid, r.finish || 'Normal', r.cond || r.name].join('|').toLowerCase(), r]));
    const res = { changes: [], unchanged: 0, skipped: [], parsed: parsed.items.length };
    const seen = new Set();
    for (const it of parsed.items) {
      // the SKU is the id; Product ID + Finish + Condition is only a fallback for files that have no SKU at all
      const row = it.sku ? bySku.get(it.sku) || null : it.key ? byKey.get(it.key) || null : null;
      const label = row ? row.n + ' · ' + (row.cond || row.name) : 'SKU ' + (it.sku || it.key);
      if (!row) { res.skipped.push({ line: it.line, kind: 'unknown', text: `Line ${it.line}: ${label} isn’t in your in-stock listings (sold out, or not read yet).` }); continue; }
      if (seen.has(row.sku)) { res.skipped.push({ line: it.line, kind: 'duplicate', text: `Line ${it.line}: ${label} appears twice. Only the first is used.` }); continue; }
      seen.add(row.sku);
      if (it.price == null) { res.unchanged++; continue; } // blank: leave as is
      if (!Number.isFinite(it.price) || it.price < 0.01 || it.price > o.maxPrice) { res.skipped.push({ line: it.line, kind: 'invalid', text: `Line ${it.line}: ${label}: “${it.raw}” isn’t a usable price.` }); continue; }
      const neu = Math.round(it.price * 100) / 100, old = Number(row.price) || 0;
      if (Math.abs(neu - old) < 0.005) { res.unchanged++; continue; }
      const ref = repRef(row);
      const c = { sku: row.sku, row, old, neu, d: +(neu - old).toFixed(2), pct: old > 0 ? (neu - old) / old : null, vs: ref > 0 ? neu / ref : null, vsOld: ref > 0 && old > 0 ? old / ref : null, reason: it.reason, flags: [], include: true };
      if (it.was != null && Number.isFinite(it.was) && Math.abs(it.was - old) >= 0.01) { c.flags.push('stale'); c.include = false; }
      if (neu < o.floor - 0.0001) { c.flags.push('floor'); c.include = false; }
      if (c.pct != null && Math.abs(c.pct) > o.bigPct) c.flags.push('big');
      if (ref >= 1 && (neu > ref * 3 || neu < ref / 3)) c.flags.push('far');
      res.changes.push(c);
    }
    // a worse condition priced above a better one (same card and finish), counting every new price
    const next = new Map(res.changes.map((c) => [c.sku, c.neu]));
    const groups = new Map();
    for (const r of rows) {
      if (!(r.cond in COND_ORDER)) continue;
      const k = r.pid + '|' + (r.finish || 'Normal');
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(r);
    }
    const flagged = new Set(res.changes.map((c) => c.sku));
    for (const g of groups.values()) {
      if (g.length < 2) continue;
      g.sort((a, b) => COND_ORDER[a.cond] - COND_ORDER[b.cond]);
      for (let i = 1; i < g.length; i++) {
        const better = next.has(g[i - 1].sku) ? next.get(g[i - 1].sku) : g[i - 1].price, worse = next.has(g[i].sku) ? next.get(g[i].sku) : g[i].price;
        if (worse > better + 0.004 && (flagged.has(g[i].sku) || flagged.has(g[i - 1].sku))) {
          const c = res.changes.find((x) => x.sku === g[i].sku) || res.changes.find((x) => x.sku === g[i - 1].sku);
          if (c && !c.flags.includes('ladder')) { c.flags.push('ladder'); c.ladder = `${g[i].cond} $${worse.toFixed(2)} is above ${g[i - 1].cond} $${better.toFixed(2)}`; }
        }
      }
    }
    return res;
  }

  /** Totals for the changes that will be applied, plus what your whole inventory is worth before and after. */
  function repMetrics(changes, allRows) {
    const m = { n: 0, units: 0, up: 0, down: 0, upValue: 0, downValue: 0, before: 0, after: 0, delta: 0, deltaPct: null, avgPct: null, vsBefore: null, vsAfter: null, invBefore: 0, invAfter: 0, invDeltaPct: null };
    let mq = 0, bw = 0, aw = 0, sp = 0, pn = 0;
    for (const c of changes) {
      const q = c.row.qty || 0;
      m.n++; m.units += q; m.before += q * c.old; m.after += q * c.neu;
      if (c.neu > c.old) { m.up++; m.upValue += q * (c.neu - c.old); } else { m.down++; m.downValue += q * (c.old - c.neu); }
      const ref = repRef(c.row);
      if (ref > 0) { mq += q * ref; bw += q * c.old; aw += q * c.neu; }
      if (c.pct != null) { sp += c.pct; pn++; }
    }
    m.delta = m.after - m.before;
    m.deltaPct = m.before > 0 ? m.delta / m.before : null;
    m.avgPct = pn ? sp / pn : null;
    m.vsBefore = mq > 0 ? bw / mq : null;
    m.vsAfter = mq > 0 ? aw / mq : null;
    for (const r of allRows || []) m.invBefore += (r.qty || 0) * (Number(r.price) || 0);
    m.invAfter = m.invBefore + m.delta;
    m.invDeltaPct = m.invBefore > 0 ? m.delta / m.invBefore : null;
    return m;
  }

  /** Seller level limits (TCGplayer help: "How do seller levels work?"). items counts every copy. */
  const LEVELS = {
    1: { items: 100, value: 1000, maxPrice: 500, next: 'two delivered orders and 80% feedback' },
    2: { items: 500, value: 5000, maxPrice: 1000, next: '11 delivered orders and 85% feedback' },
    3: { items: 50000, value: 100000, maxPrice: 20000, next: '51 delivered orders and 90% feedback' },
    4: { items: Infinity, value: Infinity, maxPrice: Infinity, next: '' },
  };

  /**
   * What one order nets you (US marketplace seller, Level 1-4). subtotal = card total from one seller.
   * Shipping: TCGplayer charges at least $1.49 under $5 from one seller; from $5 up it is your own small-item rate.
   * Fees (TCGplayer Fees page): commission 10.75% of the subtotal, plus 2.5% of (items + shipping) + $0.30 per order.
   * Postage is yours: an untracked letter under $49.99, tracked from $49.99. Sales tax is ignored.
   */
  function orderNet(subtotal, o) {
    const x = Object.assign({ shipRate: 0.99, postage: 0.84, postageTracked: 4.29, minShip: 1.49 }, o || {});
    const s = Math.max(0, Number(subtotal) || 0);
    const ship = s < 5 ? Math.max(x.minShip, x.shipRate) : x.shipRate;
    const commission = 0.1075 * s;
    const txn = 0.025 * (s + ship) + 0.3;
    const postage = s >= 49.99 ? x.postageTracked : x.postage;
    return { subtotal: s, ship, revenue: s + ship, commission, txn, postage, net: s + ship - commission - txn - postage };
  }

  /** The instructions that go with the CSV when you give it to your assistant. */
  function repPrompt(o) {
    const x = Object.assign({ goal: 'balanced', floor: 0.05, maxMove: 25, noise: 3, outdated: 30, discount: 5, premium: 0.25 }, o || {});
    const prem = Number(x.premium).toFixed(2);
    const goals = {
      balanced: 'Keep my cards selling at a steady pace without leaving money on the table. Aim for about Market. Go a cent or two under the Lowest listing only when that still lands at or above 95% of Market.',
      faster: 'Sell faster. Price at or just under the Lowest listing, but not below 90% of Market and never below the floor. Cards that already sit at or under the Lowest listing can stay.',
      margin: 'Protect margin. Hold prices at or slightly above Market (up to about 105%) for cards whose Last sold is at or above Market, and do not undercut. Lower a price only when it sits well above Market and the card is not moving.',
      tiers: `Price to win whole carts, not just the top of the list. Many buyers use TCGplayer's cart optimizer, which rebuilds a cart from as few sellers as it can, because shipping is charged per seller ($1.49 on anything under $5 from one seller, my own lower rate from $5 up). On cheap cards shipping dwarfs a few cents of price, so a seller who can fill much of a cart can win without being the lowest. Base every price on where sales actually happen, never on what a card cost me:
1. Anchor: Market (the average of recent sales). If Last sold is more than 15% under Market, the card is cooling off, so use the average of Market and Last sold instead. Never raise the anchor because of Last sold: it can include shipping, so it reads high on cheap cards.
2. Target: the anchor minus ${x.discount}%, rounded to the cent.
3. Visibility guard: do not sit more than max($${prem}, 10% of the Lowest) above the Lowest listing. A small premium costs the optimizer little, a large one loses the cart. On cards of $1 or more, ignore a Lowest that is under 60% of the anchor: that is an outlier or a stale market, not a price to chase.
4. Use the lower of the target and the guard, but never below the floor below.`,
    };
    const generic = [
      'Price each row from its own Market price. If Market is blank or looks stale, use Lowest and Last sold. If nothing is reliable, leave the price alone.',
      'Lowest can be an outlier (a mispriced listing). Do not chase a Lowest more than 25% below Market; price from Market instead.',
    ];
    const common = [
      'Keep the condition ladder sensible for each card and finish: NM at or above LP, LP at or above MP, MP at or above HP, HP at or above DMG. When a condition has its own Market price, use that first.',
      `Never go below $${Number(x.floor).toFixed(2)}.`,
      `Do not move any price more than ${x.maxMove}% in one pass. If a bigger move looks right, move the maximum and say so in Reason.`,
      `If a price is already within ${x.noise}% of where you would put it, leave it alone (keep New price equal to Your price). A few meaningful changes beat lots of pennies.`,
      'Round to whole cents.',
      'Use only the data in the CSV. Do not guess at prices you cannot see.',
    ];
    const rules = (x.goal === 'tiers' ? common : generic.concat(common)).map((r, i) => `${i + 1}. ${r}`).join('\n');
    return `I sell trading card singles on TCGplayer and want to reprice my own listings. The attached CSV is my current in-stock inventory, exported from my seller portal. Please set a new price for each row that needs one.

COLUMNS
- SKU: the listing id. Never change it.
- Qty: how many I list. Do not change it.
- Your price: what I charge now.
- Market: TCGplayer's market price for that exact card, finish and condition (the average of recent sales).
- Lowest: the lowest listing price right now for that card, finish and condition (shipping not included).
- Last sold: the last completed sale. TCGplayer counts it as price plus shipping, so on cheap cards it can read high.
- Price age (days): about how long since I last changed the price. Blank means unknown. It is only a hint: an old age does not mean the card is slow or the price is wrong, so do not read demand into it.
- New price: starts out equal to Your price. This is the column you edit.
- Reason: a few words on why you changed it. Leave it blank when you leave the price alone.

GOAL
${goals[x.goal] || goals.balanced}

RULES
${rules}

OUTPUT
Return the CSV in a single code block, with the same header row and the same SKUs, changing only the New price and Reason columns. If the file is long, you may return only the rows whose price should change (with the header). Rows you leave out stay as they are. After the code block, give me two or three lines on what you changed overall.`;
  }

  /* ---- buyer helpers: TCGplayer marketplace listings ---- */
  const COND_RANK = { 'Near Mint': 0, 'Lightly Played': 1, 'Moderately Played': 2, 'Heavily Played': 3, 'Damaged': 4 };
  const COND_SHORT = { 'Near Mint': 'NM', 'Lightly Played': 'LP', 'Moderately Played': 'MP', 'Heavily Played': 'HP', 'Damaged': 'DMG' };
  const condRank = (c) => (c in COND_RANK ? COND_RANK[c] : 9);
  const printRank = (p) => finishBadge(p).rank;

  /** One listing from the marketplace listings API, trimmed to what the buyer view uses. */
  function normListing(x) {
    const price = Number(x.price) || 0;
    const ship = Number(x.shippingPrice) || 0;
    return {
      id: x.listingId, pid: x.productId, printing: x.printing || 'Normal', cond: x.condition, lang: x.language,
      qty: x.quantity || 0, price, ship, total: +(price + ship).toFixed(2),
      seller: x.sellerName || '', rating: Number(x.sellerRating) || 0, sales: Number(x.sellerSales) || 0,
      direct: !!(x.directSeller || x.directListing), gold: !!x.goldSeller, verified: !!x.verifiedSeller,
      pro: Array.isArray(x.sellerPrograms) && x.sellerPrograms.length > 0,
      photos: x.customData && x.customData.images ? x.customData.images.length : 0,
      where: x.sellerAddress ? [x.sellerAddress.territory, x.sellerAddress.country].filter(Boolean).join(', ') : '',
    };
  }

  const BUYER_SORTS = {
    total: (a, b) => a.total - b.total || a.price - b.price,
    priceAsc: (a, b) => a.price - b.price || a.total - b.total,
    priceDesc: (a, b) => b.price - a.price || a.total - b.total,
    qtyDesc: (a, b) => b.qty - a.qty || a.total - b.total,
    type: (a, b) => printRank(a.printing) - printRank(b.printing) || condRank(a.cond) - condRank(b.cond) || a.total - b.total,
    cond: (a, b) => condRank(a.cond) - condRank(b.cond) || printRank(a.printing) - printRank(b.printing) || a.total - b.total,
    rating: (a, b) => b.rating - a.rating || b.sales - a.sales || a.total - b.total,
  };
  const sortListings = (rows, mode) => rows.slice().sort(BUYER_SORTS[mode] || BUYER_SORTS.total);

  const fmt = (n) => (typeof n === 'number' && isFinite(n) ? n.toFixed(2) : '—');

  const api = { CONDS, splitCond, param, extractArray, parseManage, buildPayload, numKey, naturalCompare, sortByNumber, rankPool, defaultPrice, finishBadge, tonightStart, tonightMaps, splitOwn, deltaPct, refPrice, invRows, invQuery, invStats, repriceTo, undercut, csvCell, parseCsv, parsePrice, repExport, repParse, repDiff, repMetrics, repPrompt, REP_HEAD, LEVELS, orderNet, SORTS, COND_RANK, COND_SHORT, condRank, printRank, normListing, sortListings, fmt };
  root.TQA_LIB = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
