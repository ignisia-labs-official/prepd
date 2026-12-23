import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../ingredient-engine.js';

test('M12: parenthesised metric amounts multiply by count', () => {
  const two = E.parseIngredient('2 (400 g) cans tomatoes');
  assert.equal(two.name, 'Tomato');
  assert.equal(two.quantity, 800);
  assert.equal(two.unit, 'g');
  assert.equal(E.parseIngredient('1 (400 g) can tomatoes').quantity, 400);
  const cups = E.parseIngredient('2 cups (240 ml) milk');
  assert.equal(cups.quantity, 480);
  assert.equal(cups.unit, 'ml');
  assert.equal(E.parseIngredient('1 cup (240 ml) milk').quantity, 240);
  const cans = E.parseIngredient('2 cans (400 g) tomatoes');
  assert.equal(cans.quantity, 800);
  // A parenthesis that restates the amount in another unit does not multiply it again.
  const restated = E.parseIngredient('400 g (14 oz) can tomatoes');
  assert.equal(restated.quantity, 400);
  assert.equal(restated.unit, 'g');
});

test('M13: apostrophe-insensitive, earlier matches and clean aliases', () => {
  const bird = E.parseIngredient("bird's eye chili");
  assert.equal(bird.name, "Bird's Eye Chili");
  assert.equal(bird.preparation, '');
  assert.equal(E.getIngredient('birds eye chilli').id, 'birds_eye_chili');
  assert.equal(E.parseIngredient('birds eye chilli').name, "Bird's Eye Chili");
  assert.equal(E.getIngredient('amaranth leaves').id, 'amaranth_leaves');
  assert.equal(E.getIngredient('platanos').id, 'plantain');
  assert.equal(E.getIngredient('platano').id, 'plantain');
  assert.equal(E.parseIngredient('salt with pepper').name, 'Salt');
  assert.equal(E.parseIngredient('2 tbsp butter with garlic').name, 'Butter');
  const gourd = E.parseIngredient('bottle gourd');
  assert.equal(gourd.name, 'Bottle Gourd');
  assert.ok(!/measure:bottle/.test(gourd.matchedBy));
  const wasabi = E.parseIngredient('1 wasabi');
  assert.equal(wasabi.grams, 50);
  assert.equal(wasabi.container.name, 'tube');
  assert.equal(E.getTaxonomy().containers.tube.size, 50);
  assert.equal(E.parseIngredient('25 g wasabi').container.name, 'tube');
});

test('L19: prototype-like words are safe in plurals and display text', () => {
  for (const key of ['constructor', 'toString', 'valueOf', '__proto__', 'hasOwnProperty']) {
    const item = E.parseIngredient('2 ' + key);
    assert.equal(typeof item.displayAmount, 'string');
    assert.ok(!/function|native code|\[object Object\]/.test(item.displayAmount), item.displayAmount);
  }
  assert.equal(E.parseIngredient('2 constructor').displayAmount, '2 constructors');
});

test('L28: taxonomy and ingredient lookup data are deeply frozen', () => {
  const tax = E.getTaxonomy();
  assert.ok(Object.isFrozen(tax.units[0]));
  assert.ok(Object.isFrozen(tax.units[0].aliases));
  assert.ok(Object.isFrozen(tax.fuzzyMeasures[0]));
  assert.ok(Object.isFrozen(tax.fuzzyMeasures[0].byCategory));
  assert.ok(Object.isFrozen(tax.containers));
  assert.ok(Object.isFrozen(tax.containers.tube));
  assert.ok(Object.isFrozen(tax.ingredients[0]));
  assert.ok(Object.isFrozen(tax.ingredients[0].aliases));
  assert.ok(Object.isFrozen(tax.ingredients[0].nutrition));
  const milk = E.getIngredient('milk');
  assert.ok(Object.isFrozen(milk));
  assert.throws(() => { tax.units[0].factor = 99; }, TypeError);
  assert.throws(() => { milk.aliases.push('x'); }, TypeError);
  assert.throws(() => { tax.containers.tube.size = 1; }, TypeError);
});

