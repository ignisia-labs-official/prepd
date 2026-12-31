import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { findMakeable } from '../cookNow.js';

const make = (id, name, ingredients) => ({ id, name, servings: 2, ingredients });

test('splits saved recipes into makeable and missing, with shortage quantities', () => {
  const recipes = [
    make(1, 'Tomato pasta', [
      { name: 'Pasta', qty: 200, unit: 'g' },
      { name: 'Tomato', qty: 2, unit: 'pcs' }
    ]),
    make(2, 'Carrot soup', [
      { name: 'Carrot', qty: 3, unit: 'pcs' },
      { name: 'Cream', qty: 100, unit: 'ml' }
    ])
  ];
  const pantry = [
    { name: 'pasta', qty: 300, unit: 'g' },
    { name: 'tomatoes', qty: 2, unit: 'pcs' },
    { name: 'carrots', qty: 1, unit: 'pcs' },
    { name: 'cream', qty: 200, unit: 'ml' }
  ];
  const { canMake, needMore } = findMakeable(recipes, pantry, {
    norm: n => String(n || '').toLowerCase().replace(/es$/, '').replace(/s$/, ''),
    staple: i => /^water$/.test(String(i?.name || '').toLowerCase())
  });
  assert.deepEqual(canMake.map(x => x.recipe.name), ['Tomato pasta']);
  assert.deepEqual(canMake[0].missing, []);
  assert.deepEqual(needMore.map(x => x.recipe.name), ['Carrot soup']);
  assert.deepEqual(needMore[0].missing, [{ name: 'Carrot', qty: 2, unit: 'pcs' }]);
});

test('default helpers convert mass, volume and count units', () => {
  const recipes = [
    make(1, 'Flour bowl', [{ name: 'flour', qty: 1, unit: 'kg' }]),
    make(2, 'Milk cup', [{ name: 'milk', qty: 1, unit: 'l' }]),
    make(3, 'Onion', [{ name: 'onion', qty: 1, unit: 'pcs' }])
  ];
  const { canMake, needMore } = findMakeable(recipes, [
    { name: 'flour', qty: 1000, unit: 'g' },
    { name: 'milk', qty: 1000, unit: 'ml' },
    { name: 'onion', qty: 1, unit: 'pcs' }
  ]);
  assert.deepEqual(canMake.map(x => x.recipe.name), ['Flour bowl', 'Milk cup', 'Onion']);
  assert.equal(needMore.length, 0);
});

test('reports missing quantity converted into the ingredient unit', () => {
  const recipes = [make(1, 'Bread', [{ name: 'flour', qty: 1, unit: 'kg' }])];
  const { canMake, needMore } = findMakeable(recipes, [{ name: 'flour', qty: 500, unit: 'g' }]);
  assert.equal(canMake.length, 0);
  assert.deepEqual(needMore[0].missing, [{ name: 'flour', qty: 0.5, unit: 'kg' }]);
});

test('custom convert helper is used for pantry and ingredients', () => {
  const calls = [];
  const recipes = [make(1, 'Curry', [{ name: 'base', qty: 2, unit: 'cups' }])];
  const helpers = {
    norm: n => String(n).trim().toLowerCase(),
    staple: () => false,
    convert: (qty, from, to, name) => {
      calls.push([qty, from, to, name]);
      if (from === 'jar' && to === 'cups') return qty * 4;
      if (from === 'cups' && to === 'cups') return qty;
      return null;
    }
  };
  const { canMake, needMore } = findMakeable(recipes, [{ name: 'base', qty: 0.5, unit: 'jar' }], helpers);
  assert.equal(canMake.length, 1);
  assert.equal(needMore.length, 0);
  assert.ok(calls.some(c => c[0] === 0.5 && c[1] === 'jar' && c[2] === 'cups'));
});

test('aggregates repeated ingredients without double-counting pantry stock', () => {
  const recipes = [
    make(1, 'Double flour', [
      { name: 'Flour', qty: 1, unit: 'cup' },
      { name: 'flour', qty: 1, unit: 'cup' }
    ]),
    make(2, 'Split flour', [
      { name: 'flour', qty: 500, unit: 'g' },
      { name: 'Flour', qty: 1, unit: 'kg' }
    ])
  ];
  const pantry = [
    { name: 'flour', qty: 1.5, unit: 'cup' },
    { name: 'FLOUR', qty: 500, unit: 'g' },
    { name: 'flour', qty: 1, unit: 'kg' }
  ];
  const { canMake, needMore } = findMakeable(recipes, pantry);
  assert.deepEqual(canMake.map(x => x.recipe.name), ['Split flour']);
  assert.deepEqual(needMore.map(x => x.recipe.name), ['Double flour']);
  assert.deepEqual(needMore[0].missing, [{ name: 'Flour', qty: 0.5, unit: 'cup' }]);
});

