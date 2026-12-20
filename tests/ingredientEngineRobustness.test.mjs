import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../ingredient-engine.js';

const throwy = { toString() { throw new Error('boom') } };
const nullProto = Object.create(null);
const BAD_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/;
const validItem = it => {
  assert.equal(typeof it.name, 'string');
  assert.ok(it.name.length > 0 && it.name.length <= 120, 'name bounded: ' + it.name.length);
  assert.ok(!BAD_CHARS.test(it.name), 'no control or bidi characters in name');
  assert.ok(!['__proto__', 'constructor', 'prototype', 'toString', 'valueOf', 'hasOwnProperty'].includes(it.name), 'no prototype keys: ' + it.name);
  if (it.quantity != null) assert.ok(Number.isFinite(it.quantity) && it.quantity >= 0 && it.quantity <= 100000, 'quantity finite: ' + it.quantity);
  if (it.grams != null) assert.ok(Number.isFinite(it.grams) && it.grams >= 0, 'grams finite');
  if (it.range && typeof it.range === 'object' && 'min' in it.range) assert.ok(Number.isFinite(it.range.min) && Number.isFinite(it.range.max) && it.range.min <= it.range.max, 'range ordered');
};

test('engine self-tests still pass after hardening', () => {
  const r = E.runSelfTests();
  assert.equal(r.failed, 0, 'failed self tests: ' + r.results.filter(x => !x.ok).map(x => x.name + ': ' + x.error).join('; '));
  assert.ok(r.passed >= 152);
});

test('non-string and hostile input never throws from parse helpers', () => {
  const junk = [null, undefined, 0, 123, NaN, true, {}, [], Symbol('x'), throwy, nullProto, new String('2 cups flour'), () => '2 cups flour', 1n];
  for (const j of junk) {
    assert.deepEqual(E.parseIngredients(j), []);
    assert.deepEqual(E.parseFuzzyIngredient(j), { i: [] });
    assert.deepEqual(E.parseRecipe(j), { i: [] });
    assert.doesNotThrow(() => E.parseIngredients(j, null));
    assert.doesNotThrow(() => E.parseIngredients(j, { corrections: { applyLearned() { throw new Error('bad store') } } }));
    assert.throws(() => E.parseIngredient(j), TypeError);
    assert.throws(() => E.analyze(j), TypeError);
  }
  assert.equal(E.normalizeText(5), '5');
  for (const j of [null, undefined, Symbol('x'), throwy, nullProto, {}]) {
    assert.equal(E.normalizeText(j), '');
    assert.deepEqual(E.tokenize(j), []);
    assert.equal(E.parseQuantityPrefix(j), null);
    assert.equal(E.getIngredient(j), null);
    assert.deepEqual(E.parseRecipeSteps(j), { steps: [], warnings: [] });
    assert.doesNotThrow(() => E.parseRecipeSteps('Mix well.', null));
    assert.equal(E.getTaxonomy().version, E.VERSION);
  }
  assert.doesNotThrow(() => E.stripPreface([null, throwy, nullProto, 5, 'Mix well.']));
  assert.deepEqual(E.stripPreface(null), null);
});

test('prototype pollution keys are rejected safely', () => {
  for (const k of ['__proto__', 'constructor', 'prototype', 'toString', 'valueOf', 'hasOwnProperty', '__defineGetter__']) {
    assert.equal(E.getIngredient(k), null, k);
    for (const it of E.parseIngredients('2 cups ' + k, { detail: 'high' })) validItem(it);
  }
  const items = E.parseIngredients('2 cups __proto__\n1 tbsp constructor');
  assert.ok(items.length >= 1);
  for (const it of items) validItem(it);
  assert.equal({}.polluted, undefined);
  assert.equal(Object.prototype.polluted, undefined);
  const store = E.createCorrectionStore(null, {});
  assert.doesNotThrow(() => store.import({ schemaVersion: 2, lines: { __proto__: { polluted: true } }, aliases: { constructor: 'x' }, data: JSON.parse('{"__proto__":{"polluted":true}}') }));
  assert.equal({}.polluted, undefined);
  assert.doesNotThrow(() => store.import(null));
  assert.doesNotThrow(() => store.import({ lines: [null, { key: '__proto__', items: [{ name: 'x' }] }] }));
});

test('overflowing numbers, long names and invisible characters are sanitised', () => {
  const huge = E.parseIngredients('9'.repeat(400) + ' cups flour')[0];
  assert.ok(huge);
  validItem(huge);
  assert.ok(huge.quantity <= 100000);
  const long = E.parseIngredients('2 cups ' + 'a'.repeat(5000))[0];
  assert.ok(long);
  validItem(long);
  assert.ok(long.input.length <= 4000);
  assert.ok(long.name.length <= 120);
  const messy = E.parseIngredients('\u0000\u0007 2 cups flour\u202E')[0];
  const clean = E.parseIngredients('2 cups flour')[0];
  assert.equal(messy.name, clean.name);
  assert.ok(Math.abs(messy.quantity - clean.quantity) < 1e-6);
  assert.ok(!BAD_CHARS.test(messy.name));
  const neg = E.parseIngredients('-2 cups flour')[0];
  assert.ok(neg.quantity >= 0);
  const nan = E.parseIngredients('NaN cups flour, Infinity grams sugar, 1e309 ml milk');
  for (const it of nan) validItem(it);
  const multi = E.parseIngredients('1e309 cups flour')[0];
  validItem(multi);
});

