// yearReview.js
// Pure helpers for "Your {year} in Prepd". Only stored rows go in; only counts come out.
// Nothing here estimates, extrapolates or pads a number.
// The review year is the current calendar year on this device; it is never hardcoded.
export const REVIEW_YEAR = new Date().getFullYear();

const yearOfDate = v => { const s = String(v || ''); return /^\d{4}-\d{2}-\d{2}$/.test(s) ? +s.slice(0, 4) : null; };
const yearOfStamp = v => {
  const n = +v;
  if (!Number.isFinite(n) || n <= 0) return null;
  const d = new Date(n);
  return Number.isFinite(d.getTime()) ? d.getFullYear() : null;
};
const posInt = v => { const n = Math.floor(+v); return Number.isFinite(n) && n > 0 ? n : 0; };

// Counts for one calendar year (REVIEW_YEAR by default, the current year) from the rows saved on this device:
// - Dinners planned: that year's meal plan rows with slot "dinner"
// - Meals marked eaten: that year's meal plan rows with logged = 1 (any slot)
// - Recipes cooked: different recipeIds across those logged rows
// - Grocery items checked off: grocery rows still stored with checked = 1 and doneAt in that year
// - Items used up: the stored "Used" counter (settings key "saver", value.used)
// - Pantry items tracked: pantry rows saved right now
// - Cooked the most in: the month of that year with the most logged meals (earliest month wins a tie)
export function computeYearReview({ mealPlans = [], pantryItems = [], groceryList = [], saver = null, year = REVIEW_YEAR } = {}) {
  const plans = Array.isArray(mealPlans) ? mealPlans.filter(p => p && yearOfDate(p.date) === year) : [];
  const dinnersPlanned = plans.filter(p => p.slot === 'dinner').length;
  const eaten = plans.filter(p => p.logged === 1 || p.logged === true || p.logged === '1');
  const recipesCooked = new Set(eaten.map(p => p.recipeId).filter(id => id !== undefined && id !== null && id !== '')).size;
  const months = new Map();
  for (const p of eaten) {
    const mo = +String(p.date).slice(5, 7);
    if (mo >= 1 && mo <= 12) months.set(mo, (months.get(mo) || 0) + 1);
  }
  let topMonth = null;
  for (let mo = 1; mo <= 12; mo++) {
    if (months.has(mo) && (!topMonth || months.get(mo) > topMonth.meals)) topMonth = { month: mo, meals: months.get(mo) };
  }
  const pantryCount = Array.isArray(pantryItems) ? pantryItems.filter(Boolean).length : 0;
  const groceries = Array.isArray(groceryList) ? groceryList.filter(g => g && g.checked && yearOfStamp(g.doneAt) === year).length : 0;
  const usedUp = posInt(saver && typeof saver === 'object' ? saver.used : 0);
  const stats = [
    { id: 'dinners', value: dinnersPlanned, label: 'Dinners planned', sub: 'Dinner plans on your calendar' },
    { id: 'eaten', value: eaten.length, label: 'Meals marked eaten', sub: 'Meals you marked as eaten' },
    { id: 'recipes', value: recipesCooked, label: 'Recipes cooked', sub: 'Different recipes you cooked' },
    { id: 'grocery', value: groceries, label: 'Grocery items checked off', sub: 'Items checked off your grocery list' },
    { id: 'used', value: usedUp, label: 'Items used up', sub: 'Pantry items you marked used' },
    { id: 'pantry', value: pantryCount, label: 'Pantry items tracked', sub: 'Items in your pantry right now' }
  ].filter(s => s.value > 0);
  return { year, hasData: stats.length > 0, stats, topMonth: stats.length ? topMonth : null };
}