test('aggregates multiple pantry rows and respects the tolerance', () => {
  const recipes = [make(1, 'Rice', [{ name: 'rice', qty: 100, unit: 'g' }])];
  let res = findMakeable(recipes, [
    { name: 'rice', qty: 60, unit: 'g' },
    { name: 'rice', qty: 40, unit: 'g' }
  ]);
  assert.equal(res.canMake.length, 1);
  // 99.6 g is within the default 0.5 tolerance.
  res = findMakeable(recipes, [{ name: 'rice', qty: 99.6, unit: 'g' }]);
  assert.equal(res.canMake.length, 1);
  // A custom tighter tolerance treats it as missing.
  res = findMakeable(recipes, [{ name: 'rice', qty: 99.6, unit: 'g' }], { tolerance: 0 });
  assert.equal(res.canMake.length, 0);
  assert.deepEqual(res.needMore[0].missing, [{ name: 'rice', qty: 0.4, unit: 'g' }]);
});

test('ignores staples, taste items and non-positive pantry rows', () => {
  const recipes = [
    make(1, 'Rice plate', [
      { name: 'rice', qty: 100, unit: 'g' },
      { name: 'water', qty: 2, unit: 'cup' },
      { name: 'salt', qty: 1, unit: 'tsp', taste: true },
      { name: 'ice', qty: 1, unit: 'cup' },
      { name: 'oil', qty: 1, unit: 'tbsp', staple: true }
    ]),
    make(2, 'Empty pantry meal', [{ name: 'beans', qty: 100, unit: 'g' }])
  ];
  const { canMake, needMore } = findMakeable(recipes, [
    { name: 'rice', qty: 100, unit: 'g' },
    { name: 'rice', qty: 0, unit: 'g' },
    { name: 'rice', qty: -5, unit: 'g' }
  ]);
  assert.deepEqual(canMake.map(x => x.recipe.name), ['Rice plate']);
  assert.deepEqual(needMore.map(x => x.recipe.name), ['Empty pantry meal']);
  // Zero-quantity rows do not add stock.
  const empty = findMakeable([recipes[0]], [{ name: 'rice', qty: 0, unit: 'g' }, { name: 'rice', qty: -5, unit: 'g' }]);
  assert.equal(empty.canMake.length, 0);
  assert.deepEqual(empty.needMore[0].missing, [{ name: 'rice', qty: 100, unit: 'g' }]);
});

test('skips recipes with no non-staple ingredients and handles bad ingredient arrays', () => {
  const recipes = [
    make(1, 'Water only', [{ name: 'water', qty: 1, unit: 'cup' }]),
    make(2, 'Nothing', []),
    { id: 3, name: 'Broken' },
    make(4, 'Toast', [{ name: 'bread', qty: 1, unit: 'pcs' }])
  ];
  const { canMake, needMore } = findMakeable(recipes, [{ name: 'bread', qty: 1, unit: 'pcs' }]);
  assert.deepEqual(canMake.map(x => x.recipe.name), ['Toast']);
  assert.equal(needMore.length, 0);
});

test('sorts both result lists by recipe name', () => {
  const recipes = [
    make(1, 'zucchini bowl', [{ name: 'zucchini', qty: 1, unit: 'pcs' }]),
    make(2, 'Apple pie', [{ name: 'apple', qty: 1, unit: 'pcs' }]),
    make(3, 'Banana bread', [{ name: 'banana', qty: 1, unit: 'pcs' }])
  ];
  const enough = findMakeable(recipes, [{ name: 'zucchini', qty: 1, unit: 'pcs' }, { name: 'apple', qty: 1, unit: 'pcs' }, { name: 'banana', qty: 1, unit: 'pcs' }]);
  assert.deepEqual(enough.canMake.map(x => x.recipe.name), ['Apple pie', 'Banana bread', 'zucchini bowl']);
  const none = findMakeable(recipes, []);
  assert.deepEqual(none.needMore.map(x => x.recipe.name), ['Apple pie', 'Banana bread', 'zucchini bowl']);
});

test('missing quantities are rounded to two decimals and never below 0.01', () => {
  const recipes = [make(1, 'Tiny need', [{ name: 'spice', qty: 0.004, unit: 'g' }])];
  const res = findMakeable(recipes, [], { tolerance: 0 });
  assert.deepEqual(res.needMore[0].missing, [{ name: 'spice', qty: 0.01, unit: 'g' }]);
});

