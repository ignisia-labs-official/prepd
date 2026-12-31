import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { computeYearReview, REVIEW_YEAR } from '../yearReview.js';
import { REVIEW_TEXT, reviewT } from '../yearReviewText.js';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');

const at = (y, m, d) => new Date(y, m - 1, d, 12).getTime();
const plan = (date, slot, recipeId, logged = 0) => ({ date, slot, recipeId, logged, portions: 1 });

test('year in review counts only stored 2026 rows and skips other years', () => {
  assert.equal(REVIEW_YEAR, new Date().getFullYear(), 'review year is the current year, not a hardcoded year');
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
  for (const k of ['Your {year} in Prepd', 'Your {year} at a glance', 'Nothing to show for {year} yet', 'Start cooking and your {next} review will have numbers in it.', 'My {year} in Prepd']) assert.ok(k in REVIEW_TEXT.en, k);
  assert.equal(reviewT('ar')('Share'), REVIEW_TEXT.ar.Share);
  assert.equal(reviewT('fr')('{n} meals marked eaten', { n: 3 }), REVIEW_TEXT.fr['{n} meals marked eaten'].replace('{n}', '3'));
  assert.equal(reviewT('es')('Share'), 'Compartir');
  assert.equal(reviewT('xx')('Share'), 'Share');
  assert.equal(reviewT('en')('Unknown label'), 'Unknown label');
});

test('review year defaults to the current year and ignores rows from other years', () => {
  const y = new Date().getFullYear();
  const r = computeYearReview({
    mealPlans: [
      plan(`${y}-03-02`, 'dinner', 1, 1),
      plan(`${y}-03-03`, 'lunch', 2, 0),
      plan(`${y - 1}-03-02`, 'dinner', 3, 1),
      plan(`${y + 1}-01-02`, 'dinner', 4, 1)
    ],
    groceryList: [
      { name: 'beans', checked: 1, doneAt: new Date(y, 2, 2, 12).getTime() },
      { name: 'old', checked: 1, doneAt: new Date(y - 1, 2, 2, 12).getTime() }
    ]
  });
  assert.equal(r.year, y);
  assert.equal(REVIEW_YEAR, y);
  const by = Object.fromEntries(r.stats.map(s => [s.id, s.value]));
  assert.deepEqual(by, { dinners: 1, eaten: 1, recipes: 1, grocery: 1 });
  assert.deepEqual(r.topMonth, { month: 3, meals: 1 });
});

test('review copy takes the year as a placeholder in all six languages', () => {
  const tr = reviewT('en');
  assert.equal(tr('Your {year} in Prepd', { year: 2031 }), 'Your 2031 in Prepd');
  assert.equal(tr('Your {year} at a glance', { year: 2031 }), 'Your 2031 at a glance');
  assert.equal(tr('Nothing to show for {year} yet', { year: 2031 }), 'Nothing to show for 2031 yet');
  assert.equal(tr('Start cooking and your {next} review will have numbers in it.', { next: 2032 }), 'Start cooking and your 2032 review will have numbers in it.');
  assert.equal(tr('My {year} in Prepd', { year: 2031 }), 'My 2031 in Prepd');
  assert.equal(reviewT('es')('Your {year} in Prepd', { year: 2031 }), 'Tu 2031 en Prepd');
  const keys = ['Your {year} in Prepd', 'Your {year} at a glance', 'Nothing to show for {year} yet', 'Start cooking and your {next} review will have numbers in it.', 'My {year} in Prepd'];
  for (const l of ['en', 'zh', 'hi', 'es', 'ar', 'fr']) {
    for (const k of keys) {
      assert.ok(Object.prototype.hasOwnProperty.call(REVIEW_TEXT[l], k), `${l} has ${k}`);
      const ph = k.includes('{next}') ? '{next}' : '{year}';
      assert.ok(REVIEW_TEXT[l][k].includes(ph), `${l} ${k} keeps ${ph}`);
    }
  }
  for (const l of ['zh', 'hi', 'es', 'ar', 'fr']) assert.notEqual(REVIEW_TEXT[l]['Your {year} in Prepd'], REVIEW_TEXT.en['Your {year} in Prepd'], `${l} keeps its own wording`);
});

test('review UI and share card build every year string from the data year, not a literal', async () => {
  const ui = read('yearReviewUi.js'), card = read('shareCard.js');
  assert.ok(!/2026|2027/.test(ui), 'review UI has no hardcoded year');
  assert.ok(!/2026|2027/.test(card), 'share card has no hardcoded year');
  assert.match(ui, /tr\('Your \{year\} in Prepd', \{ year: data\.year \}\)/);
  assert.match(ui, /tr\('Your \{year\} in Prepd', \{ year: REVIEW_YEAR \}\)/);
  assert.match(ui, /tr\('Nothing to show for \{year\} yet', \{ year: data\.year \}\)/);
  assert.match(ui, /tr\('Start cooking and your \{next\} review will have numbers in it\.', \{ next: data\.year \+ 1 \}\)/);
  assert.match(ui, /tr\('Your \{year\} at a glance', \{ year: data\.year \}\)/);
  assert.match(card, /tr\('My \{year\} in Prepd', \{ year: data\.year \}\)/);
  const { cardFileName, cardModel } = await import('../shareCard.js');
  assert.equal(cardFileName(2031), 'my-2031-in-prepd.png');
  assert.equal(cardFileName(REVIEW_YEAR), `my-${new Date().getFullYear()}-in-prepd.png`);
  const model = cardModel({ year: 2031, stats: [{ value: 3, label: 'Dinners planned' }], topMonth: null }, reviewT('en'), 'alex');
  assert.equal(model.title, 'My 2031 in Prepd');
  assert.deepEqual(model.stats, [{ value: '3', label: 'Dinners planned' }]);
});

test('year in review counts only real logged values as eaten', () => {
  const date = '2026-03-04';
  const r = computeYearReview({
    year: 2026,
    mealPlans: [
      { date, slot: 'lunch', recipeId: 10, logged: '0' },
      { date, slot: 'lunch', recipeId: 11, logged: 0 },
      { date, slot: 'lunch', recipeId: 12, logged: 1 },
      { date, slot: 'dinner', recipeId: 13, logged: true },
      { date, slot: 'dinner', recipeId: 14, logged: '1' }
    ]
  });
  assert.equal(r.stats.find(s => s.id === 'eaten').value, 3);
  assert.equal(r.stats.find(s => s.id === 'recipes').value, 3);
  const none = computeYearReview({ year: 2026, mealPlans: [{ date, slot: 'lunch', recipeId: 10, logged: '0' }] });
  assert.equal(none.stats.find(s => s.id === 'eaten'), undefined);
});
