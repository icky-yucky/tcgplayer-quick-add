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
    const toks = q.split(/\s+/).map((t) => ({ raw: t, z: stripZeros(t) }));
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
    const p = Math.max((base * (Number(s.priceMult) || 100)) / 100, Number(s.minPrice) || 0.01);
    return p.toFixed(2);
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

  const fmt = (n) => (typeof n === 'number' && isFinite(n) ? n.toFixed(2) : '—');

  const api = { CONDS, splitCond, param, extractArray, parseManage, buildPayload, numKey, naturalCompare, sortByNumber, rankPool, defaultPrice, finishBadge, fmt };
  root.TQA_LIB = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