test('L29: correction store options and imported shapes are coerced', () => {
  const bad = E.createCorrectionStore(null, { limits: { lines: -3, aliases: Infinity, data: 'nope', items: 0 }, userId: { evil: true } });
  assert.deepEqual(bad.stats().capacity, { lines: 400, aliases: 800, data: 300, items: 40 });
  assert.equal(bad.stats().userId, null);
  const clamped = E.createCorrectionStore(null, { limits: { lines: '5', aliases: 2.9, data: 1e12, items: 3 } });
  assert.equal(clamped.stats().capacity.lines, 5);
  assert.equal(clamped.stats().capacity.aliases, 2);
  assert.equal(clamped.stats().capacity.data, 100000);
  assert.equal(clamped.stats().capacity.items, 3);
  assert.doesNotThrow(() => E.createCorrectionStore(null, null));
  assert.doesNotThrow(() => E.createCorrectionStore(null, 'junk'));
  assert.doesNotThrow(() => E.createCorrectionStore(null, { limits: 'junk' }));

  const store = E.createCorrectionStore();
  store.import({
    schemaVersion: 2,
    lines: {
      soap: [{ name: { evil: true }, qty: 1, unit: 'g' }, { name: 'Salt', qty: '2', unit: { bad: true } }],
      constructor: [{ name: 'constructor', qty: 1, unit: 'g' }],
    },
    aliases: [
      { from: '__proto__', to: 'x' },
      { from: 'salt', to: 'constructor' },
      { from: 'good', to: 'Salt', lines: ['a', 'b', 'c'], lastSeq: 5 },
    ],
    data: [
      { name: 'constructor', gramsPerPiece: 5 },
      { name: 'good', gramsPerPiece: { value: 5, votes: 2, lastSeq: 7 } },
    ],
  });
  const exp = store.export();
  assert.deepEqual(exp.aliases.map((a) => a.from), ['good']);
  assert.deepEqual(exp.data.map((d) => d.name), ['good']);
  const soap = exp.lines.find((l) => l.key === 'soap');
  assert.equal(soap.items.length, 1);
  assert.equal(soap.items[0].name, 'Salt');
  assert.equal(soap.items[0].qty, 2);
  assert.equal(soap.items[0].unit, 'g');
  assert.equal({}.polluted, undefined);
  assert.equal(Object.prototype.polluted, undefined);
  assert.doesNotThrow(() => store.import({ lines: 'junk', aliases: 42, data: { wrong: true } }));
  assert.equal(store.stats().lines, 0);
  assert.equal(store.stats().aliases, 0);
  assert.equal(store.stats().ingredients, 0);
});

test('L30: imports are sliced to their cap before insertion and keep the newest', () => {
  const store = E.createCorrectionStore(null, { limits: { lines: 3, aliases: 2, data: 2 } });
  const lines = Array.from({ length: 50 }, (_, i) => ({ key: 'line ' + i, items: [{ name: 'Salt ' + i, qty: 1, unit: 'g' }], votes: 2, lastSeq: i + 1 }));
  const aliases = Array.from({ length: 12 }, (_, i) => ({ from: 'from' + i, to: 'Salt', lines: ['a', 'b', 'c'], lastSeq: i + 100 }));
  const data = Array.from({ length: 12 }, (_, i) => ({ name: 'item' + i, gramsPerPiece: { value: 10 + i, votes: 2, lastSeq: i + 200 } }));
  store.import({ schemaVersion: 2, lines, aliases, data });
  const stats = store.stats();
  assert.equal(stats.lines, 3);
  assert.equal(stats.aliases, 2);
  assert.equal(stats.ingredients, 2);
  const exp = store.export();
  assert.deepEqual(exp.lines.map((l) => l.key).sort(), ['line 47', 'line 48', 'line 49']);
  assert.deepEqual(exp.aliases.map((a) => a.from).sort(), ['from10', 'from11']);
  assert.deepEqual(exp.data.map((d) => d.name).sort(), ['item10', 'item11']);
  assert.ok(exp.seq >= 211);
  store.recordCorrection({ line: 'fresh line', original: [], corrected: [{ name: 'Salt', qty: 1, unit: 'g' }] });
  const after = store.export().lines.map((l) => l.key);
  assert.equal(after.length, 3);
  assert.ok(after.includes('fresh line'));
  assert.ok(!after.includes('line 47'));
});
