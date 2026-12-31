// Weekly grocery cost estimate from prices the user enters. No price database. Pure helpers.
export const PRICE_KEY = 'itemPrices';

export function priceKey(name) {
  return String(name ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export function packCount(item) {
  if (!item || typeof item !== 'object') return 1;
  // Whole packs only: the grocery list rounds up to whole packs, so the cost must use the same count.
  const n = Math.ceil(+item.packs - 1e-9);
  return item.pkg && Number.isFinite(n) && n > 0 ? Math.min(10000, n) : 1;
}

export function normalizePrices(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw)) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    const key = priceKey(k);
    if (!key) continue;
    if (typeof v === 'string' && v.trim() === '') continue;
    const n = +v;
    if (!Number.isFinite(n) || n <= 0) continue;
    const price = Math.round(Math.min(1e6, n) * 100) / 100;
    if (price > 0) out[key] = price;
  }
  return out;
}

export function estimateWeekly(items, prices) {
  const list = Array.isArray(items) ? items : [];
  const p = normalizePrices(prices);
  let total = 0, priced = 0, missing = 0;
  for (const item of list) {
    const name = item && typeof item === 'object' ? item.name : item;
    const price = p[priceKey(name)];
    if (price > 0) {
      total += price * packCount(item);
      priced++;
    } else {
      missing++;
    }
  }
  return { total: Math.round(total * 100) / 100, priced, missing, count: list.length };
}

export function formatEstimate(total) {
  const n = +total;
  if (!Number.isFinite(n) || n <= 0) return '$0';
  return '$' + Math.round(n);
}
