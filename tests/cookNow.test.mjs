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
