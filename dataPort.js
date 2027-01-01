// dataPort.js – plain-text, CSV and iCalendar export/import for Prepd.
// Pure formatting and parsing helpers; only downloadFile touches the DOM (and is guarded).

export const UNITS = ['g', 'kg', 'oz', 'lb', 'ml', 'l', 'tsp', 'tbsp', 'cup', 'pcs'];
const UNIT_SET = new Set(UNITS);
const SLOTS = ['breakfast', 'lunch', 'dinner'];
const SLOT_SET = new Set(SLOTS);
const LOCS = ['fridge', 'freezer', 'pantry'];
const LOC_SET = new Set(LOCS);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const CSV_HEADER = ['record', 'date', 'slot', 'meal', 'portions', 'logged', 'name', 'qty', 'unit', 'capacity', 'category', 'expiry', 'location', 'bought', 'servings', 'ingredients', 'steps'];
const TEXT_HEADERS = {
  meals: ['date', 'slot', 'meal', 'portions', 'logged'],
  recipes: ['name', 'servings', 'ingredients', 'steps'],
  pantry: ['name', 'qty', 'unit', 'capacity', 'category', 'expiry', 'location', 'bought']
};

const BAD_READ = 'Couldn’t read that file. Choose a Prepd export as text or CSV.';
const TOO_BIG = 'That file is too large to import.';
// Import caps keep a huge or hostile file from freezing the tab.
const MAX_IMPORT_CHARS = 10000000;
const MAX_IMPORT_ROWS = 50000;
const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const str = (v, max = 20000) => (typeof v === 'string' ? v : v == null ? '' : String(v)).slice(0, max);
const oneLine = (v, max = 200) => str(v, max).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/\s+/g, ' ').trim();
const validDate = s => {
  if (typeof s !== 'string' || !DATE_RE.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};
const dateOr = (v, fallback = '') => validDate(v) ? v : fallback;
const num = (v, lo, hi, def) => {
  if (v === '' || v == null) return def;
  const n = typeof v === 'number' ? v : +v;
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : def;
};
const unitOr = (v, def = 'g') => UNIT_SET.has(String(v || '').toLowerCase()) ? String(v).toLowerCase() : def;
const locOr = v => LOC_SET.has(String(v || '').toLowerCase()) ? String(v).toLowerCase() : 'pantry';
const loggedOf = v => (v === true || v === 1 || v === '1' || /^(true|yes|y)$/i.test(String(v || ''))) ? 1 : 0;

function addDays(dateStr, n) {
  const d = new Date(dateStr + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function recipeText(r) {
  if (typeof r?.text === 'string' && r.text.trim()) return r.text.trim();
  const ings = Array.isArray(r?.ingredients) ? r.ingredients : [];
  return ings.map(i => {
    if (!i || typeof i !== 'object') return '';
    const q = Number.isFinite(+i.qty) ? +i.qty : '';
    return `${q} ${String(i.unit || '')} ${String(i.name || '')}`.replace(/\s+/g, ' ').trim();
  }).filter(Boolean).join('\n');
}

function recipeSteps(r) {
  const raw = Array.isArray(r?.steps) ? r.steps : Array.isArray(r?.instructions) ? r.instructions : [];
  return raw.map(s => oneLine(s, 2000)).filter(Boolean).slice(0, 200);
}

function cleanPantryRow(p) {
  const name = oneLine(p?.name, 200);
  if (!name) return null;
  const qty = num(p?.qty, 0, 1e9, 0);
  return {
    name,
    qty,
    unit: unitOr(p?.unit),
    capacity: num(p?.capacity, 0, 1e9, qty),
    category: oneLine(p?.category, 80),
    expiry: dateOr(p?.expiry, ''),
    loc: locOr(p?.loc),
    bought: dateOr(p?.bought, '')
  };
}

function cleanRecipeRow(r) {
  const name = oneLine(r?.name, 200);
  if (!name) return null;
  return {
    name,
    servings: Math.round(num(r?.servings, 1, 100, 1)),
    ingredients: str(r?.ingredients, 20000).replace(/\r\n?/g, '\n'),
    steps: (Array.isArray(r?.steps) ? r.steps : String(r?.steps || '').split(/\r?\n/))
      .map(s => oneLine(s, 2000)).filter(Boolean).slice(0, 200)
  };
}

function cleanMealRow(m, recipesByName) {
  const date = dateOr(m?.date, '');
  const slot = String(m?.slot || '').toLowerCase();
  const recipe = oneLine(m?.recipe, 200);
  if (!date || !SLOT_SET.has(slot) || !recipe) return null;
  if (recipesByName && !recipesByName.has(recipe.toLowerCase())) return null;
  return {
    date,
    slot,
    recipe,
    portions: Math.round(num(m?.portions, 0, 1000, 1) * 100) / 100,
    logged: loggedOf(m?.logged)
  };
}

function emptyData(exportedAt = new Date().toISOString()) {
  return { version: 1, exportedAt, meals: [], recipes: [], pantry: [] };
}

export function collectExportData({ recipes = [], mealPlans = [], pantryItems = [], exportedAt = new Date().toISOString() } = {}) {
  const recs = Array.isArray(recipes) ? recipes : [];
  const plans = Array.isArray(mealPlans) ? mealPlans : [];
  const pantry = Array.isArray(pantryItems) ? pantryItems : [];
  const exported = Number.isNaN(Date.parse(exportedAt)) ? new Date().toISOString() : new Date(exportedAt).toISOString();
  const byId = new Map();
  for (const r of recs) {
    if (!r || typeof r !== 'object' || r.id == null) continue;
    byId.set(String(r.id), r);
  }
  const used = new Map(), meals = [];
  for (const p of plans) {
    if (!p || typeof p !== 'object') continue;
    const date = dateOr(p.date, '');
    const slot = String(p.slot || '').toLowerCase();
    const r = byId.get(String(p.recipeId));
    if (!date || !SLOT_SET.has(slot) || !r) continue;
    const name = oneLine(r.name, 200);
    if (!name) continue;
    if (!used.has(String(r.id))) used.set(String(r.id), r);
    meals.push({
      date,
      slot,
      recipe: name,
      portions: Math.round(num(p.portions, 0, 1000, 1) * 100) / 100,
      logged: p.logged ? 1 : 0
    });
  }
  meals.sort((a, b) => a.date.localeCompare(b.date) || SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot) || a.recipe.localeCompare(b.recipe));
  const outRecipes = [];
  for (const r of [...used.values()].sort((a, b) => oneLine(a.name).localeCompare(oneLine(b.name)))) {
    const row = cleanRecipeRow({ name: r.name, servings: r.servings, ingredients: recipeText(r), steps: recipeSteps(r) });
    if (row) outRecipes.push(row);
  }
  // Deduplicate identical recipe names so import can match them unambiguously.
  const seenNames = new Set(), recipesOut = [];
  for (const r of outRecipes) {
    const k = r.name.toLowerCase();
    if (seenNames.has(k)) continue;
    seenNames.add(k);
    recipesOut.push(r);
  }
  const pantryOut = [];
  for (const p of pantry) {
    const row = cleanPantryRow(p);
    if (row) pantryOut.push(row);
  }
  return { version: 1, exportedAt: exported, meals, recipes: recipesOut, pantry: pantryOut };
}

// ---- text format ----------------------------------------------------------
const escText = v => str(v)
  .replace(/\r\n?/g, '\n')
  .replace(/\\/g, '\\\\')
  .replace(/\n/g, '\\n')
  .replace(/\|/g, '\\|');

function splitPipe(line) {
  const cells = [];
  let cur = '', esc = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (esc) { cur += c === 'n' ? '\n' : c; esc = false; continue; }
    if (c === '\\') { esc = true; continue; }
    if (c === '|') { cells.push(cur); cur = ''; continue; }
    cur += c;
  }
  if (esc) cur += '\\';
  cells.push(cur);
  return cells.map(s => s.trim());
}

const pipeRow = cells => cells.map(escText).join(' | ');

export function toText(data) {
  const d = normalizeData(data);
  const lines = [
    'Prepd export',
    'version: 1',
    `exported: ${d.exportedAt}`,
    'Your data is yours.',
    '',
    '[meal plan]',
    pipeRow(TEXT_HEADERS.meals)
  ];
  for (const m of d.meals) lines.push(pipeRow([m.date, m.slot, m.recipe, m.portions, m.logged]));
  lines.push('', '[recipes]', pipeRow(TEXT_HEADERS.recipes));
  for (const r of d.recipes) lines.push(pipeRow([r.name, r.servings, r.ingredients, r.steps.join('\n')]));
  lines.push('', '[pantry]', pipeRow(TEXT_HEADERS.pantry));
  for (const p of d.pantry) lines.push(pipeRow([p.name, p.qty, p.unit, p.capacity, p.category, p.expiry, p.loc, p.bought]));
  return lines.join('\n') + '\n';
}

// ---- CSV format -----------------------------------------------------------
export const csvField = v => {
  let s = v == null ? '' : String(v);
  // Stop spreadsheet apps from running a text cell as a formula. Numbers such as -5 stay numbers.
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};

function parseCSVRows(text) {
  const rows = [];
  let row = [], field = '', inQuotes = false, i = 0;
  const s = String(text);
  while (i < s.length) {
    const c = s[i];
    if (inQuotes) {
      if (c === '"') {
        if (s[i + 1] === '"') { field += '"'; i += 2; continue; }
        inQuotes = false; i++; continue;
      }
      field += c; i++; continue;
    }
    if (c === '"' && field === '') { inQuotes = true; i++; continue; }
    if (c === ',') { row.push(field); field = ''; i++; continue; }
    if (c === '\r' || c === '\n') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      row.push(field); field = ''; rows.push(row); row = []; i++; if (rows.length > MAX_IMPORT_ROWS + 1) throw new Error(TOO_BIG); continue;
    }
    field += c; i++;
  }
  if (inQuotes) throw new Error(BAD_READ);
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows;
}

