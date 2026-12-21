import test from 'node:test';
import assert from 'node:assert/strict';
import * as diet from '../diet.js';
import { receiptLine } from '../receiptParser.js';
import { parseIngredients } from '../ingredientParser.js';
import { classifyFast } from '../foodcheck.js';
import { loadEngine } from '../engine.js';

const dietResult = (preset, text) => {
  diet.setDiet({ p: [preset], c: [], s: 0 });
  const r = diet.check(text);
  return !r ? 'safe' : r.maybe ? 'maybe' : 'flag';
};

test('diet safe labels only clear their own category and preset', () => {
  for (const s of ['1 cup vegetarian cheese', '1 cup lactose free milk', '1 cup gluten free cheese', '1 cup egg free milk']) {
    assert.equal(dietResult('vegan', s), 'flag', s);
  }
  assert.equal(dietResult('eggless', '2 vegetarian eggs'), 'flag');
  assert.equal(dietResult('vegetarian', '1 cup vegetarian fish'), 'flag');
  assert.equal(dietResult('vegan', '1 cup vegan cheese'), 'safe');
  assert.equal(dietResult('dairy_free', '1 cup lactose free milk'), 'safe');
  assert.equal(dietResult('gluten_free', '1 cup gluten free bread'), 'safe');
  assert.equal(dietResult('vegetarian', '1 tbsp gelatin-free yogurt'), 'safe');
  assert.equal(dietResult('vegetarian', '1 cup vegetable stock'), 'safe');
});

test('diet covers egg proteins and oyster mushrooms', () => {
  assert.equal(dietResult('eggless', '1 cup albumin'), 'flag');
  assert.equal(dietResult('eggless', '1 cup ovomucoid'), 'flag');
  assert.equal(dietResult('shellfish_free', '1 cup oyster mushrooms'), 'safe');
  assert.equal(dietResult('shellfish_free', '1 tbsp oyster sauce'), 'flag');
});

test('foodcheck separates non-food oils from groceries and keeps food phrases', async () => {
  await loadEngine();
  for (const s of ['hair oil', 'baby oil', 'essential oil', 'machine oil', 'coffee filters', 'napkins']) {
    assert.equal(classifyFast(s, new Set()).food, false, s);
  }
  for (const s of ['500 g pizza', 'brussels sprouts', 'filter coffee', 'pad thai noodles', 'cotton candy', 'olive oil', 'coconut oil']) {
    assert.equal(classifyFast(s, new Set()).food, true, s);
  }
});

test('receipt parser handles prices, fractions, thousands and item-like metadata', () => {
  assert.equal(receiptLine('Milk 500ml 45'), '500 ml milk');
  assert.equal(receiptLine('Paneer 1/2 kg 200.00'), '0.5 kg paneer');
  assert.equal(receiptLine('Ghee ¼ kg 300.00'), '0.25 kg ghee');
  assert.equal(receiptLine('Atta 1,000 g 55.00'), '1000 g atta');
  assert.equal(receiptLine('Date 500 g'), '500 g date');
  assert.equal(receiptLine('Tin Fish 200 g'), '200 g tin fish');
  assert.equal(receiptLine('Pan 500 g'), '500 g pan');
  assert.equal(receiptLine('7UP 750ml'), '750 ml 7up');
  assert.equal(receiptLine('Milk 500 ml MRP 45.00'), '500 ml milk');
  assert.equal(receiptLine('MRP Rs. 45.00'), null);
  assert.equal(receiptLine('Milk 500ml 2 45.00'), '1000 ml milk');
});

test('ingredient parser keeps small positive quantities', async () => {
  const saffron = await parseIngredients('0.04 g saffron');
  assert.equal(saffron[0].name, 'saffron');
  assert.equal(saffron[0].qty, 0.04);
  assert.equal(saffron[0].unit, 'g');
  const salt = await parseIngredients('1/8 tsp salt');
  assert.ok(salt[0].qty > 0 && salt[0].qty < 0.25, `expected a small amount, got ${salt[0].qty}`);
  const quarter = await parseIngredients('1/4 tsp salt');
  assert.equal(quarter[0].qty, 0.25);
});
