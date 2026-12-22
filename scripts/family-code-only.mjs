import { readFileSync, writeFileSync } from 'node:fs';

const read = file => readFileSync(file, 'utf8');
const write = (file, text) => writeFileSync(file, text);
const must = (ok, msg) => { if (!ok) throw new Error('family-code-only: ' + msg); };
const rep = (text, from, to, count = 1) => {
  const found = text.split(from).length - 1;
  must(found === count, `expected ${count} match(es) for ${JSON.stringify(from.slice(0, 80))}, found ${found}`);
  return text.split(from).join(to);
};
const dropLines = (text, pred, count) => {
  const lines = text.split('\n');
  const kept = lines.filter(line => !pred(line));
  must(lines.length - kept.length === count, `expected to drop ${count} line(s), dropped ${lines.length - kept.length}`);
  return kept.join('\n');
};

// app.js: remove pending username invites and the old owner note.
let app = read('app.js');
app = dropLines(app, line => line.includes('const invHtml = (Array.isArray(st.invites)') || line.includes('b.dataset.acc') || line.includes('b.dataset.dec'), 3);
app = rep(app, 'Only the family owner can invite people.', 'Only the family owner can create invite codes.');
app = rep(app, '${invHtml}', '', 2);
write('app.js', app);

// worker/index.js: remove the username invite and legacy respond routes and pending invite listing.
let wk = read('worker/index.js');
const inviteStart = wk.indexOf("H['/family/invite']=");
const leaveStart = wk.indexOf("H['/family/leave']=");
must(inviteStart > 0 && leaveStart > inviteStart, 'worker invite routes not found');
wk = wk.slice(0, inviteStart) + wk.slice(leaveStart);
wk = rep(wk, "\n  const invites=await all(env,'SELECT id,family_id,family_name,from_name,created FROM family_invites WHERE to_user=? ORDER BY created DESC LIMIT 20',u.id);\n", '\n');
wk = rep(wk, 'return {family:m?{id:m.id,name:m.name,role:m.role}:null,members,invites};', 'return {family:m?{id:m.id,name:m.name,role:m.role}:null,members};');
write('worker/index.js', wk);

// cloud.js: remove the username invite helpers and pending invite parsing.
let cl = read('cloud.js');
cl = rep(cl, 'if(!user)return {family:null,members:[],invites:[]};', 'if(!user)return {family:null,members:[]};');
cl = rep(cl, '}catch{return {family:null,members:[],invites:[]}}', '}catch{return {family:null,members:[]}}');
cl = dropLines(cl, line => line.includes('const invites=Array.isArray(r.invites)') || line.includes('export const inviteToFamily=') || line.includes('export const respondFamilyInvite='), 3);
cl = rep(cl, 'return {family:f&&f.id?f:null,members,invites};', 'return {family:f&&f.id?f:null,members};');
write('cloud.js', cl);

// sw.js: cached assets changed, so bump the service worker cache version.
write('sw.js', rep(read('sw.js'), "const V='sk-v72'", "const V='sk-v73'"));

// All six language catalogs: replace the owner note with code-only wording.
const langCopy = {
  en: 'Only the family owner can create invite codes.',
  es: 'Solo el propietario de la familia puede crear códigos de invitación.',
  fr: 'Seul le propriétaire de la famille peut créer des codes d’invitation.',
  hi: 'केवल परिवार का मालिक ही आमंत्रण कोड बना सकता है।',
  ar: 'يمكن لمالك العائلة فقط إنشاء رموز الدعوة.',
  zh: '只有家庭所有者可以创建邀请码。'
};
const oldKey = 'Only the family owner can invite people.';
const newKey = 'Only the family owner can create invite codes.';
for (const [code, copy] of Object.entries(langCopy)) {
  const file = `lang/${code}.json`;
  const data = JSON.parse(read(file));
  must(data.ui[oldKey] && !(newKey in data.ui), `${file} owner note key state`);
  const ui = {};
  for (const [k, v] of Object.entries(data.ui)) {
    if (k === oldKey) ui[newKey] = copy;
    else ui[k] = v;
  }
  data.ui = ui;
  write(file, JSON.stringify(data, null, 2) + '\n');
}

// tests/featureWiring.test.mjs: cover the removed UI, routes, copy and helpers.
let fw = read('tests/featureWiring.test.mjs');
const fwA = "  assert.ok(!app.includes(\"id === 'fsend'\"), 'username invite submit handler is removed');\n";
const fwANew = fwA + [
  "  assert.ok(!app.includes('respondFamilyInvite'), 'legacy invite response is removed from the app');",
  "  assert.ok(!app.includes('data-acc=') && !app.includes('data-dec='), 'pending invite buttons are removed');",
  "  assert.ok(!app.includes('Invited by @'), 'pending invite copy is removed');",
  ''
].join('\n');
fw = rep(fw, fwA, fwANew);
fw = rep(fw,
  "  assert.match(app, /Invite with a code/);\n",
  "  assert.match(app, /Invite with a code/);\n  assert.match(app, /Only the family owner can create invite codes\\./);\n");
const fwRoutesOld = [
  "  for (const r of ['/family/status', '/family/create', '/family/invite', '/family/respond', '/family/leave']) {",
  "    assert.ok(idx.includes(`H['${r}']`), `existing route ${r} kept`);",
  "  }",
  ''
].join('\n');
const fwRoutesNew = [
  "  for (const r of ['/family/status', '/family/create', '/family/leave']) {",
  "    assert.ok(idx.includes(`H['${r}']`), `existing route ${r} kept`);",
  "  }",
  "  for (const r of ['/family/invite', '/family/respond']) {",
  "    assert.ok(!idx.includes(`H['${r}']`), `username invite route ${r} removed`);",
  "  }",
  "  assert.ok(!idx.includes('INSERT INTO family_invites'), 'no username invite can be created');",
  ''
].join('\n');
fw = rep(fw, fwRoutesOld, fwRoutesNew);
fw = rep(fw,
  "    'Join with code', 'Share this code or link. It works once and expires in 24 hours.'\n  ];\n",
  "    'Join with code', 'Share this code or link. It works once and expires in 24 hours.',\n    'Only the family owner can create invite codes.'\n  ];\n");