export function toCSV(data) {
  const d = normalizeData(data);
  const lines = [CSV_HEADER.map(csvField).join(',')];
  const blank = Object.fromEntries(CSV_HEADER.map(k => [k, '']));
  for (const r of d.recipes) {
    const o = { ...blank, record: 'recipe', name: r.name, servings: r.servings, ingredients: r.ingredients, steps: r.steps.join('\n') };
    lines.push(CSV_HEADER.map(k => csvField(o[k])).join(','));
  }
  for (const m of d.meals) {
    const o = { ...blank, record: 'meal', date: m.date, slot: m.slot, meal: m.recipe, portions: m.portions, logged: m.logged };
    lines.push(CSV_HEADER.map(k => csvField(o[k])).join(','));
  }
  for (const p of d.pantry) {
    const o = { ...blank, record: 'pantry', name: p.name, qty: p.qty, unit: p.unit, capacity: p.capacity, category: p.category, expiry: p.expiry, location: p.loc, bought: p.bought };
    lines.push(CSV_HEADER.map(k => csvField(o[k])).join(','));
  }
  return lines.join('\r\n') + '\r\n';
}

function parseCSV(text) {
  const rows = parseCSVRows(String(text).replace(/^\uFEFF/, ''));
  while (rows.length && rows[0].every(c => !String(c).trim())) rows.shift();
  if (!rows.length) throw new Error(BAD_READ);
  const header = rows[0].map(h => String(h).trim().toLowerCase());
  if (!header.includes('record') || !['meal', 'ingredients', 'qty', 'date', 'location'].some(k => header.includes(k))) throw new Error(BAD_READ);
  const idx = name => header.indexOf(name);
  // Undo the apostrophe guard that csvField adds before formula-leading text, so exports round-trip.
  const unguard = v => { const s = String(v ?? ''); return s.length > 1 && s[0] === "'" && /^[=+\-@\t\r]/.test(s.slice(1)) ? s.slice(1) : s; };
  const at = (row, name) => { const i = idx(name); return i >= 0 ? unguard(row[i]) : ''; };
  const data = emptyData(new Date().toISOString());
  let recognized = false;
  for (const row of rows.slice(1)) {
    if (!row || row.every(c => !String(c).trim())) continue;
    const record = oneLine(at(row, 'record'), 20).toLowerCase();
    if (record === 'recipe') {
      recognized = true;
      const r = cleanRecipeRow({ name: at(row, 'name'), servings: at(row, 'servings'), ingredients: at(row, 'ingredients'), steps: at(row, 'steps') });
      if (r) data.recipes.push(r);
    } else if (record === 'meal') {
      recognized = true;
      const m = cleanMealRow({ date: at(row, 'date'), slot: at(row, 'slot'), recipe: at(row, 'meal'), portions: at(row, 'portions'), logged: at(row, 'logged') });
      if (m) data.meals.push(m);
    } else if (record === 'pantry') {
      recognized = true;
      const p = cleanPantryRow({
        name: at(row, 'name'), qty: at(row, 'qty'), unit: at(row, 'unit'), capacity: at(row, 'capacity'),
        category: at(row, 'category'), expiry: at(row, 'expiry'), loc: at(row, 'location'), bought: at(row, 'bought')
      });
      if (p) data.pantry.push(p);
    }
  }
  const hasRows = rows.slice(1).some(r => r && r.some(c => String(c).trim()));
  if (!recognized && hasRows) throw new Error(BAD_READ);
  return Tidy(data);
}

