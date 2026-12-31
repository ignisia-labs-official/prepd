import test from 'node:test';
import assert from 'node:assert/strict';
import { shelf, stamp, left, status, addD, diffD, LOCS, loadShelf } from '../shelf.js';
import { db } from '../db.js';
import { packCount, estimateWeekly } from '../costEstimate.js';
import { grocerySection } from '../grocerySections.js';
import * as diet from '../diet.js';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

test('shelf handles null items and corrupt dates without NaN or Invalid Date', () => {
  assert.equal(status(null), 'ok');
  assert.equal(left(null), null);
  assert.equal(status({}), 'ok');
  assert.equal(left({}), null);
  for (const bad of ['not-a-date', '2026-13-45', '2026-02-31', '']) {
    assert.equal(left({ expiry: bad }), null, `left(${bad})`);
    assert.equal(status({ expiry: bad }), 'ok', `status(${bad})`);
  }
  assert.ok(Number.isNaN(diffD('not-a-date', '2026-01-01')));
  assert.ok(Number.isNaN(diffD('2026-02-31', '2026-01-01')));
  assert.equal(diffD('2026-01-02', '2026-01-01'), 1);
  const tomorrow = new Date(Date.now() + 864e5).toLocaleDateString('sv');
  assert.equal(status({ expiry: tomorrow }), 'soon');
});

test('stamp and addD reject invalid bought, expiry and place values', () => {
  const today = new Date().toLocaleDateString('sv');
  const s = stamp('Milk', { bought: 'bad-date', expiry: '2026-02-31', loc: 'garage' });
  assert.match(s.bought, DAY);
  assert.match(s.expiry, DAY);
  assert.equal(s.bought, today);
  assert.ok(LOCS.includes(s.loc));
  assert.ok(diffD(s.expiry, s.bought) > 0);
  const keep = stamp('Milk', { bought: '2026-01-10', expiry: '2026-01-14', loc: 'freezer' });
  assert.deepEqual(keep, { bought: '2026-01-10', loc: 'freezer', expiry: '2026-01-14' });
  assert.match(addD('bad', 5), DAY);
  assert.equal(addD('2026-01-10', 5), '2026-01-15');
  assert.match(addD('2026-02-31', 1), DAY);
  assert.equal(addD('2026-01-10', NaN), '2026-01-10');
});

test('corrupt learned shelf settings fall back to the built-in shelf life and place', async () => {
  const orig = db.appSettings.get;
  db.appSettings.get = async () => ({ value: { milk: { days: 'abc', loc: 'garage' }, eggs: { days: -4, loc: 'fridge' } } });
  try {
    await loadShelf();
    const milk = shelf('Milk');
    assert.ok(Number.isFinite(milk.days) && milk.days > 0, 'milk days is a number');
    assert.ok(LOCS.includes(milk.loc), 'milk place is known');
    const eggs = shelf('Eggs');
    assert.ok(Number.isFinite(eggs.days) && eggs.days > 0, 'eggs days is a number');
    assert.equal(eggs.loc, 'fridge');
    const learned = stamp('Milk', { bought: '2026-01-10' });
    assert.match(learned.expiry, DAY);
  } finally {
    db.appSettings.get = orig;
    await loadShelf().catch(() => {});
  }
});

test('cost estimate counts whole packs like the grocery list, with sane limits', () => {
  assert.equal(packCount({ pkg: { n: 'pack', size: 1000, unit: 'g' }, packs: 0.2 }), 1);
  assert.equal(packCount({ pkg: { n: 'pack' }, packs: 0 }), 1);
  assert.equal(packCount({ pkg: { n: 'pack' }, packs: -2 }), 1);
  assert.equal(packCount({ pkg: { n: 'pack' }, packs: 'abc' }), 1);
  assert.equal(packCount({ pkg: { n: 'pack' }, packs: 1e12 }), 10000);
  const est = estimateWeekly([{ name: 'Tomato puree', packs: 0.2, pkg: { n: 'pack', size: 1000, unit: 'g' } }], { 'tomato puree': 100 });
  assert.deepEqual(est, { total: 100, priced: 1, missing: 0, count: 1 });
});

test('grocery sections classify stocks, soups, plant butters, chips, flakes and tinned fish as dry goods', () => {
  for (const name of ['chicken stock', 'beef broth', 'fish stock', 'vegetable stock', 'chicken soup', 'tomato soup',
    'cocoa butter', 'sunflower butter', 'soy butter', 'potato chips', 'banana chips', 'chilli flakes',
    'canned tuna', 'tinned fish', 'tinned meat', 'canned chicken']) {
    assert.equal(grocerySection(name), 'dry', name);
  }
  for (const [name, expected] of [['tuna', 'meat'], ['chicken breast', 'meat'], ['butter', 'dairy'], ['potato', 'produce'],
    ['banana', 'produce'], ['butter beans', 'produce'], ['peanut butter', 'dry'], ['coconut milk', 'dry'], ['egg noodles', 'dry']]) {
    assert.equal(grocerySection(name), expected, name);
  }
});

test('diet flags the newly covered dairy, nut, gluten, pork and egg-risk terms', () => {
  const got = (text, preset) => { diet.setDiet({ p: [preset], c: [], s: 0 }); const r = diet.check(text); return !r ? 'safe' : r.maybe ? 'maybe' : 'flag' };
  assert.equal(got('1 cup khoya', 'vegan'), 'flag');
  assert.equal(got('1 cup mawa', 'dairy_free'), 'flag');
  assert.equal(got('1 cup khoa', 'dairy_free'), 'flag');
  assert.equal(got('1 cup kaju', 'nut_free'), 'flag');
  assert.equal(got('1 cup badam', 'nut_free'), 'flag');
  assert.equal(got('1 cup rigatoni', 'gluten_free'), 'flag');
  assert.equal(got('1 cup capellini', 'gluten_free'), 'flag');
  assert.equal(got('1 cup cous cous', 'gluten_free'), 'flag');
  assert.equal(got('1 cup pie crust', 'gluten_free'), 'flag');
  assert.equal(got('1 cup pierogi', 'gluten_free'), 'flag');
  assert.equal(got('1 cup empanada', 'gluten_free'), 'flag');
  assert.equal(got('1 cup samosa', 'gluten_free'), 'flag');
  assert.equal(got('1 cup spring roll wrappers', 'gluten_free'), 'flag');
  assert.equal(got('1 cup spam', 'vegan'), 'flag');
  assert.equal(got('1 cup spam', 'halal'), 'flag');
  assert.equal(got('1 cup spam', 'no_pork'), 'flag');
  assert.equal(got('1 cup mousse', 'eggless'), 'maybe');
  assert.equal(got('1 cup marshmallow fluff', 'eggless'), 'maybe');
  assert.equal(got('1 cup royal icing', 'eggless'), 'maybe');
  assert.equal(got('1 cup gulab jamun', 'dairy_free'), 'maybe');
  assert.equal(got('1 cup barfi', 'dairy_free'), 'maybe');
  // Existing behaviour keeps working: word stems such as buttered and creamy are still dairy.
  assert.equal(got('1 cup buttered toast', 'dairy_free'), 'flag');
  assert.equal(got('creamy tomato soup', 'dairy_free'), 'flag');
  assert.equal(got('1 cup butter beans', 'dairy_free'), 'safe');
  assert.equal(got('2 tbsp cocoa butter', 'dairy_free'), 'safe');
});
