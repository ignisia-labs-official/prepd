import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { LANGS, byCode, dirOf, isRtl, setLang, catalogText } from '../i18n.js';
import { sizeText, groceryText } from '../inventoryEngine.js';

const dir = new URL('../lang/', import.meta.url);
const files = readdirSync(dir).filter(f => f.endsWith('.json')).sort();
const catalog = f => JSON.parse(readFileSync(new URL(f, dir), 'utf8')).ui;

test('exactly the six most spoken languages are offered, with Arabic set to RTL', () => {
  assert.deepEqual(LANGS.map(l => l.c), ['en', 'zh', 'hi', 'es', 'ar', 'fr']);
  assert.deepEqual(files, ['ar.json', 'en.json', 'es.json', 'fr.json', 'hi.json', 'zh.json']);
  for (const l of LANGS) assert.ok(byCode(l.c), l.c);
  assert.equal(byCode('it'), undefined);
  assert.equal(byCode('de'), undefined);
  assert.equal(isRtl('ar'), true);
  assert.equal(dirOf('ar'), 'rtl');
  assert.equal(isRtl('en'), false);
  assert.equal(dirOf('xx'), 'ltr');
});

test('every language has the same complete, non-empty UI catalog with matching placeholders', () => {
  const en = catalog('en.json');
  const keys = Object.keys(en);
  assert.ok(keys.length >= 90, 'catalog should cover core UI');
  const ph = s => [...String(s).matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join(',');
  for (const f of files) {
    const ui = catalog(f);
    assert.deepEqual(Object.keys(ui), keys, f + ' keys');
    for (const k of keys) {
      assert.equal(typeof ui[k], 'string', f + ' ' + k);
      assert.ok(ui[k].trim().length > 0, f + ' empty ' + k);
      assert.equal(ph(ui[k]), ph(k), f + ' placeholders ' + k);
    }
  }
});

test('English catalog values match their keys', () => {
  const en = catalog('en.json');
  for (const [k, v] of Object.entries(en)) assert.equal(v, k);
});

test('translation only maps the six supported languages to existing Opus models', () => {
  const src = readFileSync(new URL('../translate.js', import.meta.url), 'utf8');
  const block = src.match(/const O = \{([\s\S]*?)\};/)[1];
  const codes = [...block.matchAll(/([a-z]{2}): \['([^']+)'/g)].map(m => [m[1], m[2]]);
  assert.deepEqual(codes.map(c => c[0]).sort(), ['ar', 'es', 'fr', 'hi', 'zh']);
  for (const [, model] of codes) assert.match(model, /^Xenova\/opus-mt-en-[a-z]{2}$/);
  assert.ok(!src.includes('nllb-200'), 'large NLLB model removed');
});

test('piece units use singular for 1 and plural above 1 in all six languages', () => {
  const forms = {
    en: ['pc', 'pcs'], zh: ['个', '个'], hi: ['टुकड़ा', 'टुकड़े'],
    es: ['pieza', 'piezas'], ar: ['قطعة', 'قطع'], fr: ['pièce', 'pièces']
  };
  try {
    for (const [code, [one, many]] of Object.entries(forms)) {
      setLang(code);
      assert.equal(sizeText(1, 'pcs'), `1 ${one}`, code + ' singular');
      assert.equal(sizeText(2, 'pcs'), `2 ${many}`, code + ' plural');
      assert.equal(groceryText({ name: 'Item', qty: 1, unit: 'pcs' }).sub, `1 ${one}`, code + ' grocery singular');
    }
  } finally {
    setLang('en');
  }
  assert.equal(sizeText(1, 'pcs'), '1 pc');
  assert.equal(sizeText(1.5, 'pcs'), '1.5 pcs');
});

test('meals planned header comes from the six language catalogs, including Hindi and Arabic RTL', () => {
  const expected = {
    'en.json': ['1 meal planned', '14 meals planned'],
    'zh.json': ['已计划 1 餐', '已计划 14 餐'],
    'hi.json': ['1 भोजन नियोजित', '14 भोजन नियोजित'],
    'es.json': ['1 comida planificada', '14 comidas planificadas'],
    'ar.json': ['وجبة واحدة مخططة', '14 وجبات مخططة'],
    'fr.json': ['1 repas planifié', '14 repas planifiés']
  };
  for (const [f, [one, many]] of Object.entries(expected)) {
    const ui = catalog(f);
    assert.equal(typeof ui['1 meal planned'], 'string', f + ' singular key');
    assert.equal(typeof ui['{n} meals planned'], 'string', f + ' plural key');
    const json = JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
    assert.equal(catalogText(json, '1 meal planned'), one, f + ' singular header');
    assert.equal(catalogText(json, '14 meals planned'), many, f + ' plural header');
  }
  assert.match(catalog('hi.json')['{n} meals planned'], /[\u0900-\u097F]/);
  assert.match(catalog('ar.json')['{n} meals planned'], /[\u0600-\u06FF]/);
  assert.equal(isRtl('ar'), true);
  assert.equal(dirOf('ar'), 'rtl');
});