// ---- text parser ----------------------------------------------------------
function parseText(text) {
  const raw = String(text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const lines = raw.split('\n');
  const data = emptyData(new Date().toISOString());
  let section = '', recognized = false, dataLines = 0;
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    const sec = /^\[\s*([a-z ]+?)\s*\]$/i.exec(line);
    if (sec) {
      const k = sec[1].toLowerCase().replace(/\s+/g, ' ');
      if (k === 'meal plan' || k === 'recipes' || k === 'pantry') { section = k; recognized = true; }
      else section = '';
      continue;
    }
    if (!section) {
      const ver = /^version\s*:\s*(\d+)/i.exec(line), exp = /^exported\s*:\s*(.+)$/i.exec(line);
      if (ver) data.version = Math.max(1, Math.min(1, +ver[1] || 1));
      if (exp && !Number.isNaN(Date.parse(exp[1].trim()))) data.exportedAt = new Date(exp[1].trim()).toISOString();
      continue;
    }
    if (++dataLines > MAX_IMPORT_ROWS) throw new Error(TOO_BIG);
    const cells = splitPipe(line);
    const lower = cells.map(c => c.toLowerCase());
    const header = TEXT_HEADERS[section === 'meal plan' ? 'meals' : section];
    if (lower.length && lower[0] === header[0] && lower.every((c, i) => !header[i] || c === header[i])) continue;
    if (section === 'meal plan') {
      if (cells.length < 3) continue;
      const m = cleanMealRow({ date: cells[0], slot: cells[1], recipe: cells[2], portions: cells[3], logged: cells[4] });
      if (m) data.meals.push(m);
    } else if (section === 'recipes') {
      if (!cells[0]) continue;
      const r = cleanRecipeRow({ name: cells[0], servings: cells[1], ingredients: cells[2] || '', steps: cells[3] || '' });
      if (r) data.recipes.push(r);
    } else if (section === 'pantry') {
      if (!cells[0]) continue;
      const p = cleanPantryRow({ name: cells[0], qty: cells[1], unit: cells[2], capacity: cells[3], category: cells[4], expiry: cells[5], loc: cells[6], bought: cells[7] });
      if (p) data.pantry.push(p);
    }
  }
  if (!recognized) throw new Error(BAD_READ);
  return Tidy(data);
}

