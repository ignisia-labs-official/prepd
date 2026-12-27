import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { computeYearReview, REVIEW_YEAR } from '../yearReview.js';
import { REVIEW_TEXT, reviewT } from '../yearReviewText.js';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');

const at = (y, m, d) => new Date(y, m - 1, d, 12).getTime();
const plan = (date, slot, recipeId, logged = 0) => ({ date, slot, recipeId, logged, portions: 1 });

test('year in review counts only stored 2026 rows and skips other years', () => {
  assert.equal(REVIEW_YEAR, 2026);
  const r = computeYearReview({
    year: 2026,
    mealPlans: [
      plan('2026-01-04', 'dinner', 1, 1),
      plan('2026-01-05', 'dinner', 1, 1),
      plan('2026-02-10', 'dinner', 2, 1),
      plan('2026-02-11', 'lunch', 3, 1),
      plan('2026-02-12', 'breakfast', 4, 0),
      plan('2026-03-01', 'dinner', 5, 0),
      plan('2025-12-31', 'dinner', 6, 1),
      plan('2027-01-01', 'dinner', 7, 1)
    ],
    pantryItems: [{ name: 'rice' }, { name: 'milk' }, null],
    groceryList: [
      { name: 'beans', checked: 1, doneAt: at(2026, 5, 3) },
      { name: 'rice', checked: 1, doneAt: at(2026, 12, 20) },
      { name: 'old', checked: 1, doneAt: at(2025, 12, 31) },
      { name: 'open', checked: 0, doneAt: at(2026, 6, 1) },
      { name: 'nodate', checked: 1 }
    ],
    saver: { used: 9, tossed: 4 }
  });
  const by = Object.fromEntries(r.stats.map(s => [s.id, s.value]));
  assert.equal(r.hasData, true);
  assert.deepEqual(by, { dinners: 4, eaten: 4, recipes: 3, grocery: 2, used: 9, pantry: 2 });
  assert.deepEqual(r.topMonth, { month: 1, meals: 2 });
  assert.deepEqual(r.stats.map(s => s.id), ['dinners', 'eaten', 'recipes', 'grocery', 'used', 'pantry']);
});

test('year in review hides zero stats and reports an empty year when nothing is stored', () => {
  const empty = computeYearReview({ year: 2026, mealPlans: [plan('2025-06-01', 'dinner', 1, 1)], pantryItems: [], groceryList: [], saver: null });
  assert.equal(empty.hasData, false);
  assert.deepEqual(empty.stats, []);
  assert.equal(empty.topMonth, null);

  const some = computeYearReview({ year: 2026, mealPlans: [plan('2026-07-01', 'dinner', 1, 1)] });
  assert.equal(some.hasData, true);
  assert.deepEqual(some.stats.map(s => [s.id, s.value]), [['dinners', 1], ['eaten', 1], ['recipes', 1]]);
  assert.deepEqual(some.topMonth, { month: 7, meals: 1 });
});

test('year in review picks the earliest month on a tie and ignores bad stored values', () => {
  const r = computeYearReview({
    year: 2026,
    mealPlans: [
      plan('2026-09-01', 'dinner', 1, 1),
      plan('2026-04-01', 'dinner', 2, 1),
      plan('2026-04-02', 'dinner', 2, 1),
      plan('2026-09-02', 'dinner', 1, 1),
      { date: 'bad', slot: 'dinner', recipeId: 9, logged: 1 },
      { date: '2026-04-03', slot: 'dinner', recipeId: 2, logged: 1 },
      null
    ],
    saver: { used: -3 }
  });
  assert.deepEqual(r.topMonth, { month: 4, meals: 3 });
  assert.equal(r.stats.find(s => s.id === 'used'), undefined, 'negative or junk counters are not shown');
  assert.equal(r.stats.find(s => s.id === 'eaten').value, 5);
});

test('year in review is wired from boot and cached by the service worker without touching app.js', () => {
  assert.match(read('boot.js'), /import\('\.\/yearReviewUi\.js'\)/);
  const sw = read('sw.js');
  for (const f of ['yearReview.js', 'yearReviewUi.js', 'yearReviewText.js', 'shareCard.js']) assert.ok(sw.includes(`'${f}'`), `${f} cached`);
  const ui = read('yearReviewUi.js');
  assert.ok(!/\b(SELECT|INSERT|UPDATE|DELETE|CREATE TABLE)\b/i.test(ui), 'review UI has no SQL');
  assert.match(ui, /data-yir/);
});

test('year in review copy exists in all six languages and keeps its placeholders', () => {
  const langs = ['en', 'zh', 'hi', 'es', 'ar', 'fr'];
  const keys = Object.keys(REVIEW_TEXT.en).sort();
  for (const l of langs) {
    assert.deepEqual(Object.keys(REVIEW_TEXT[l]).sort(), keys, `${l} has the same keys`);
    for (const k of keys) {
      const v = REVIEW_TEXT[l][k];
      assert.ok(typeof v === 'string' && v.trim(), `${l} ${k} is filled`);
      for (const ph of k.match(/\{\w+\}/g) || []) assert.ok(v.includes(ph), `${l} ${k} keeps ${ph}`);
    }
  }
  for (const k of ['Share', 'Next', 'Back', 'Close', 'My 2026 in Prepd', 'Nothing to show for 2026 yet']) assert.ok(k in REVIEW_TEXT.en);
  assert.equal(reviewT('ar')('Share'), REVIEW_TEXT.ar.Share);
  assert.equal(reviewT('fr')('{n} meals marked eaten', { n: 3 }), REVIEW_TEXT.fr['{n} meals marked eaten'].replace('{n}', '3'));
  assert.equal(reviewT('es')('Share'), 'Compartir');
  assert.equal(reviewT('xx')('Share'), 'Share');
  assert.equal(reviewT('en')('Unknown label'), 'Unknown label');
});