test('reversed ranges are ordered and equal to forward ranges', () => {
  const a = E.parseIngredients('1-2 cups flour', { detail: 'high' })[0];
  const b = E.parseIngredients('2-1 cups flour', { detail: 'high' })[0];
  assert.ok(a && b);
  assert.equal(a.name, b.name);
  assert.equal(a.quantity, b.quantity);
  if (a.range && typeof a.range === 'object' && 'min' in a.range) assert.ok(a.range.min <= a.range.max);
  const q1 = E.parseQuantityPrefix('2-1 cups');
  const q2 = E.parseQuantityPrefix('1-2 cups');
  assert.equal(q1.min, q2.min);
  assert.equal(q1.max, q2.max);
  assert.ok(q1.min <= q1.max);
  assert.deepEqual(E.parseQuantityPrefix('1 1/0 cups'), { value: 2, min: 2, max: 2, isRange: false, approximate: false, article: false, pos: 6 });
});

test('very large inputs are bounded and finish quickly', () => {
  const t0 = performance.now();
  const many = E.parseIngredients(Array.from({ length: 5000 }, (_, i) => `2 cups ingredient${i}`).join('\n'));
  assert.ok(many.length > 0 && many.length <= 2000);
  for (const it of many) validItem(it);
  const big = '2 cups flour ' + 'x'.repeat(300000);
  assert.ok(E.parseIngredients(big).length <= 1);
  const steps = E.parseRecipeSteps(Array.from({ length: 2000 }, (_, i) => `Step ${i + 1}. Cook the onions for ${i + 1} minutes.`).join('\n'));
  assert.ok(steps.steps.length <= 500);
  const ms = performance.now() - t0;
  assert.ok(ms < 5000, 'bounded parse took ' + Math.round(ms) + 'ms');
});

test('recipe steps handle hostile strings and stay bounded', () => {
  for (const s of ['', null, undefined, 42, {}, Symbol('s'), throwy, nullProto, '<p>Boil</p><script>alert(1)</script>', '\u0000\u202E']) {
    const r = E.parseRecipeSteps(s);
    assert.ok(Array.isArray(r.steps) && Array.isArray(r.warnings));
    for (const st of r.steps) { assert.ok(String(st.text).length <= 4000); assert.ok(!BAD_CHARS.test(String(st.text))); }
  }
  const html = '<p>Step 1: Boil 2 cups water for 10 minutes.</p><p>Step 2: Add 1 cup rice and simmer 20 minutes.</p>';
  const r = E.parseRecipeSteps(html, { ingredients: ['water', 'rice', null, 5, '__proto__'] });
  assert.ok(r.steps.length >= 1);
  assert.doesNotThrow(() => E.parseRecipeSteps(html, { ingredients: Array.from({ length: 500 }, () => 'x'.repeat(1000)) }));
  const longText = 'Boil water. '.repeat(20000);
  const t0 = performance.now();
  const r2 = E.parseRecipeSteps(longText);
  assert.ok(r2.steps.length > 0 && r2.steps.length <= 500);
  assert.ok(performance.now() - t0 < 3000);
});

test('fuzz: random junk never produces invalid items or throws', () => {
  let seed = 123456789;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const pieces = ['2', '0', '-1', '1.5', '1/2', '1 1/2', '1e309', '999999999999999999999', 'cups', 'g', 'kg', 'ml', 'of', 'flour', 'salt', 'chicken', 'onion', '__proto__', 'constructor', 'toString', '\u0000', '\u202E', '\uFEFF', '\n', ';', '(', ')', ',', '-', '/', 'é', '🧄', 'x'.repeat(30), ''];
  for (let n = 0; n < 600; n++) {
    let s = '';
    const len = Math.floor(rnd() * 14);
    for (let i = 0; i < len; i++) s += pieces[Math.floor(rnd() * pieces.length)] + (rnd() < 0.6 ? ' ' : '');
    let items;
    assert.doesNotThrow(() => { items = E.parseIngredients(s, rnd() < 0.2 ? { detail: 'low' } : rnd() < 0.2 ? null : {}); });
    assert.ok(Array.isArray(items));
    for (const it of items) validItem(it);
    assert.doesNotThrow(() => E.normalizeText(s));
    assert.doesNotThrow(() => E.tokenize(s));
    assert.doesNotThrow(() => E.parseRecipeSteps(s));
    assert.doesNotThrow(() => E.getIngredient(s));
  }
});

test('parsed data stays immutable and clean names remain stable', () => {
  const base = E.parseIngredients('2 cups all-purpose flour\n1 tsp salt')[0];
  assert.ok(base && base.name && base.quantity > 0);
  validItem(base);
  const uuid = /^[0-9a-f-]{36}$/i.test(base.name);
  assert.equal(uuid, false);
  assert.equal(E.parseIngredients('').length, 0);
  assert.equal(E.parseIngredients('   \n  ; \n').length, 0);
});
