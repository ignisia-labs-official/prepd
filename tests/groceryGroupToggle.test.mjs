import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');

test('settings toggle groups the grocery list by section, defaults on and persists as a synced app setting', () => {
  const app = read('app.js');
  assert.match(app, /let GROUP_GROCERY = true;/);
  assert.match(app, /db\.appSettings\.get\('groceryGroup'\)/);
  assert.match(app, /GROUP_GROCERY = gg\?\.value !== false/);
  assert.match(app, /id="ggroup"/);
  assert.match(app, /Group grocery list by store section/);
  assert.match(app, /Show section headings like Produce, Dairy and Frozen\./);
  assert.match(app, /saveSet\('groceryGroup', GROUP_GROCERY\)/);
  assert.match(app, /GROUP_GROCERY\s*\?\s*groupBySection\(g, item => grocerySection\(item\)\)[\s\S]*?: g\.map\(row\)\.join\(''\)/);
  const g = app.slice(app.indexOf('async function renderGrocery()'), app.indexOf('async function healPantry()'));
  for (const part of ['costHtml', 'dsec', 'id="lsel"', 'data-new', "b.id === 'prices'", 'd.undo', 'd.clr', 'd.food', 'd.buy', 'd.x']) {
    assert.ok(g.includes(part), `grocery list keeps ${part} in both grouping modes`);
  }
});

test('grocery grouping label and description are translated into all six languages', () => {
  const label = 'Group grocery list by store section';
  const desc = 'Show section headings like Produce, Dairy and Frozen. Turn off to see items in plain list order.';
  const files = readdirSync(new URL('../lang/', import.meta.url)).filter(f => f.endsWith('.json')).sort();
  assert.deepEqual(files, ['ar.json', 'en.json', 'es.json', 'fr.json', 'hi.json', 'zh.json']);
  for (const f of files) {
    const ui = JSON.parse(read(f.includes('/') ? f : 'lang/' + f)).ui;
    assert.equal(typeof ui[label], 'string', f + ' label');
    assert.equal(typeof ui[desc], 'string', f + ' description');
    assert.ok(ui[label].trim() && ui[desc].trim(), f + ' non-empty');
  }
  assert.match(JSON.parse(read('lang/ar.json')).ui[label], /[\u0600-\u06FF]/);
  assert.match(JSON.parse(read('lang/hi.json')).ui[label], /[\u0900-\u097F]/);
  assert.match(JSON.parse(read('lang/zh.json')).ui[label], /[\u4E00-\u9FFF]/);
  assert.notEqual(JSON.parse(read('lang/es.json')).ui[label], label);
  assert.notEqual(JSON.parse(read('lang/fr.json')).ui[label], label);
});
