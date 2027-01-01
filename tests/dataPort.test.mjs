import test from 'node:test';
import assert from 'node:assert/strict';
import {
  collectExportData, toText, toCSV, toICS, parseExport, applyImport, suggestedName, downloadFile
} from '../dataPort.js';

const sample = () => collectExportData({
  exportedAt: '2026-12-22T10:00:00.000Z',
  recipes: [
    { id: 1, name: 'Pasta, "red" sauce', servings: 2, text: '200 g pasta\n1 cup sauce; stirred', ingredients: [], steps: ['Boil pasta.', 'Add sauce, stir; serve.'] },
    { id: 2, name: 'Toast', servings: 1, text: '2 pcs bread', ingredients: [], steps: ['Toast.'] },
    { id: 3, name: 'Unused recipe', servings: 4, text: '1 cup nothing', ingredients: [], steps: [] }
  ],
  mealPlans: [
    { date: '2026-12-22', slot: 'dinner', recipeId: 1, portions: 2, logged: 0 },
    { date: '2026-12-23', slot: 'breakfast', recipeId: 2, portions: 1, logged: 1 },
    { date: '2026-12-24', slot: 'lunch', recipeId: 99, portions: 1, logged: 0 },
    { date: 'bad-date', slot: 'dinner', recipeId: 1, portions: 1, logged: 0 }
  ],
  pantryItems: [
    { name: 'Pasta', qty: 500, unit: 'g', capacity: 1000, category: 'dry goods', expiry: '2027-06-01', loc: 'pantry', bought: '2026-12-01' },
    { name: 'Milk', qty: 750, unit: 'ml', capacity: 1000, expiry: '', loc: 'fridge' },
    { name: 'Mystery', qty: 2, unit: 'pcs' },
    { name: '', qty: 1, unit: 'g' }
  ]
});

test('collectExportData includes only recipes referenced by valid meal plans', () => {
  const d = sample();
  assert.equal(d.version, 1);
  assert.equal(d.exportedAt, '2026-12-22T10:00:00.000Z');
  assert.equal(d.meals.length, 2);
  assert.deepEqual(d.meals[0], { date: '2026-12-22', slot: 'dinner', recipe: 'Pasta, "red" sauce', portions: 2, logged: 0 });
  assert.equal(d.meals[1].logged, 1);
  assert.deepEqual(d.recipes.map(r => r.name), ['Pasta, "red" sauce', 'Toast']);
  assert.ok(!d.recipes.some(r => r.name === 'Unused recipe'));
  assert.equal(d.pantry.length, 3);
  assert.equal(d.pantry[2].loc, 'pantry');
  assert.equal(d.pantry[2].capacity, 2);
});

test('text export is readable, includes the ownership copy and round-trips', () => {
  const d = sample();
  const text = toText(d);
  assert.match(text, /^Prepd export\nversion: 1\nexported: 2026-12-22T10:00:00\.000Z\nYour data is yours\./);
  assert.match(text, /\[meal plan\]/);
  assert.match(text, /\[recipes\]/);
  assert.match(text, /\[pantry\]/);
  const back = parseExport(text);
  assert.equal(back.version, 1);
  assert.deepEqual(back.meals, d.meals);
  assert.deepEqual(back.recipes, d.recipes);
  assert.deepEqual(back.pantry, d.pantry);
});

test('CSV export quotes commas, quotes and newlines and round-trips', () => {
  const d = sample();
  const csv = toCSV(d);
  assert.ok(csv.startsWith('record,date,slot,meal,portions,logged,name,qty,unit,capacity,category,expiry,location,bought,servings,ingredients,steps\r\n'));
  assert.ok(csv.includes('"Pasta, ""red"" sauce"'));
  const back = parseExport(csv);
  assert.deepEqual(back.meals, d.meals);
  assert.deepEqual(back.recipes, d.recipes);
  assert.deepEqual(back.pantry, d.pantry);
});

test('parseExport auto-detects text and CSV and rejects unrelated input', () => {
  const d = sample();
  assert.equal(parseExport(toText(d)).meals.length, 2);
  assert.equal(parseExport(toCSV(d)).pantry.length, 3);
  assert.throws(() => parseExport('hello world'), /Couldn’t read that file/);
  assert.throws(() => parseExport(''), /Couldn’t read that file/);
  assert.throws(() => parseExport('record,name\nfoo,bar\n'), /Couldn’t read that file/);
  // A minimal CSV export with only a header is still a valid empty export.
  const empty = parseExport('record,date,slot,meal\n');
  assert.deepEqual(empty.meals, []);
  assert.deepEqual(empty.pantry, []);
});