function Tidy(data) {
  const recipesByName = new Map();
  const recipes = [];
  for (const r of data.recipes) {
    const k = r.name.toLowerCase();
    if (recipesByName.has(k)) continue;
    const row = cleanRecipeRow(r);
    if (!row) continue;
    recipesByName.set(k, row);
    recipes.push(row);
  }
  const meals = [];
  for (const m of data.meals) {
    const row = cleanMealRow(m);
    if (row) meals.push(row);
  }
  meals.sort((a, b) => a.date.localeCompare(b.date) || SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot) || a.recipe.localeCompare(b.recipe));
  const pantry = [];
  for (const p of data.pantry) {
    const row = cleanPantryRow(p);
    if (row) pantry.push(row);
  }
  return { version: 1, exportedAt: data.exportedAt, meals, recipes, pantry };
}

function normalizeData(data) {
  const d = data && typeof data === 'object' ? data : {};
  return Tidy({
    version: 1,
    exportedAt: !Number.isNaN(Date.parse(d.exportedAt)) ? new Date(d.exportedAt).toISOString() : new Date().toISOString(),
    meals: Array.isArray(d.meals) ? d.meals.map(m => ({ ...m, recipe: m.recipe ?? m.meal })) : [],
    recipes: Array.isArray(d.recipes) ? d.recipes : [],
    pantry: Array.isArray(d.pantry) ? d.pantry : []
  });
}

