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

  const api = { CONDS, splitCond, param, extractArray, parseManage, buildPayload, numKey, naturalCompare, sortByNumber, rankPool, defaultPrice, finishBadge, tonightStart, tonightMaps, splitOwn, deltaPct, refPrice, invRows, invQuery, invStats, repriceTo, undercut, SORTS, COND_RANK, COND_SHORT, condRank, printRank, normListing, sortListings, fmt };
  root.TQA_LIB = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