test('module stays pure and does not import the database', () => {
  const src = readFileSync(new URL('../cookNow.js', import.meta.url), 'utf8');
  assert.ok(!/from\s+['"]\.\/db\.js['"]/.test(src));
  assert.ok(!/from\s+['"]\.\/inventoryEngine\.js['"]/.test(src));
});

test('pantry items with extra words match the base ingredient (partial matches)', () => {
  const breast = make(1, 'Chicken curry', [{ name: 'Chicken breast', qty: 500, unit: 'g' }]);
  let res = findMakeable([breast], [{ name: 'Chicken', qty: 300, unit: 'g' }]);
  assert.equal(res.canMake.length, 0);
  assert.deepEqual(res.needMore[0].missing, [{ name: 'Chicken breast', qty: 200, unit: 'g' }], 'the gap is what you do not own yet');
  res = findMakeable([breast], [{ name: 'Chicken', qty: 500, unit: 'g' }]);
  assert.deepEqual(res.canMake.map(x => x.recipe.name), ['Chicken curry']);
  assert.equal(res.needMore.length, 0);

  const rice = make(2, 'Rice bowl', [{ name: 'rice', qty: 250, unit: 'g' }]);
  res = findMakeable([rice], [{ name: 'Basmati rice', qty: 300, unit: 'g' }]);
  assert.deepEqual(res.canMake.map(x => x.recipe.name), ['Rice bowl']);

  const oil = make(3, 'Dressing', [{ name: 'olive oil', qty: 30, unit: 'ml' }]);
  res = findMakeable([oil], [{ name: 'Oil', qty: 100, unit: 'ml' }]);
  assert.equal(res.canMake.length, 1);

  const pepper = make(4, 'Pepper chicken', [{ name: 'Black pepper', qty: 2, unit: 'g' }]);
  res = findMakeable([pepper], [{ name: 'Pepper', qty: 20, unit: 'g' }]);
  assert.equal(res.canMake.length, 1);

  const veg = make(5, 'Mixed sabzi', [{ name: 'Mixed vegetables', qty: 200, unit: 'g' }]);
  res = findMakeable([veg], [{ name: 'Vegetables', qty: 300, unit: 'g' }]);
  assert.equal(res.canMake.length, 1);
});

test('partial matches never cover a different product', () => {
  const milk = make(1, 'Milk drink', [{ name: 'Milk', qty: 200, unit: 'ml' }]);
  assert.equal(findMakeable([milk], [{ name: 'Coconut milk', qty: 400, unit: 'ml' }]).canMake.length, 0);
  const rice = make(2, 'Rice plate', [{ name: 'Rice', qty: 100, unit: 'g' }]);
  assert.equal(findMakeable([rice], [{ name: 'Rice flour', qty: 500, unit: 'g' }]).canMake.length, 0);
  const flour = make(3, 'Flatbread', [{ name: 'Flour', qty: 100, unit: 'g' }]);
  assert.equal(findMakeable([flour], [{ name: 'Rice flour', qty: 500, unit: 'g' }]).canMake.length, 0);
  const butter = make(4, 'Toast', [{ name: 'Butter', qty: 20, unit: 'g' }]);
  assert.equal(findMakeable([butter], [{ name: 'Peanut butter', qty: 200, unit: 'g' }]).canMake.length, 0);
  const garlic = make(5, 'Garlic bread', [{ name: 'Garlic', qty: 10, unit: 'g' }]);
  assert.equal(findMakeable([garlic], [{ name: 'Garlic powder', qty: 100, unit: 'g' }]).canMake.length, 0);
  const chicken = make(6, 'Chicken soup', [{ name: 'Chicken', qty: 200, unit: 'g' }]);
  assert.equal(findMakeable([chicken], [{ name: 'Chicken stock', qty: 500, unit: 'ml' }]).canMake.length, 0);
  const lemon = make(7, 'Lemonade', [{ name: 'Lemon juice', qty: 50, unit: 'ml' }]);
  assert.equal(findMakeable([lemon], [{ name: 'Lemon', qty: 200, unit: 'g' }]).canMake.length, 0);
});

test('close single-word typos match when the word is long enough', () => {
  const paneer = make(1, 'Palak paneer', [{ name: 'paneer', qty: 150, unit: 'g' }]);
  assert.equal(findMakeable([paneer], [{ name: 'paner', qty: 200, unit: 'g' }]).canMake.length, 1);
  const cheddar = make(2, 'Cheese toast', [{ name: 'cheddar', qty: 100, unit: 'g' }]);
  assert.equal(findMakeable([cheddar], [{ name: 'chedder', qty: 100, unit: 'g' }]).canMake.length, 1);
  // Short words and different first letters are not fuzzy-matched.
  const peas = make(3, 'Peas', [{ name: 'peas', qty: 100, unit: 'g' }]);
  assert.equal(findMakeable([peas], [{ name: 'pear', qty: 100, unit: 'g' }]).canMake.length, 0);
  const cumin = make(4, 'Dal', [{ name: 'cumin', qty: 5, unit: 'g' }]);
  assert.equal(findMakeable([cumin], [{ name: 'sumin', qty: 100, unit: 'g' }]).canMake.length, 0);
});

test('partial matching subtracts the stock you own and keeps the skip-what-you-own rule', () => {
  const recipes = [make(1, 'Chicken wrap', [
    { name: 'Chicken breast', qty: 400, unit: 'g' },
    { name: 'Plain flour', qty: 100, unit: 'g' },
    { name: 'Water', qty: 1, unit: 'cup' }
  ])];
  const pantry = [
    { name: 'Chicken', qty: 150, unit: 'g' },
    { name: 'Chicken breast', qty: 100, unit: 'g' },
    { name: 'Flour', qty: 200, unit: 'g' }
  ];
  const { canMake, needMore } = findMakeable(recipes, pantry);
  assert.equal(canMake.length, 0);
  assert.equal(needMore.length, 1);
  const missing = needMore[0].missing;
  assert.equal(missing.length, 1, 'only the truly short ingredient is listed');
  assert.equal(missing[0].name, 'Chicken breast');
  assert.equal(missing[0].unit, 'g');
  assert.ok(Math.abs(missing[0].qty - 150) < 1e-6, `expected 150 g gap, got ${missing[0].qty}`);
  assert.ok(!missing.some(m => /water/i.test(m.name)), 'water is still skipped');
});

test('a derived product never covers the base ingredient (regression)', () => {
  const blocked = [
    ['Milk', 200, 'ml', 'Milk chocolate', 300, 'g'],
    ['Egg', 2, 'pcs', 'Egg noodles', 250, 'g'],
    ['Coconut', 50, 'g', 'Coconut oil', 500, 'ml'],
    ['Olive', 50, 'g', 'Olive oil', 500, 'ml'],
    ['Ginger', 20, 'g', 'Ginger tea', 200, 'ml'],
    ['Tomato', 300, 'g', 'Tomato soup', 500, 'g'],
    ['Rice', 200, 'g', 'Rice noodles', 500, 'g'],
    ['Rice', 200, 'g', 'Rice paper', 100, 'g'],
    ['Onion', 100, 'g', 'Onion rings', 200, 'g'],
    ['Chicken', 500, 'g', 'Chicken curry', 400, 'g'],
    ['Lemon', 2, 'pcs', 'Lemon cake', 300, 'g'],
    ['Coffee', 10, 'g', 'Coffee granules', 200, 'g'],
    ['Almond', 50, 'g', 'Almond bread', 400, 'g']
  ];
  for (const [need, qty, unit, have, hqty, hunit] of blocked) {
    const res = findMakeable([make(1, 'Dish', [{ name: need, qty, unit }])], [{ name: have, qty: hqty, unit: hunit }]);
    assert.equal(res.canMake.length, 0, `${have} must not cover ${need}`);
    assert.equal(res.needMore.length, 1, `${need} stays missing when only ${have} is owned`);
    assert.equal(res.needMore[0].missing[0].qty, qty, `${have} adds no stock toward ${need}`);
  }
  // Sensible partial matches keep working.
  const allowed = [
    ['Chicken breast', 500, 'g', 'Chicken', 500, 'g'],
    ['Rice', 250, 'g', 'Basmati rice', 300, 'g'],
    ['olive oil', 30, 'ml', 'Oil', 100, 'ml'],
    ['Black pepper', 2, 'g', 'Pepper', 20, 'g'],
    ['Mixed vegetables', 200, 'g', 'Vegetables', 300, 'g'],
    ['Coriander leaves', 20, 'g', 'Coriander', 50, 'g']
  ];
  for (const [need, qty, unit, have, hqty, hunit] of allowed) {
    const res = findMakeable([make(1, 'Dish', [{ name: need, qty, unit }])], [{ name: have, qty: hqty, unit: hunit }]);
    assert.equal(res.canMake.length, 1, `${have} should cover ${need}`);
    assert.equal(res.needMore.length, 0);
  }
});