export function parseExport(text) {
  const s = String(text ?? '').replace(/^\uFEFF/, '');
  if (s.length > MAX_IMPORT_CHARS) throw new Error(TOO_BIG);
  if (!s.trim()) throw new Error(BAD_READ);
  const first = s.split(/\r?\n/).find(l => l.trim()) || '';
  const firstTrim = first.trim();
  const isCSV = /^record\s*,/i.test(firstTrim);
  const isText = /^prepd export\b/i.test(firstTrim) || /\[\s*(?:meal plan|recipes|pantry)\s*\]/i.test(s) || /prepd export/i.test(s);
  if (isCSV) return parseCSV(s);
  if (isText) return parseText(s);
  throw new Error(BAD_READ);
}

// Read an import file without buffering an unbounded amount of text. Stops at max characters.
export async function readImportFile(file, max = MAX_IMPORT_CHARS) {
  if (typeof file?.stream === 'function' && typeof TextDecoder === 'function') {
    const reader = file.stream().getReader();
    const dec = new TextDecoder();
    let out = '';
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) out += dec.decode(value, { stream: true });
        if (out.length > max) {
          try { await reader.cancel(); } catch { }
          throw new Error(TOO_BIG);
        }
      }
      out += dec.decode();
    } finally {
      try { reader.releaseLock(); } catch { }
    }
    return out;
  }
  const text = await file.text();
  if (text.length > max) throw new Error(TOO_BIG);
  return text;
}

// ---- iCalendar ------------------------------------------------------------
const icsEsc = v => str(v)
  .replace(/\\/g, '\\\\')
  .replace(/\r?\n/g, '\\n')
  .replace(/;/g, '\\;')
  .replace(/,/g, '\\,');

function foldICS(line) {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const out = [];
  let cur = '', bytes = 0, limit = 75;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (bytes + n > limit) {
      out.push(cur);
      cur = ' ' + ch;
      bytes = 1 + n;
      limit = 75;
    } else {
      cur += ch;
      bytes += n;
    }
  }
  if (cur) out.push(cur);
  return out.join('\r\n');
}

function dtStamp(iso) {
  const d = new Date(iso);
  const v = Number.isNaN(d.getTime()) ? new Date() : d;
  return v.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

const slug = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24) || 'meal';

