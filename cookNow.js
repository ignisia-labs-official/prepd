// cookNow.js
// Pure matching helpers for the "What can I cook now" sheet.
// No database imports: callers pass saved recipes and pantry rows.
// Needs are evaluated at 1x the saved recipe (servings scaling is not applied here).

const MASS = { g: 1, kg: 1000, oz: 28.349523125, lb: 453.59237 };
const VOLUME = { ml: 1, l: 1000, tsp: 4.92892159375, tbsp: 14.78676478125, cup: 236.5882365 };
const STAPLE_RE = /^(?:(?:tap|cold|hot|warm|boiling|filtered|cool|lukewarm|plain|running)\s+)?water$|^ice(?:\s+cubes?)?$/i;
// Tolerance is 0.5 base units (g / ml / pcs), scaled to the ingredient unit so 1 kg
// does not get a 0.5 kg tolerance.
const BASE_SCALE = { g: 1, kg: 1000, oz: 28.349523125, lb: 453.59237, ml: 1, l: 1000, tsp: 4.92892159375, tbsp: 14.78676478125, cup: 236.5882365, pcs: 1 };

const rawUnit = u => String(u ?? '').trim().toLowerCase() || 'g';
const defaultNorm = n => String(n ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
const defaultStaple = i => i?.staple === true || i?.taste === true || STAPLE_RE.test(String(i?.name ?? '').trim());

// Partial matches are allowed only when the extra word does not name a different product,
// so "basmati rice" covers "rice" but "coconut milk" never covers "milk".
const GUARD_WORDS = new Set(['flour', 'butter', 'milk', 'cream', 'cheese', 'powder', 'sauce', 'paste', 'juice', 'stock', 'broth',
  'extract', 'essence', 'seeds', 'sugar', 'syrup', 'vinegar', 'ketchup', 'puree', 'jam', 'spread', 'curd', 'yogurt',
  'rice', 'corn', 'almond', 'soy', 'oat', 'coconut', 'peanut', 'wheat', 'gram', 'potato', 'tapioca',
  'oil', 'chocolate', 'cocoa', 'noodles', 'noodle', 'pasta', 'macaroni', 'spaghetti', 'vermicelli', 'soup', 'bouillon', 'cube', 'cubes', 'gravy', 'curry', 'tea', 'coffee', 'chips', 'crisps', 'candy', 'sweets', 'cake', 'mix', 'dough', 'batter', 'bread', 'breadcrumbs', 'crumbs', 'flakes', 'seasoning', 'granules', 'paper', 'wrapper', 'wrappers', 'rings', 'sticks']);
// At most one insertion, deletion or substitution between two spellings.
function withinOneEdit(a, b) {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue }
    if (++edits > 1) return false;
    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else { i++; j++ }
  }
  if (i < a.length || j < b.length) edits++;
  return edits <= 1;
}
// Exact key, whole-word prefix/suffix ("chicken" covers "chicken breast", "basmati rice" covers "rice"),
// or a single-word typo ("paner" for "paneer").
function keysMatch(a, b) {
  if (a === b) return true;
  if (!a || !b) return false;
  const ta = a.split(' '), tb = b.split(' ');
  if (ta.length !== tb.length) {
    const short = ta.length < tb.length ? ta : tb;
    const long = ta.length < tb.length ? tb : ta;
    const isPrefix = short.every((t, i) => long[i] === t);
    const isSuffix = short.every((t, i) => long[long.length - short.length + i] === t);
    if (isPrefix || isSuffix) {
      const extra = isPrefix ? long.slice(short.length) : long.slice(0, long.length - short.length);
      if (!extra.some(t => GUARD_WORDS.has(t))) return true;
    }
    return false;
  }
  if (ta.length === 1 && tb.length === 1) {
    const x = ta[0], y = tb[0];
    if (x.length >= 5 && y.length >= 5 && x[0] === y[0] && withinOneEdit(x, y)) return true;
  }
  return false;
}

