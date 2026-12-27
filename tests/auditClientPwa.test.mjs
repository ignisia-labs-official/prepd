import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { classifyFast } from '../foodcheck.js';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const app = read('app.js');
const sw = read('sw.js');
const html = read('index.html');

const makeStorage = () => {
  const store = new Map();
  return {
    getItem: k => (store.has(String(k)) ? store.get(String(k)) : null),
    setItem: (k, v) => { store.set(String(k), String(v)); },
    removeItem: k => { store.delete(String(k)); },
    key: i => [...store.keys()][i] ?? null,
    get length() { return store.size; }
  };
};
const withStorage = async (raw, fn) => {
  const store = makeStorage();
  if (raw !== undefined) store.setItem('prepd_timers', raw);
  const had = Object.prototype.hasOwnProperty.call(globalThis, 'localStorage');
  const old = globalThis.localStorage;
  globalThis.localStorage = store;
  try { return await fn(store); }
  finally { if (had) globalThis.localStorage = old; else { try { delete globalThis.localStorage; } catch { globalThis.localStorage = undefined; } } }
};

test('H1: passkey registration sends the current password in both steps and does not sign out on 403', () => {
  const pk = read('passkey.js');
  assert.match(pk, /export async function register\(label=deviceLabel\(\),password=''\)/);
  assert.match(pk, /call\(\{a:'reg-options',password\}\)/);
  assert.match(pk, /call\(\{a:'reg-verify',token,label,password,response:/);
  const lost = pk.split('\n').find(l => l.includes('cloud.sessionLost()')) || '';
  assert.match(lost, /\['status','remove'\]\.includes\(body\.a\)/);
  assert.ok(!/reg-options|reg-verify/.test(lost), 'password errors (403) must not clear the session');
  assert.equal((app.match(/id="pkpw"/g) || []).length, 2, 'settings sheet and signup offer both ask for the password');
  assert.equal((app.match(/pk\.register\(undefined, pw\)/g) || []).length, 2);
  assert.match(app, /Enter your password to confirm it’s you\./);
  assert.match(app, /autocomplete="current-password"/);
});

test('L20: confirmDel accepts a custom label and invite rotation does not say delete', () => {
  assert.match(app, /const confirmDel = async \(b, armedLabel = 'Tap again to delete'\) =>/);
  assert.match(app, /b\.textContent = armedLabel;/);
  assert.match(app, /if \(b\.id === 'invrot'\) \{\s*if \(!await confirmDel\(b, 'Tap again for a new code'\)\) return;/);
  assert.match(app, /setTimeout\(\(\) => \{ delete b\.dataset\.armed; b\.textContent = t \}, 3000\)/);
});

test('L14: mealSheet guards missing plans or recipes; onboarding localStorage writes cannot throw', () => {
  const start = app.indexOf('async function mealSheet(id) {');
  const block = app.slice(start, start + 500);
  assert.match(block, /const p = await db\.mealPlans\.get\(id\), r = p && await db\.recipes\.get\(p\.recipeId\);/);
  assert.match(block, /if \(!p \|\| !r\) \{ toast\('That meal is no longer in your plan\.'\); return render\(\); \}/);
  const hits = [...app.matchAll(/localStorage\.setItem\('prepd_onboarded', '1'\)/g)];
  assert.equal(hits.length, 2);
  for (const h of hits) assert.equal(app.slice(h.index - 6, h.index), 'try { ', 'prepd_onboarded write must be inside try/catch');
});

test('L13: grocery bought button is guarded synchronously before the first await', () => {
  const at = app.indexOf('if (d.buy || d.x) {');
  assert.ok(at > 0);
  const guard = app.indexOf('if (b.dataset.busy) return;', at);
  const firstAwait = app.indexOf('await db.groceryList.get(+d.buy)', at);
  assert.ok(guard > at && guard < firstAwait, 'busy guard runs before any await');
  assert.match(app.slice(guard, firstAwait), /b\.dataset\.busy = '1'; b\.disabled = true;/);
  assert.match(app.slice(guard, guard + 1600), /catch \(err\) \{ delete b\.dataset\.busy; b\.disabled = false;/);
});

test('L15: shell assets and the service worker registration use root-absolute URLs', () => {
  for (const s of ['href="/manifest.webmanifest"', 'href="/favicon.ico"', 'href="/icon.svg"', 'href="/apple-touch-icon.png"', 'src="/boot.js"', 'src="/app.js"']) {
    assert.ok(html.includes(s), `index.html has ${s}`);
  }
  assert.ok(!/src="boot\.js"/.test(html) && !/src="app\.js"/.test(html));
  assert.match(app, /navigator\.serviceWorker\.register\('\/sw\.js', \{ updateViaCache: 'none' \}\)/);
});

test('boot removes devtools blockers and still loads the Turnstile helper', () => {
  const boot = read('boot.js');
  assert.ok(!boot.includes("addEventListener('contextmenu'"));
  assert.ok(!boot.includes("'F12'"));
  assert.match(boot, /import\('\.\/turnstile-ui\.js'\)/);
  assert.match(boot, /window\.__bootReady=/);
});

test('L27: timers ignore null, garbage and malformed entries', async () => {
  await withStorage('null', async () => {
    const t = await import('../timers.js?audit-timers-null=1');
    assert.deepEqual(t.all(), []);
  });
  await withStorage('{bad json', async () => {
    const t = await import('../timers.js?audit-timers-garbage=1');
    assert.deepEqual(t.all(), []);
  });
  const good = { id: 't1', label: 'Soup', secs: 60, end: Date.now() + 60000 };
  const raw = JSON.stringify([good, null, 'x', { id: 'bad' }, { id: 't2', label: 'Tea', secs: -1, end: Date.now() }, { id: 3, label: 'Rice', secs: 30, end: Date.now() + 30000 }]);
  await withStorage(raw, async () => {
    const t = await import('../timers.js?audit-timers-mixed=1');
    assert.deepEqual(t.all().map(x => x.id), ['t1', 3]);
    assert.equal(t.all()[0].label, 'Soup');
  });
});

test('L19: prototype-like names cannot poison corrections, shelf or food lists', async () => {
  const corr = await import('../corrections.js?audit-proto=1');
  for (const name of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) {
    const out = corr.apply('1 onion', [{ name, qty: 1, unit: 'g', macros: { kcal: 10 } }]);
    assert.equal(out.length, 1, name);
    assert.equal(out[0].name, name);
  }
  assert.deepEqual(corr.stats(), { lines: 0, aliases: 0 });
  for (const name of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) {
    const r = classifyFast(name, new Set());
    assert.equal(r.food, false, `${name} is not a saved override`);
    assert.notEqual(r.why, 'you told us');
  }
  const shelf = await import('../shelf.js?audit-proto=1');
  for (const name of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) {
    const s = shelf.shelf(name);
    assert.ok(Number.isFinite(s.days) && s.days > 0, name);
    assert.ok(['fridge', 'freezer', 'pantry'].includes(s.loc), name);
  }
  const shelfSrc = read('shelf.js'), corrSrc = read('corrections.js'), foodSrc = read('foodcheck.js');
  assert.match(shelfSrc, /Object\.create\(null\)/);
  assert.match(shelfSrc, /Object\.prototype\.hasOwnProperty\.call\(LRN,k\)/);
  assert.match(corrSrc, /Object\.create\(null\)/);
  assert.match(foodSrc, /Object\.create\(null\)/);
  assert.match(foodSrc, /Object\.prototype\.hasOwnProperty\.call\(over,n\)/);
});

test('M11: app reprice call sites replace the old macros instead of merging them', () => {
  const swapLine = app.split('\n').find(l => l.includes('...reprice(i, v.alts[0])')) || '';
  assert.match(swapLine, /\{ \.\.\.i, \.\.\.reprice\(i, v\.alts\[0\]\), suspect: false \}/);
  const altLine = app.split('\n').find(l => l.includes('Object.assign(it, reprice(it, nm)')) || '';
  assert.match(altLine, /Object\.assign\(it, reprice\(it, nm\), \{ suspect: false, unknown: false, alts: \[\], diet: null \}\)/);
});

const loadSw = () => {
  const handlers = {};
  const opened = [], focused = [], posted = [], puts = [];
  const sandbox = {
    URL, URLSearchParams, Response, Headers,
    location: { origin: 'https://go-prepd.vercel.app', href: 'https://go-prepd.vercel.app/sw.js' },
    __clients: [],
    __cache: new Map(),
    fetch: async () => new Response('', { status: 200 }),
  };
  sandbox.caches = {
    open: async () => ({
      put: async (k, v) => { puts.push(typeof k === 'string' ? k : k.url); sandbox.__cache.set(typeof k === 'string' ? k : k.url, v); },
      match: async k => sandbox.__cache.get(typeof k === 'string' ? k : k.url)
    }),
    match: async k => sandbox.__cache.get(typeof k === 'string' ? k : k.url),
    keys: async () => []
  };
  sandbox.clients = {
    matchAll: async () => sandbox.__clients,
    openWindow: async u => { opened.push(u); },
    claim() {}
  };
  sandbox.self = sandbox;
  sandbox.addEventListener = (type, fn) => { handlers[type] = fn; };
  sandbox.skipWaiting = () => {};
  vm.runInNewContext(sw, sandbox);
  return { sandbox, handlers, opened, focused, posted, puts };
};
const swResponse = body => {
  const r = new Response(body, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });
  Object.defineProperty(r, 'type', { value: 'basic' });
  return r;
};

test('M4/M5: sw.js navigations cache only HTML and assets fall back to cache when offline', async () => {
  assert.match(sw, /const V='sk-v79'/);
  assert.match(sw, /'ui\.js','turnstile-ui\.js'/);
  assert.ok(sw.indexOf('text\\/html') > 0 && sw.indexOf('await putIn(\'index.html\',res)') > sw.indexOf('text\\/html'));
  const { sandbox, handlers, puts } = loadSw();
  const runFetch = async (request, responder) => {
    let p;
    sandbox.fetch = responder;
    handlers.fetch({ request, respondWith: x => { p = x; } });
    return p;
  };
  // Non-HTML navigation responses are returned but never cached as the app shell.
  const json = new Response('{"ok":1}', { status: 200, headers: { 'content-type': 'application/json' } });
  Object.defineProperty(json, 'type', { value: 'basic' });
  let p = await runFetch({ method: 'GET', url: 'https://go-prepd.vercel.app/api-ish', mode: 'navigate' }, async () => json);
  assert.equal(await p.text(), '{"ok":1}');
  assert.deepEqual(puts, []);
  // HTML navigation is cached before the response finishes.
  p = await runFetch({ method: 'GET', url: 'https://go-prepd.vercel.app/recipes', mode: 'navigate' }, async () => swResponse('<html>app</html>'));
  assert.equal(await p.text(), '<html>app</html>');
  assert.deepEqual(puts, ['index.html']);
  // Assets try the network first and use the cache when offline.
  const cached = swResponse('cached-app');
  sandbox.__cache.set('https://go-prepd.vercel.app/app.js', cached);
  p = await runFetch({ method: 'GET', url: 'https://go-prepd.vercel.app/app.js', mode: 'no-cors' }, async () => { throw new Error('offline'); });
  assert.equal(await (await p).text(), 'cached-app');
  p = await runFetch({ method: 'GET', url: 'https://go-prepd.vercel.app/app.js', mode: 'no-cors' }, async () => swResponse('fresh-app'));
  assert.equal(await (await p).text(), 'fresh-app');
  assert.ok(puts.includes('https://go-prepd.vercel.app/app.js'), 'fresh asset was stored');
});

test('L12: notificationclick prefers an app window and never focuses the landing page', async () => {
  const { sandbox, handlers, opened, focused, posted } = loadSw();
  const mk = (url, name) => ({ url, postMessage: m => posted.push({ name, ...m }), focus: async () => { focused.push(name); return {}; } });
  const click = async url => {
    let p;
    handlers.notificationclick({ notification: { close() {}, data: { url } }, waitUntil: x => { p = x; } });
    await p;
  };
  sandbox.__clients = [mk('https://go-prepd.vercel.app/landing/', 'landing')];
  await click('/#grocery');
  assert.deepEqual(opened, ['/#grocery']);
  assert.deepEqual(focused, []);
  sandbox.__clients = [mk('https://go-prepd.vercel.app/landing/', 'landing'), mk('https://go-prepd.vercel.app/', 'app')];
  opened.length = 0; focused.length = 0; posted.length = 0;
  await click('/#grocery');
  assert.deepEqual(opened, []);
  assert.deepEqual(focused, ['app']);
  assert.deepEqual(posted, [{ name: 'app', go: '/#grocery' }]);
});

test('UI themes are still present in the shell', () => {
  for (const t of ['peach', 'cream', 'ember', 'sunset', 'ocean', 'forest']) {
    assert.ok(html.includes(`html[data-theme="${t}"]{`), `theme ${t} kept`);
  }
});