test('CSV parser handles embedded newlines, escaped quotes, CRLF and BOM', () => {
  const csv = '\uFEFFrecord,name,servings,ingredients,steps,qty,unit,capacity,category,expiry,location,bought\r\n' +
    'recipe,"Soup, ""hot""",4,"2 cups water\n1 pinch salt","Boil.\nServe.",,,,,,,\r\n' +
    'pantry,Water,,,,2,l,2,drinks,,fridge,2026-12-01\r\n';
  const d = parseExport(csv);
  assert.deepEqual(d.recipes, [{ name: 'Soup, "hot"', servings: 4, ingredients: '2 cups water\n1 pinch salt', steps: ['Boil.', 'Serve.'] }]);
  assert.deepEqual(d.pantry, [{ name: 'Water', qty: 2, unit: 'l', capacity: 2, category: 'drinks', expiry: '', loc: 'fridge', bought: '2026-12-01' }]);
});

test('ICS export has CRLF, all-day events, stable UIDs and escaped text', () => {
  const ics = toICS(sample());
  assert.ok(ics.endsWith('\r\n'));
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n'));
  assert.ok(ics.includes('PRODID:-//Prepd//Meal Plan//EN'));
  assert.ok(ics.includes('X-WR-CALNAME:Prepd meal plan'));
  assert.ok(ics.includes('DTSTART;VALUE=DATE:20261222'));
  assert.ok(ics.includes('DTEND;VALUE=DATE:20261223'));
  assert.ok(ics.includes('DTSTAMP:20261222T100000Z'));
  assert.ok(ics.includes('SUMMARY:Pasta\\, "red" sauce'));
  assert.ok(ics.includes('UID:prepd-20261222-dinner-pasta-red-sauce@prepd'));
  assert.ok(ics.includes('DESCRIPTION:Slot: Dinner'));
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 2);
  assert.equal((ics.match(/END:VEVENT/g) || []).length, 2);
  assert.equal(toICS(sample()), ics, 'stable output for the same data');
  // Semicolons, commas and backslashes are escaped in text fields.
  const d = { exportedAt: '2026-12-22T10:00:00.000Z', recipes: [], pantry: [], meals: [{ date: '2026-12-31', slot: 'lunch', recipe: 'A;B, C\\D', portions: 1, logged: 0 }] };
  const ev = toICS(d);
  assert.ok(ev.includes('SUMMARY:A\\;B\\, C\\\\D'));
  assert.ok(ev.includes('DTSTART;VALUE=DATE:20261231'));
  assert.ok(ev.includes('DTEND;VALUE=DATE:20270101'));
});

function fakeTable(rows = []) {
  let seq = rows.reduce((m, r) => Math.max(m, +r.id || 0), 0);
  return {
    rows,
    async toArray() { return rows.map(r => ({ ...r })); },
    async add(row) { const id = ++seq; rows.push({ ...row, id }); return id; },
    async put(row) { const i = rows.findIndex(r => r.id === row.id); if (i >= 0) rows[i] = { ...row }; else { rows.push({ ...row, id: row.id ?? ++seq }); } return row.id; },
    async bulkAdd(list) { for (const r of list) await this.add(r); },
    async bulkPut(list) { for (const r of list) await this.put(r); }
  };
}

test('applyImport restores recipes, meals and pantry, merges duplicates and is idempotent', async () => {
  const db = {
    recipes: fakeTable([{ id: 5, name: 'Toast', servings: 2, text: 'old', ingredients: [], steps: [] }]),
    mealPlans: fakeTable([{ id: 7, date: '2026-12-23', slot: 'breakfast', recipeId: 5, portions: 1, logged: 1 }]),
    pantryItems: fakeTable([{ id: 11, name: 'pasta', qty: 100, unit: 'g', capacity: 100, category: '', expiry: '', loc: 'pantry', bought: '' }])
  };
  const data = parseExport(toText(sample()));
  const first = await applyImport(db, data);
  assert.deepEqual(first, { recipes: 1, meals: 1, pantry: 3 });

  // Existing Toast recipe reused, existing meal skipped, existing pantry row updated in place.
  assert.equal(db.recipes.rows.length, 2);
  assert.equal(db.recipes.rows.find(r => r.id === 5).text, 'old');
  assert.equal(db.mealPlans.rows.length, 2);
  assert.equal(db.pantryItems.rows.find(r => r.id === 11).qty, 500);
  assert.equal(db.pantryItems.rows.filter(p => p.name.toLowerCase() === 'pasta').length, 1);
  assert.equal(db.mealPlans.rows.filter(p => p.date === '2026-12-22' && p.slot === 'dinner').length, 1);

  const second = await applyImport(db, data);
  assert.deepEqual(second, { recipes: 0, meals: 0, pantry: 0 });
  assert.equal(db.recipes.rows.length, 2);
  assert.equal(db.mealPlans.rows.length, 2);
  assert.equal(db.pantryItems.rows.length, 3);
});