function defaultConvert(qty, from, to) {
  const q = Number(qty), f = rawUnit(from), t = rawUnit(to);
  if (!Number.isFinite(q)) return null;
  if (f === t) return q;
  if (Object.prototype.hasOwnProperty.call(MASS, f) && Object.prototype.hasOwnProperty.call(MASS, t)) return q * MASS[f] / MASS[t];
  if (Object.prototype.hasOwnProperty.call(VOLUME, f) && Object.prototype.hasOwnProperty.call(VOLUME, t)) return q * VOLUME[f] / VOLUME[t];
  return null;
}

const finitePositive = v => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : null };
const cleanMissingQty = n => Math.max(0.01, Math.round(n * 100) / 100);
const byRecipeName = (a, b) => String(a?.recipe?.name ?? '').localeCompare(String(b?.recipe?.name ?? ''), undefined, { sensitivity: 'base' });

function evaluateRecipe(recipe, pantryRows, { norm, staple, convert, tolerance }) {
  const src = Array.isArray(recipe?.ingredients) ? recipe.ingredients : [];
  const needs = new Map();
  for (const ing of src) {
    if (!ing || ing.staple === true || ing.taste === true) continue;
    if (staple(ing) === true) continue;
    const name = String(ing.name ?? '').trim();
    const key = norm(name);
    if (!name || !key) continue;
    const qty = finitePositive(ing.qty);
    if (qty === null) continue;
    const unit = rawUnit(ing.unit);
    const base = needs.get(key);
    if (!base) {
      needs.set(key, { key: norm(name), name, unit, qty });
      continue;
    }
    const converted = convert(qty, unit, base.unit, name);
    if (Number.isFinite(converted)) {
      base.qty += converted;
    } else {
      // Units cannot be converted with the supplied helper: keep this need separate.
      const alt = key + '\u0000' + unit;
      const row = needs.get(alt);
      if (row) row.qty += qty;
      else needs.set(alt, { key: norm(name), name, unit, qty });
    }
  }
  if (!needs.size) return null; // no non-staple ingredients to check

  const missing = [];
  for (const need of needs.values()) {
    let have = 0;
    for (const p of pantryRows) {
      if (!keysMatch(p.key, need.key)) continue;
      const converted = convert(p.qty, p.unit, need.unit, need.name);
      if (Number.isFinite(converted) && converted > 0) have += converted;
    }
    const tol = tolerance / (BASE_SCALE[need.unit] || 1);
    if (have + tol < need.qty - 1e-9) {
      missing.push({ name: need.name, qty: cleanMissingQty(need.qty - have), unit: need.unit });
    }
  }
  return { recipe, missing };
}

export function findMakeable(recipes, pantryItems, helpers = {}) {
  const h = helpers && typeof helpers === 'object' ? helpers : {};
  const norm = typeof h.norm === 'function' ? h.norm : defaultNorm;
  const staple = typeof h.staple === 'function' ? h.staple : defaultStaple;
  const convert = typeof h.convert === 'function' ? h.convert : defaultConvert;
  const tolerance = h.tolerance === undefined || h.tolerance === null ? 0.5 : Math.max(0, Number(h.tolerance) || 0);

  const pantryRows = [];
  for (const p of Array.isArray(pantryItems) ? pantryItems : []) {
    if (!p) continue;
    const qty = finitePositive(p.qty);
    if (qty === null) continue;
    const name = String(p.name ?? '').trim();
    const key = norm(name);
    if (!name || !key) continue;
    pantryRows.push({ key, name, qty, unit: rawUnit(p.unit) });
  }

  const canMake = [], needMore = [];
  for (const recipe of Array.isArray(recipes) ? recipes : []) {
    if (!recipe) continue;
    const result = evaluateRecipe(recipe, pantryRows, { norm, staple, convert, tolerance });
    if (!result) continue;
    if (result.missing.length) needMore.push(result);
    else canMake.push(result);
  }
  canMake.sort(byRecipeName);
  needMore.sort(byRecipeName);
  return { canMake, needMore };
}

export const __test = { defaultNorm, defaultStaple, defaultConvert, keysMatch };