const fwLoopOld = [
  '    for (const k of keys) {',
  '      assert.equal(typeof ui[k], \'string\', `${f} missing ${k}`);',
  '      assert.ok(ui[k].trim().length > 0, `${f} empty ${k}`);',
  '    }',
  '  }',
  ''
].join('\n');
const fwLoopNew = [
  '    for (const k of keys) {',
  '      assert.equal(typeof ui[k], \'string\', `${f} missing ${k}`);',
  '      assert.ok(ui[k].trim().length > 0, `${f} empty ${k}`);',
  '    }',
  '    assert.ok(!(\'Only the family owner can invite people.\' in ui), `${f} keeps the old owner note`);',
  '    for (const [k, v] of Object.entries(ui)) {',
  '      assert.ok(!/username|invite someone|invited by/i.test(k + \' \' + v), `${f} has no username invite copy: ${k}`);',
  '    }',
  '  }',
  ''
].join('\n');
fw = rep(fw, fwLoopOld, fwLoopNew);
fw = rep(fw,
  "    const cloud = await import('../cloud.js?feature-wiring=1');\n",
  "    const cloud = await import('../cloud.js?feature-wiring=1');\n    assert.equal(cloud.inviteToFamily, undefined, 'username invite helper removed');\n    assert.equal(cloud.respondFamilyInvite, undefined, 'legacy invite response helper removed');\n");
write('tests/featureWiring.test.mjs', fw);

// tests/familyInvite.test.mjs: test that a username invite is refused at runtime.
let fi = read('tests/familyInvite.test.mjs');
fi = rep(fi,
  "import { readFileSync } from 'node:fs';\nimport { DatabaseSync } from 'node:sqlite';\n",
  "import { readFileSync } from 'node:fs';\nimport { registerHooks } from 'node:module';\nimport { fileURLToPath } from 'node:url';\nimport { DatabaseSync } from 'node:sqlite';\n");
const fiTest = [
  "test('a username invite is refused: no invite or legacy respond route exists', async () => {",
  "  const src = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');",
  "  const idx = src('worker/index.js');",
  "  assert.ok(!idx.includes(\"H['/family/invite']\"), 'username invite route removed');",
  "  assert.ok(!idx.includes(\"H['/family/respond']\"), 'legacy invite response route removed');",
  "  assert.ok(!/INSERT INTO family_invites/.test(idx), 'no username invite can be stored');",
  "  assert.ok(!/FROM family_invites WHERE to_user/.test(idx), 'pending username invites are no longer listed');",
  "  const cloud = src('cloud.js');",
  "  assert.ok(!cloud.includes('inviteToFamily') && !cloud.includes('/family/invite'), 'no username invite API helper');",
  "  assert.ok(!cloud.includes('respondFamilyInvite') && !cloud.includes('/family/respond'), 'no legacy invite response helper');",
  '',
  '  registerHooks({',
  '    resolve(specifier, context, nextResolve) {',
  "      if (specifier === '@simplewebauthn/server') {",
  '        const mock = [',
  "          'export async function generateRegistrationOptions(){return {}}',",
  "          'export async function verifyRegistrationResponse(){return {verified:false}}',",
  "          'export async function generateAuthenticationOptions(){return {}}',",
  "          'export async function verifyAuthenticationResponse(){return {verified:false}}'",
  '        ].join(\'\\n\');',
  "        return { url: 'data:text/javascript,' + encodeURIComponent(mock), shortCircuit: true };",
  '      }',
  '      return nextResolve(specifier, context);',
  '    },',
  '    load(url, context, nextLoad) {',
  "      if (url.endsWith('.sql')) {",
  "        return { format: 'module', source: 'export default ' + JSON.stringify(readFileSync(fileURLToPath(url), 'utf8')), shortCircuit: true };",
  '      }',
  '      return nextLoad(url, context);',
  '    }',
  '  });',
  "  const { default: worker } = await import('../worker/index.js?username-invite-removed=1');",
  "  const env = { ALLOWED_ORIGINS: 'https://go-prepd.vercel.app', TOKEN_SECRET: 'x'.repeat(32) };",
  "  const post = (path, body) => worker.fetch(new Request('https://api.prepd.test' + path, {",
  "    method: 'POST',",
  "    headers: { Origin: 'https://go-prepd.vercel.app', 'Content-Type': 'application/json' },",
  '    body: JSON.stringify(body)',
  '  }), env, {});',
  "  const invite = await post('/family/invite', { to: 'guest' });",
  '  assert.equal(invite.status, 404);',
  "  assert.deepEqual(await invite.json(), { error: 'Not found' });",
  "  const respond = await post('/family/respond', { id: 'legacy-invite', accept: true });",
  '  assert.equal(respond.status, 404);',
  "  assert.deepEqual(await respond.json(), { error: 'Not found' });",
  '});',
  '',
  ''
].join('\n');
fi = rep(fi, "test('purge helpers remove codes for a family and codes created or used by a user', async () => {", fiTest + "test('purge helpers remove codes for a family and codes created or used by a user', async () => {");
write('tests/familyInvite.test.mjs', fi);

console.log('family-code-only: applied');