test('applyImport hydrates imported recipe ingredients when a parser is supplied', async () => {
  const db = { recipes: fakeTable(), mealPlans: fakeTable(), pantryItems: fakeTable() };
  const data = { meals: [], recipes: [{ name: 'Soup', servings: 2, ingredients: '2 cups water\n1 pcs onion', steps: ['Boil'] }], pantry: [] };
  const seen = [];
  const r = await applyImport(db, data, { parse: async text => { seen.push(text); return [{ name: 'water', qty: 2, unit: 'cup' }, { name: 'onion', qty: 1, unit: 'pcs' }] } });
  assert.deepEqual(r, { recipes: 1, meals: 0, pantry: 0 });
  assert.deepEqual(seen, ['2 cups water\n1 pcs onion']);
  assert.equal(db.recipes.rows[0].text, '2 cups water\n1 pcs onion');
  assert.equal(db.recipes.rows[0].ingredients.length, 2);
  assert.equal(db.recipes.rows[0].ingredients[0].name, 'water');
  // A recipe that the parser cannot read is still imported with its original text.
  const db2 = { recipes: fakeTable(), mealPlans: fakeTable(), pantryItems: fakeTable() };
  await applyImport(db2, data, { parse: async () => { throw new Error('bad line') } });
  assert.equal(db2.recipes.rows[0].text, '2 cups water\n1 pcs onion');
  assert.deepEqual(db2.recipes.rows[0].ingredients, []);
});

test('applyImport creates a minimal recipe when a meal has no recipe row', async () => {
  const db = { recipes: fakeTable(), mealPlans: fakeTable(), pantryItems: fakeTable() };
  const data = { meals: [{ date: '2026-12-22', slot: 'dinner', recipe: 'Mystery stew', portions: 2, logged: 0 }], recipes: [], pantry: [] };
  const r = await applyImport(db, data);
  assert.deepEqual(r, { recipes: 1, meals: 1, pantry: 0 });
  assert.equal(db.recipes.rows[0].name, 'Mystery stew');
  assert.equal(db.mealPlans.rows[0].recipeId, db.recipes.rows[0].id);
});

test('parseExport sanitises values and drops invalid rows', () => {
  const d = parseExport([
    'Prepd export',
    'version: 1',
    'Your data is yours.',
    '[meal plan]',
    'date | slot | meal | portions | logged',
    '2026-12-22 | brunch | Eggs | 2 | yes',
    '2026-12-22 | lunch | Eggs | 99999 | 1',
    '[recipes]',
    'name | servings | ingredients | steps',
    'Eggs | 999 | 2 pcs eggs | Boil\\nPeel',
    '[pantry]',
    'name | qty | unit | capacity | category | expiry | location | bought',
    'Salt | -5 | buckets |  | spices | nope | garage | '
  ].join('\n'));
  assert.equal(d.meals.length, 1);
  assert.equal(d.meals[0].portions, 1000);
  assert.equal(d.meals[0].logged, 1);
  assert.equal(d.recipes[0].servings, 100);
  assert.deepEqual(d.recipes[0].steps, ['Boil', 'Peel']);
  assert.equal(d.pantry[0].qty, 0);
  assert.equal(d.pantry[0].unit, 'g');
  assert.equal(d.pantry[0].expiry, '');
  assert.equal(d.pantry[0].loc, 'pantry');
});

test('filename and download helpers are safe outside a browser', () => {
  assert.equal(suggestedName('text', '2026-12-22'), 'prepd-export-2026-12-22.txt');
  assert.equal(suggestedName('csv', '2026-12-22'), 'prepd-export-2026-12-22.csv');
  assert.equal(suggestedName('ics', '2026-12-22'), 'prepd-meals-2026-12-22.ics');
  assert.equal(suggestedName('ics', 'not-a-date'), 'prepd-meals-' + new Date().toISOString().slice(0, 10) + '.ics');
  assert.equal(downloadFile('x.txt', 'hi'), false);
});