export function toICS(data) {
  const d = normalizeData(data);
  const stamp = dtStamp(d.exportedAt);
  const usedUID = new Map();
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Prepd//Meal Plan//EN',
    'CALSCALE:GREGORIAN',
    'X-WR-CALNAME:Prepd meal plan'
  ];
  const events = [...d.meals].sort((a, b) => a.date.localeCompare(b.date) || SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot));
  for (const m of events) {
    const start = m.date.replace(/-/g, '');
    const end = addDays(m.date, 1).replace(/-/g, '');
    const base = `prepd-${start}-${m.slot}-${slug(m.recipe)}@prepd`;
    const n = (usedUID.get(base) || 0) + 1;
    usedUID.set(base, n);
    const uid = n === 1 ? base : base.replace('@prepd', `-${n}@prepd`);
    const desc = `Slot: ${m.slot[0].toUpperCase() + m.slot.slice(1)}` + (m.logged ? '\\nEaten' : '');
    lines.push(
      'BEGIN:VEVENT',
      `UID:${uid}`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${start}`,
      `DTEND;VALUE=DATE:${end}`,
      `SUMMARY:${icsEsc(m.recipe)}`,
      `DESCRIPTION:${icsEsc(desc.replace(/\\n/g, '\n'))}`,
      'TRANSP:TRANSPARENT',
      'END:VEVENT'
    );
  }
  lines.push('END:VCALENDAR');
  return lines.map(foldICS).join('\r\n') + '\r\n';
}

// ---- import into Dexie-like db --------------------------------------------
export async function applyImport(db, data, opts = {}) {
  const d = typeof data === 'string' ? parseExport(data) : normalizeData(data);
  const out = { recipes: 0, meals: 0, pantry: 0 };
  if (!db || typeof db !== 'object') return out;
  const parse = opts && typeof opts.parse === 'function' ? opts.parse : null;
  const recipes = db.recipes || {}, mealPlans = db.mealPlans || {}, pantryItems = db.pantryItems || {};

  // Recipes
  const existingRecipes = typeof recipes.toArray === 'function' ? await recipes.toArray() : [];
  const byName = new Map();
  for (const r of existingRecipes) {
    if (!r || !r.name) continue;
    const k = String(r.name).trim().toLowerCase();
    if (k && !byName.has(k)) byName.set(k, r.id);
  }
  for (const r of d.recipes) {
    const k = r.name.toLowerCase();
    if (byName.has(k)) continue;
    let ingredients = [];
    if (parse && r.ingredients) {
      try { const parsed = await parse(r.ingredients); if (Array.isArray(parsed)) ingredients = parsed } catch { }
    }
    const row = {
      name: r.name,
      text: r.ingredients || '',
      ingredients,
      steps: Array.isArray(r.steps) ? r.steps.slice() : [],
      servings: r.servings
    };
    const id = await recipes.add(row);
    byName.set(k, id);
    out.recipes++;
  }

  // Meal plans
  const existingPlans = typeof mealPlans.toArray === 'function' ? await mealPlans.toArray() : [];
  const planKeys = new Set(existingPlans.map(p => `${p.date}|${p.slot}|${p.recipeId}`));
  for (const m of d.meals) {
    const k = m.recipe.toLowerCase();
    let rid = byName.get(k);
    if (rid == null) {
      rid = await recipes.add({ name: m.recipe, text: '', ingredients: [], steps: [], servings: 1 });
      byName.set(k, rid);
      out.recipes++;
    }
    const key = `${m.date}|${m.slot}|${rid}`;
    if (planKeys.has(key)) continue;
    await mealPlans.add({ date: m.date, slot: m.slot, recipeId: rid, portions: m.portions, logged: m.logged });
    planKeys.add(key);
    out.meals++;
  }

  // Pantry
  const existingPantry = typeof pantryItems.toArray === 'function' ? await pantryItems.toArray() : [];
  const byPantry = new Map();
  for (const p of existingPantry) {
    if (!p || !p.name) continue;
    const k = `${String(p.name).trim().toLowerCase()}|${unitOr(p.unit)}`;
    if (!byPantry.has(k)) byPantry.set(k, p);
  }
  for (const p of d.pantry) {
    const k = `${p.name.toLowerCase()}|${p.unit}`;
    const ex = byPantry.get(k);
    if (ex) {
      const next = {
        ...ex,
        qty: p.qty,
        capacity: p.capacity,
        category: p.category,
        expiry: p.expiry,
        loc: p.loc,
        bought: p.bought
      };
      const same = ['qty', 'capacity', 'category', 'expiry', 'loc', 'bought'].every(f => (ex[f] ?? '') === (next[f] ?? ''));
      if (same) continue;
      if (typeof pantryItems.put === 'function') await pantryItems.put(next);
      else if (typeof pantryItems.update === 'function') await pantryItems.update(ex.id, next);
      out.pantry++;
    } else {
      const row = {
        name: p.name, qty: p.qty, unit: p.unit, capacity: p.capacity,
        category: p.category, expiry: p.expiry, loc: p.loc, bought: p.bought
      };
      const id = await pantryItems.add(row);
      byPantry.set(k, { ...row, id });
      out.pantry++;
    }
  }
  return out;
}

// ---- download helper ------------------------------------------------------
export function suggestedName(kind, dateStr) {
  const d = validDate(dateStr) ? dateStr : new Date().toISOString().slice(0, 10);
  if (kind === 'csv') return `prepd-export-${d}.csv`;
  if (kind === 'ics') return `prepd-meals-${d}.ics`;
  return `prepd-export-${d}.txt`;
}

export function downloadFile(filename, text, mime = 'text/plain;charset=utf-8') {
  try {
    if (typeof document === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return false;
    const blob = new Blob([String(text ?? '')], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = String(filename || 'prepd-export.txt');
    a.rel = 'noopener';
    a.style.display = 'none';
    (document.body || document.documentElement).appendChild(a);
    a.click();
    if (typeof setTimeout === 'function') setTimeout(() => { try { URL.revokeObjectURL(url) } catch { } }, 1000);
    a.remove?.();
    return true;
  } catch {
    return false;
  }
}
