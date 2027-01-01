import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { Browser, createEnv, signUp, row } from './helpers/localWorker.mjs';
import { clientIp, proxyBlocked } from '../worker/net.js';

// Imported after localWorker registers the .sql loader hook.
const entry = (await import('../worker/entry.js')).default;
const worker = (await import('../worker/index.js')).default;
const PW = 'test-password-123';

const uidOf = (env, username) => env.DB.sqlite.prepare('SELECT id FROM users WHERE uk=?').get(username).id;
const count = (env, sql, ...p) => env.DB.sqlite.prepare(sql).get(...p).n;
const sha = s => createHash('sha256').update(s).digest('base64url');

async function makeFamily(env, owner, joiner) {
  let r = await owner.call('/family/create', { name: 'Home' });
  assert.equal(r.status, 200);
  const fid = r.json.id;
  r = await owner.call('/family/code/create', {});
  assert.equal(r.status, 200);
  r = await joiner.call('/family/code/join', { code: r.json.code });
  assert.equal(r.status, 200);
  return { fid };
}

// H1 + M1: passkey registration requires the current password, and tokens must have exactly two parts.
test('passkey registration requires the current password and rejects extended tokens', async () => {
  const env = createEnv();
  const b = new Browser(env);
  await signUp(b, 'alice', 'correct-horse-9');

  let r = await b.call('/passkey', { a: 'reg-options' });
  assert.equal(r.status, 403);
  r = await b.call('/passkey', { a: 'reg-options', password: 'wrong-password' });
  assert.equal(r.status, 403);
  assert.match(r.json.error, /password/i);

  r = await b.call('/passkey', { a: 'reg-options', password: 'correct-horse-9' });
  assert.equal(r.status, 200);
  assert.ok(r.json.options && r.json.token);
  const token = r.json.token;

  r = await b.call('/passkey', { a: 'reg-verify', token, password: 'wrong-password', response: { id: 'x' } });
  assert.equal(r.status, 403);
  r = await b.call('/passkey', { a: 'reg-verify', token: token + '.x', password: 'correct-horse-9', response: { id: 'x' } });
  assert.equal(r.status, 400);
  assert.match(r.json.error, /too long/i);
  assert.equal(count(env, 'SELECT COUNT(*) n FROM passkeys'), 0);
});

test('passkey registration re-checks the 10-passkey cap and duplicate credentials', async () => {
  // Cap is checked again when options are requested.
  let env = createEnv();
  let b = new Browser(env);
  await signUp(b, 'alice', 'correct-horse-9');
  let r = await b.call('/passkey', { a: 'reg-options', password: 'correct-horse-9' });
  assert.equal(r.status, 200);
  const uid = uidOf(env, 'alice');
  const ins = env.DB.sqlite.prepare('INSERT INTO passkeys(credential_id,user_id,username,label,public_key,counter,transports,created) VALUES(?,?,?,?,?,?,?,?)');
  for (let i = 0; i < 10; i++) ins.run('cred' + i, uid, 'alice', 'k' + i, 'pk', 0, '[]', Date.now());
  r = await b.call('/passkey', { a: 'reg-options', password: 'correct-horse-9' });
  assert.equal(r.status, 400);
  assert.match(r.json.error, /10 passkeys/);

  // A credential that is already stored is rejected before verification.
  env = createEnv();
  b = new Browser(env);
  await signUp(b, 'alice', 'correct-horse-9');
  r = await b.call('/passkey', { a: 'reg-options', password: 'correct-horse-9' });
  const token = r.json.token;
  env.DB.sqlite.prepare('INSERT INTO passkeys(credential_id,user_id,username,label,public_key,counter,transports,created) VALUES(?,?,?,?,?,?,?,?)')
    .run('dup-id', uidOf(env, 'alice'), 'alice', 'old', 'pk', 0, '[]', Date.now());
  r = await b.call('/passkey', { a: 'reg-verify', token, password: 'correct-horse-9', response: { id: 'dup-id' } });
  assert.equal(r.status, 409);
  assert.match(r.json.error, /already set up/);
});

// H1: recovery removes every passkey in the same batch as the password change.
test('password recovery removes passkeys and signs out old sessions', async () => {
  const env = createEnv();
  const b = new Browser(env);
  const up = await signUp(b, 'recoverme', 'old-password-1');
  const codes = up.recoveryCodes;
  assert.equal(codes.length, 10);
  const uid = uidOf(env, 'recoverme');
  env.DB.sqlite.prepare('INSERT INTO passkeys(credential_id,user_id,username,label,public_key,counter,transports,created) VALUES(?,?,?,?,?,?,?,?)')
    .run('cred-1', uid, 'recoverme', 'phone', 'pk', 0, '[]', Date.now());

  let r = await b.call('/auth/recover', { u: 'recoverme', code: codes[0], p: 'new-password-2' });
  assert.equal(r.status, 200);
  assert.equal(count(env, 'SELECT COUNT(*) n FROM passkeys WHERE user_id=?', uid), 0);
  assert.equal(count(env, 'SELECT COUNT(*) n FROM recovery_codes WHERE user_id=? AND used_at IS NULL', uid), 9);
  // Old session no longer works and the old password fails.
  r = await b.call('/auth/verify', { p: 'new-password-2' });
  assert.equal(r.status, 401);
  const old = new Browser(env, { ip: '203.0.113.20' });
  r = await old.call('/auth/signin', { u: 'recoverme', p: 'old-password-1' });
  assert.equal(r.status, 401);
  r = await old.call('/auth/signin', { u: 'recoverme', p: 'new-password-2' });
  assert.equal(r.status, 200);
});

// L1: the per-username sign-in bucket counts failures only, and signup conflicts use a generic message.
test('sign-in username bucket charges failures only and signup conflict message is generic', async () => {
  let env = createEnv();
  const a = new Browser(env, { ip: '198.51.100.1' });
  await signUp(a, 'bob', 'right-password-1');

  // 12 successful sign-ins from different IPs must not fill the per-username bucket.
  for (let i = 0; i < 12; i++) {
    const b = new Browser(env, { ip: '198.51.100.' + (10 + i) });
    const r = await b.call('/auth/signin', { u: 'bob', p: 'right-password-1' });
    assert.equal(r.status, 200);
  }
  // 10 wrong passwords from different IPs fill the failure bucket for that username.
  for (let i = 0; i < 10; i++) {
    const b = new Browser(env, { ip: '203.0.113.' + (i + 1) });
    const r = await b.call('/auth/signin', { u: 'bob', p: 'wrong-password' });
    assert.equal(r.status, 401);
  }
  let b = new Browser(env, { ip: '203.0.113.50' });
  let r = await b.call('/auth/signin', { u: 'bob', p: 'wrong-password' });
  assert.equal(r.status, 429);
  // The correct password still signs in from a fresh IP.
  b = new Browser(env, { ip: '203.0.113.51' });
  r = await b.call('/auth/signin', { u: 'bob', p: 'right-password-1' });
  assert.equal(r.status, 200);

  env = createEnv();
  const c = new Browser(env);
  await signUp(c, 'carol', 'right-password-1');
  const d = new Browser(env, { ip: '203.0.113.60' });
  r = await d.call('/auth/signup', { u: 'carol', p: 'another-password-2', age13: true, agree: true, v: '2026-01-01' });
  assert.equal(r.status, 409);
  assert.match(r.json.error, /isn’t available\. Try another\./);
});

// Per-username recovery and passkey-reset buckets count failures only, so an attacker cannot lock a valid reset out.
test('recovery and passkey reset buckets do not lock out a valid reset', async () => {
  const env = createEnv();
  const up = await signUp(new Browser(env, { ip: '198.51.100.101' }), 'locktest', 'right-password-1');
  const codes = up.recoveryCodes;
  const last = codes[9].slice(-1);
  const wrong = codes[9].slice(0, -1) + (last === '2' ? '3' : '2');
  // Five wrong recovery attempts fill the per-username bucket; the next wrong attempt is limited.
  for (let i = 0; i < 5; i++) {
    const r = await new Browser(env, { ip: '198.51.100.' + (110 + i) }).call('/auth/recover', { u: 'locktest', code: wrong, p: 'another-password-2' });
    assert.equal(r.status, 401);
  }
  let r = await new Browser(env, { ip: '198.51.100.115' }).call('/auth/recover', { u: 'locktest', code: wrong, p: 'another-password-2' });
  assert.equal(r.status, 429);
  // A valid recovery code still succeeds from a fresh IP.
  r = await new Browser(env, { ip: '198.51.100.116' }).call('/auth/recover', { u: 'locktest', code: codes[0], p: 'another-password-2' });
  assert.equal(r.status, 200);
  // Repeated passkey-reset options requests for a username do not fill a lockout bucket either.
  for (let i = 0; i < 6; i++) {
    r = await new Browser(env, { ip: '198.51.100.' + (120 + i) }).call('/passkey', { a: 'auth-options', username: 'locktest', password: 'another-password-2' });
    assert.equal(r.status, 200);
    assert.equal(typeof r.json.token, 'string');
  }
});

// H2: forwarded visitor headers count only when they carry the matching proxy secret.
test('clientIp ignores forwarded headers unless the proxy secret matches', async () => {
  const env = createEnv();
  const secret = 'proxy-secret-value-123456';
  const secretEnv = createEnv({ PROXY_SECRET: secret });
  const req = h => new Request('https://prepd.ameeksinghv.workers.dev/auth/signin', { method: 'POST', headers: h, body: '{}' });
  const forged = {
    'CF-Connecting-IP': '10.0.0.1', 'X-Forwarded-Host': 'go-prepd.vercel.app', 'X-Forwarded-Proto': 'https', 'x-real-ip': '198.51.100.1'
  };
  assert.equal(await clientIp(req({ 'CF-Connecting-IP': '10.0.0.1' }), env), '10.0.0.1');
  // Without PROXY_SECRET, forged Vercel headers are ignored.
  assert.equal(await clientIp(req(forged), env), '10.0.0.1');
  assert.equal(await clientIp(req({ ...forged, 'x-forwarded-for': '1.1.1.1, 198.51.100.2' }), env), '10.0.0.1');
  // A header without the matching secret is ignored too.
  assert.equal(await clientIp(req({ ...forged, 'x-prepd-proxy': 'wrong' }), secretEnv), '10.0.0.1');
  // With the matching secret, the forwarded visitor address is used.
  const good = { 'x-prepd-proxy': secret };
  assert.equal(await clientIp(req({ ...forged, ...good }), secretEnv), '198.51.100.1');
  assert.equal(await clientIp(req({ 'CF-Connecting-IP': '10.0.0.1', ...good, 'x-forwarded-for': '1.1.1.1, 198.51.100.2' }), secretEnv), '198.51.100.2');
  assert.equal(await clientIp(req({ 'CF-Connecting-IP': 'not-an-ip' }), env), 'x');
});

test('forged forwarding headers cannot get past per-IP limits when no proxy secret is set', async () => {
  const env = createEnv();
  const b = new Browser(env);
  const forged = { 'CF-Connecting-IP': '10.0.0.1', 'X-Forwarded-Host': 'go-prepd.vercel.app', 'X-Forwarded-Proto': 'https' };
  const attempt = (ip, u) => b.raw('/auth/signin', { u, p: 'wrong-password' }, { headers: { ...forged, 'x-real-ip': ip } });

  const burst = async () => {
    for (let i = 0; i < 10; i++) {
      const r = await attempt('198.51.100.' + (7 + (i % 3)), 'ghost' + i);
      assert.equal(r.status, 401);
    }
    // Rotating the forged visitor IP does not reset the bucket: the Cloudflare address is the key.
    return attempt('198.51.100.99', 'ghost10');
  };
  const minute = Math.floor(Date.now() / 60000);
  let r = await burst();
  // If the fixed 60-second window rolled over mid-test, the bucket legitimately starts again.
  if (r.status !== 429 && Math.floor(Date.now() / 60000) !== minute) r = await burst();
  assert.equal(r.status, 429);
  // A different real client address still works.
  r = await b.raw('/auth/signin', { u: 'other', p: 'wrong-password' }, { headers: { ...forged, 'CF-Connecting-IP': '10.0.0.2', 'x-real-ip': '198.51.100.99' } });
  assert.equal(r.status, 401);
});

test('PROXY_SECRET requires the matching proxy header and then trusts the forwarded visitor IP', async () => {
  const secret = 'proxy-secret-value-123456';
  const env = createEnv({ PROXY_SECRET: secret });
  const b = new Browser(env);

  let r = await b.call('/auth/signin', { u: 'nobody', p: 'wrong-password' });
  assert.equal(r.status, 403);
  assert.deepEqual(r.json, { error: 'Forbidden' });
  assert.equal(r.headers.get('access-control-allow-origin'), 'https://go-prepd.vercel.app');

  r = await b.raw('/auth/signin', { u: 'nobody', p: 'wrong-password' }, { headers: { 'x-prepd-proxy': 'wrong' } });
  assert.equal(r.status, 403);

  const good = ip => ({ 'x-prepd-proxy': secret, 'x-real-ip': ip });
  r = await b.raw('/auth/signin', { u: 'nobody', p: 'wrong-password' }, { headers: good('198.51.100.20') });
  assert.equal(r.status, 401);

  // The entry worker blocks a bad proxy header before Turnstile.
  const er = await entry.fetch(new Request('https://prepd.ameeksinghv.workers.dev/auth/signin', {
    method: 'POST',
    headers: { Origin: 'https://go-prepd.vercel.app', 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.0.0.1' },
    body: '{"u":"x","p":"y"}'
  }), { ...env, TURNSTILE_OPTIONAL: '1' }, {});
  assert.equal(er.status, 403);

  // proxyBlocked accepts the exact secret and rejects missing or wrong values.
  const okReq = new Request('https://prepd.ameeksinghv.workers.dev/auth/signin', { method: 'POST', headers: { ...good('198.51.100.20'), Origin: 'https://go-prepd.vercel.app' }, body: '{}' });
  assert.equal(await proxyBlocked(okReq, env), false);
  assert.equal(await proxyBlocked(okReq, createEnv()), false);
  assert.equal(count(env, 'SELECT COUNT(*) n FROM users'), 0);

  // Failures from visitor 20 fill only that visitor's bucket.
  for (let i = 0; i < 9; i++) {
    r = await b.raw('/auth/signin', { u: 'nobody' + i, p: 'wrong-password' }, { headers: good('198.51.100.20') });
    assert.equal(r.status, 401);
  }
  r = await b.raw('/auth/signin', { u: 'nobodyX', p: 'wrong-password' }, { headers: good('198.51.100.20') });
  assert.equal(r.status, 429);
  r = await b.raw('/auth/signin', { u: 'nobodyY', p: 'wrong-password' }, { headers: good('198.51.100.21') });
  assert.equal(r.status, 401);
});

// L2 + L3: entry fails closed when Turnstile is not configured and caps auth bodies before buffering.
test('entry fails closed without Turnstile secret and caps auth bodies at 64 KB', async () => {
  const env = createEnv({ TURNSTILE_OPTIONAL: '1' });
  const mkReq = (body, headers = {}) => new Request('https://prepd.ameeksinghv.workers.dev/auth/signup', {
    method: 'POST',
    headers: { Origin: 'https://go-prepd.vercel.app', 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.5', ...headers },
    body
  });

  // No secret and no opt-in: 503 before the handler runs.
  let res = await entry.fetch(mkReq(JSON.stringify({ u: 'x1', p: 'test-password-123', age13: true, agree: true })), createEnv(), {});
  assert.equal(res.status, 503);
  assert.match((await res.json()).error, /Bot check/);

  // The explicit opt-in lets a valid sign up pass through the entry worker.
  res = await entry.fetch(mkReq(JSON.stringify({ u: 'entryuser', p: PW, age13: true, agree: true, v: '2026-01-01' })), env, {});
  assert.equal(res.status, 200);

  // Content-Length precheck.
  res = await entry.fetch(mkReq('{}', { 'Content-Length': '70000' }), env, {});
  assertEqualsStatus(res, 413);

  // Streamed body with no Content-Length over 64 KB.
  const big = JSON.stringify({ u: 'x', p: 'y', pad: 'a'.repeat(70000) });
  const stream = new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode(big)); c.close(); } });
  const req = new Request('https://prepd.ameeksinghv.workers.dev/auth/signin', {
    method: 'POST',
    headers: { Origin: 'https://go-prepd.vercel.app', 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.5' },
    body: stream, duplex: 'half'
  });
  res = await entry.fetch(req, env, {});
  assertEqualsStatus(res, 413);
});

function assertEqualsStatus(res, status) {
  assert.equal(res.status, status);
}

test('worker rejects oversized bodies by UTF-8 bytes before buffering', async () => {
  const env = createEnv();
  const post = (body, headers = {}) => {
    const req = new Request('https://prepd.ameeksinghv.workers.dev/auth/signin', {
      method: 'POST',
      headers: { Origin: 'https://go-prepd.vercel.app', 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.30', ...headers },
      body
    });
    return worker.fetch(req, env, {});
  };

  let res = await post('{}', { 'Content-Length': '1600000' });
  assert.equal(res.status, 413);

  // 510,010 characters but 1,530,010 UTF-8 bytes: character count alone would wrongly pass.
  const text = JSON.stringify({ u: 'x', p: 'y', pad: '你'.repeat(510000) });
  assert.ok(text.length < 1500000 && Buffer.byteLength(text) > 1500000);
  const stream = new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode(text)); c.close(); } });
  res = await worker.fetch(new Request('https://prepd.ameeksinghv.workers.dev/auth/signin', {
    method: 'POST',
    headers: { Origin: 'https://go-prepd.vercel.app', 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.30' },
    body: stream, duplex: 'half'
  }), env, {});
  assert.equal(res.status, 413);

  // A small body still reaches the handler.
  res = await post(JSON.stringify({ u: 'nobody', p: 'wrong-password' }));
  assert.equal(res.status, 401);
});

// L4: the rl table is created lazily and /auth/delete works without family_invites.
test('rate limits create rl lazily and account deletion tolerates a missing family_invites table', async () => {
  const env = createEnv();
  env.DB.sqlite.exec('DROP TABLE rl');
  env.DB.sqlite.exec('DROP TABLE family_invites');
  const a = new Browser(env), b = new Browser(env, { ip: '203.0.113.14' });
  await signUp(a, 'dora', PW);
  await signUp(b, 'erin', PW);
  assert.equal(count(env, "SELECT COUNT(*) n FROM sqlite_master WHERE type='table' AND name='rl'"), 1);
  const { fid } = await makeFamily(env, a, b);

  // Dropping rl while the Worker is warm must be recovered on the next rate-limited request.
  env.DB.sqlite.exec('DROP TABLE rl');
  for (let i = 0; i < 10; i++) {
    const x = new Browser(env, { ip: '203.0.113.' + (40 + i) });
    const r = await x.call('/auth/signin', { u: 'dora', p: 'wrong-password' });
    assert.equal(r.status, 401);
  }
  assert.equal(count(env, "SELECT COUNT(*) n FROM sqlite_master WHERE type='table' AND name='rl'"), 1);
  assert.ok(count(env, 'SELECT COUNT(*) n FROM rl') > 0);

  // Delete the owner without a family_invites table: erin becomes the owner and the family survives.
  let r = await a.call('/auth/delete', { p: PW });
  assert.equal(r.status, 200);
  assert.equal(count(env, 'SELECT COUNT(*) n FROM families WHERE id=?', fid), 1);
  assert.equal(env.DB.sqlite.prepare('SELECT owner_id FROM families WHERE id=?').get(fid).owner_id, uidOf(env, 'erin'));
  assert.equal(env.DB.sqlite.prepare('SELECT role FROM family_members WHERE family_id=? AND user_id=?').get(fid, uidOf(env, 'erin')).role, 'owner');
  assert.equal(count(env, 'SELECT COUNT(*) n FROM users WHERE uk=?', 'dora'), 0);
});

// L5: family leave keeps shared rows and transfers ownership safely.
test('leaving a solo family moves shared rows back to the leaving account', async () => {
  const env = createEnv();
  const a = new Browser(env);
  await signUp(a, 'solo');
  let r = await a.call('/family/create', { name: 'Just me' });
  const fid = r.json.id;
  r = await a.call('/sync', { dev: 'dev-a', since: 0, rows: [row('groceryList', 'g1', { id: 'g1', name: 'Milk', _u: 10 }, 10)] });
  assert.equal(r.status, 200);
  assert.equal(env.DB.sqlite.prepare('SELECT user_id FROM sync_rows WHERE t=? AND id=?').get('groceryList', 'g1').user_id, fid);

  r = await a.call('/family/leave', {});
  assert.equal(r.status, 200);
  assert.equal(count(env, 'SELECT COUNT(*) n FROM families WHERE id=?', fid), 0);
  const moved = env.DB.sqlite.prepare('SELECT user_id, data FROM sync_rows WHERE t=? AND id=?').get('groceryList', 'g1');
  assert.equal(moved.user_id, uidOf(env, 'solo'));
  assert.equal(JSON.parse(moved.data).name, 'Milk');

  // The same account still gets the row back on the next sync pull.
  r = await a.call('/sync', { dev: 'dev-b', since: 0, rows: [] });
  assert.equal(r.status, 200);
  assert.ok(r.json.rows.some(x => x.t === 'groceryList' && x.id === 'g1'));
});

test('owner leave promotes the next member and purges codes created by the leaving user', async () => {
  const env = createEnv();
  const a = new Browser(env), b = new Browser(env, { ip: '203.0.113.15' });
  await signUp(a, 'owner1');
  await signUp(b, 'member1');
  const { fid } = await makeFamily(env, a, b);
  let r = await a.call('/family/code/create', {});
  assert.equal(r.status, 200);
  r = await a.call('/sync', { dev: 'da', since: 0, rows: [row('recipes', 'r1', { id: 'r1', name: 'Soup', _u: 5 }, 5)] });
  assert.equal(r.status, 200);
  assert.equal(env.DB.sqlite.prepare('SELECT user_id FROM sync_rows WHERE t=? AND id=?').get('recipes', 'r1').user_id, fid);

  r = await a.call('/family/leave', {});
  assert.equal(r.status, 200);
  const uidB = uidOf(env, 'member1');
  assert.equal(env.DB.sqlite.prepare('SELECT owner_id FROM families WHERE id=?').get(fid).owner_id, uidB);
  assert.equal(env.DB.sqlite.prepare('SELECT role FROM family_members WHERE family_id=? AND user_id=?').get(fid, uidB).role, 'owner');
  assert.equal(env.DB.sqlite.prepare('SELECT user_id FROM sync_rows WHERE t=? AND id=?').get('recipes', 'r1').user_id, fid);
  assert.equal(count(env, 'SELECT COUNT(*) n FROM family_join_codes WHERE created_by=?', uidOf(env, 'owner1')), 0);

  r = await b.call('/family/code/list', {});
  assert.equal(r.status, 200);
  assert.deepEqual(r.json.codes, []);
});

test('member leave keeps the family; the last member leaving moves shared rows back', async () => {
  const env = createEnv();
  const a = new Browser(env), b = new Browser(env, { ip: '203.0.113.16' });
  await signUp(a, 'owner2');
  await signUp(b, 'member2');
  const { fid } = await makeFamily(env, a, b);
  let r = await a.call('/sync', { dev: 'da', since: 0, rows: [row('recipes', 'r2', { id: 'r2', name: 'Dal', _u: 3 }, 3)] });
  assert.equal(r.status, 200);

  r = await b.call('/family/leave', {});
  assert.equal(r.status, 200);
  assert.equal(count(env, 'SELECT COUNT(*) n FROM family_members WHERE family_id=?', fid), 1);
  assert.equal(env.DB.sqlite.prepare('SELECT owner_id FROM families WHERE id=?').get(fid).owner_id, uidOf(env, 'owner2'));

  r = await a.call('/family/leave', {});
  assert.equal(r.status, 200);
  assert.equal(count(env, 'SELECT COUNT(*) n FROM families WHERE id=?', fid), 0);
  assert.equal(env.DB.sqlite.prepare('SELECT user_id FROM sync_rows WHERE t=? AND id=?').get('recipes', 'r2').user_id, uidOf(env, 'owner2'));
});

// L16: deletes win equal-stamp ties in both orders.
test('sync upsert lets deletes win equal stamps in both orders with a deterministic data tie-break', async () => {
  const env = createEnv();
  const a = new Browser(env);
  await signUp(a, 'syncuser');
  const get = (id) => env.DB.sqlite.prepare('SELECT u, del, data FROM sync_rows WHERE user_id=? AND t=? AND id=?').get(uidOf(env, 'syncuser'), 'recipes', id);
  const sync = rows => a.call('/sync', { dev: 'd', since: 0, rows });

  // Put then delete at the same stamp: deleted.
  let r = await sync([row('recipes', 'a', { id: 'a', name: 'A', _u: 500 }, 500)]);
  assert.equal(r.status, 200);
  assert.equal(get('a').del, 0);
  r = await sync([row('recipes', 'a', null, 500, 1)]);
  assert.equal(r.status, 200);
  assert.equal(get('a').del, 1);

  // Delete then put at the same stamp: still deleted.
  r = await sync([row('recipes', 'b', null, 700, 1)]);
  assert.equal(r.status, 200);
  r = await sync([row('recipes', 'b', { id: 'b', name: 'B', _u: 700 }, 700)]);
  assert.equal(r.status, 200);
  assert.equal(get('b').del, 1);

  // Equal stamp puts with different payloads pick the same winner whichever arrives last.
  const small = { id: 'c', name: 'A', _u: 900 }, big = { id: 'c', name: 'Z', _u: 900 };
  await sync([row('recipes', 'c', big, 900)]);
  await sync([row('recipes', 'c', small, 900)]);
  assert.deepEqual(JSON.parse(get('c').data), big);
  await sync([row('recipes', 'd', small, 900)]);
  await sync([row('recipes', 'd', big, 900)]);
  assert.deepEqual(JSON.parse(get('d').data), big);
});

// M2: byte quota with exact deltas, multi-byte data, and family scope.
test('sync byte quota counts stored bytes with exact deltas for inserts, updates and deletes', async () => {
  const v1 = { id: 'q1', name: 'A'.repeat(180), _u: 1 };
  const v2 = { id: 'q2', name: 'B'.repeat(50), _u: 1 };
  const v3 = { id: 'q3', name: 'C'.repeat(10), _u: 1 };
  const b1 = Buffer.byteLength(JSON.stringify(v1)), b2 = Buffer.byteLength(JSON.stringify(v2)), b3 = Buffer.byteLength(JSON.stringify(v3));
  const quota = b1 + b2 + 5;
  const env = createEnv({ SYNC_BYTE_QUOTA: quota });
  const a = new Browser(env);
  await signUp(a, 'quotauser');
  const sync = rows => a.call('/sync', { dev: 'dq', since: 0, rows });
  const used = () => Number(env.DB.sqlite.prepare('SELECT COALESCE(SUM(length(CAST(data AS BLOB))),0) b FROM sync_rows').get().b);
  const storedName = id => JSON.parse(env.DB.sqlite.prepare("SELECT data FROM sync_rows WHERE t='recipes' AND id=?").get(id).data).name;

  let r = await sync([row('recipes', 'q1', v1, 1)]);
  assert.equal(r.status, 200);
  assert.equal(used(), b1);
  r = await sync([row('recipes', 'q2', v2, 1)]);
  assert.equal(r.status, 200);
  assert.equal(used(), b1 + b2);
  assert.ok(used() <= quota);

  // A new row over the cap is refused.
  r = await sync([row('recipes', 'q3', v3, 1)]);
  assert.equal(r.status, 413);
  assert.equal(count(env, "SELECT COUNT(*) n FROM sync_rows WHERE t='recipes' AND id='q3'"), 0);

  // Growing an existing row past the cap is refused; the stored row is unchanged.
  r = await sync([row('recipes', 'q1', { ...v1, name: 'A'.repeat(200) }, 2)]);
  assert.equal(r.status, 413);
  assert.equal(storedName('q1').length, 180);

  // Shrinking an existing row frees bytes, so a smaller new row fits again.
  r = await sync([row('recipes', 'q1', { ...v1, name: 'A' }, 3)]);
  assert.equal(r.status, 200);
  assert.equal(used(), Buffer.byteLength(JSON.stringify({ id: 'q1', name: 'A', _u: 1 })) + b2);
  r = await sync([row('recipes', 'q3', v3, 1)]);
  assert.equal(r.status, 200);

  // Deleting frees bytes and works even when near the cap.
  r = await sync([row('recipes', 'q2', null, 4, 1)]);
  assert.equal(r.status, 200);
  assert.equal(count(env, "SELECT COUNT(*) n FROM sync_rows WHERE t='recipes' AND id='q2' AND del=1"), 1);
});

test('sync byte quota counts UTF-8 bytes, not characters', async () => {
  const v = { id: 'm1', name: '你'.repeat(8), _u: 1 };
  const s = JSON.stringify(v);
  assert.ok(Buffer.byteLength(s) > s.length + 10);
  const env = createEnv({ SYNC_BYTE_QUOTA: s.length + 2 });
  const a = new Browser(env);
  await signUp(a, 'bytesuser');
  const r = await a.call('/sync', { dev: 'dm', since: 0, rows: [row('recipes', 'm1', v, 1)] });
  assert.equal(r.status, 413);
  assert.equal(count(env, "SELECT COUNT(*) n FROM sync_rows WHERE t='recipes'"), 0);
});

test('sync byte quota counts family rows together with the user own rows', async () => {
  const g = { id: 'g1', name: 'Milk', _u: 1 }, rec = { id: 'r1', name: 'Tea', _u: 1 };
  const bg = Buffer.byteLength(JSON.stringify(g)), br = Buffer.byteLength(JSON.stringify(rec));
  assert.ok(bg <= bg + br - 1);
  const env = createEnv({ SYNC_BYTE_QUOTA: bg + br - 1 });
  const a = new Browser(env);
  await signUp(a, 'famquota');
  let r = await a.call('/family/create', { name: 'Shared' });
  const fid = r.json.id;
  r = await a.call('/sync', { dev: 'df', since: 0, rows: [row('groceryList', 'g1', g, 1)] });
  assert.equal(r.status, 200);
  assert.equal(env.DB.sqlite.prepare("SELECT user_id FROM sync_rows WHERE t='groceryList' AND id='g1'").get().user_id, fid);

  r = await a.call('/sync', { dev: 'df', since: 0, rows: [row('recipes', 'r1', rec, 1)] });
  assert.equal(r.status, 413);
  env.SYNC_BYTE_QUOTA = bg + br;
  r = await a.call('/sync', { dev: 'df', since: 0, rows: [row('recipes', 'r1', rec, 1)] });
  assert.equal(r.status, 200);
});

test('corrections and unit profiles are capped per user', async () => {
  const env = createEnv();
  const a = new Browser(env);
  await signUp(a, 'auxuser');
  const uid = uidOf(env, 'auxuser');

  // corr_votes: 500 rows are allowed, the 501st new row is refused, existing rows still pass.
  const dropResult = { items: [], drop: ['milk'] };
  const ins = env.DB.sqlite.prepare('INSERT INTO corr_votes(line_key,rh,user_id,result) VALUES(?,?,?,?)');
  ins.run('line0', sha(JSON.stringify(dropResult)), uid, JSON.stringify(dropResult));
  for (let i = 1; i < 500; i++) ins.run('line' + i, 'h' + i, uid, '{"items":[],"drop":["other"]}');
  let r = await a.call('/corrections/put', { line: 'new line', result: { items: [{ from: 'a', name: 'b', qty: 1, unit: 'g', scale: 1 }], drop: [] } });
  assert.equal(r.status, 413);
  r = await a.call('/corrections/put', { line: 'line0', result: dropResult });
  assert.equal(r.status, 200);
  assert.equal(count(env, 'SELECT COUNT(*) n FROM corr_votes WHERE user_id=?', uid), 500);

  // unit_profiles: same cap, updates to an existing key still pass.
  const insP = env.DB.sqlite.prepare('INSERT INTO unit_profiles(name_key,pc,d) VALUES(?,?,?)');
  for (let i = 0; i < 500; i++) insP.run(uid + ':k' + i, 10, 1);
  r = await a.call('/profile/put', { key: 'brand-new', pc: 50 });
  assert.equal(r.status, 413);
  r = await a.call('/profile/put', { key: 'k1', pc: 60 });
  assert.equal(r.status, 200);
  assert.equal(count(env, 'SELECT COUNT(*) n FROM unit_profiles WHERE name_key=?', uid + ':k1'), 1);
  assert.equal(count(env, 'SELECT COUNT(*) n FROM unit_profiles'), 500);
});

// M14 / L6 / L7: smoke coverage for the remaining Worker routes in this file set.
test('misc routes: profile, corrections, touch, feedback, push, passkey status/remove and signout', async () => {
  const env = createEnv();
  const b = new Browser(env);
  await signUp(b, 'routes');

  let r = await b.call('/auth/available', { u: 'routes' });
  assert.deepEqual(r.json, { free: null });

  r = await b.call('/profile/put', { key: 'onion', pc: 120, d: 0.9 });
  assert.equal(r.status, 200);
  r = await b.call('/profile/get', { key: 'onion' });
  assert.equal(r.status, 200);
  assert.equal(r.json.p.pc, 120);

  r = await b.call('/corrections/put', { line: '1 onion', result: { items: [], drop: ['onion'] } });
  assert.equal(r.json.ok, 1);
  r = await b.call('/corrections/put', { line: '', result: { items: [], drop: ['x'] } });
  assert.equal(r.json.ok, 0);
  r = await b.call('/corrections/get', { keys: ['1 onion', 'missing'] });
  assert.deepEqual(r.json.map['1 onion'], { items: [], drop: ['onion'] });

  r = await b.call('/touch', {});
  assert.equal(r.json.ok, 1);
  assert.ok(env.DB.sqlite.prepare('SELECT last_open FROM users WHERE uk=?').get('routes').last_open > 0);

  r = await b.call('/feedback/status', {});
  assert.equal(r.status, 200);
  r = await b.call('/feedback/save', { action: 'dismissed' });
  assert.equal(r.status, 200);
  assert.equal(r.json.recorded, false);
  r = await b.call('/feedback/save', { action: 'submitted', rating: 5, comment: 'Great app' });
  assert.equal(r.status, 200);
  assert.equal(r.json.recorded, true);
  r = await b.call('/feedback/status', {});
  assert.equal(r.json.asked, true);

  const ep = 'https://updates.push.services.mozilla.com/wpush/v2/abc';
  const sub = { endpoint: ep, keys: { p256dh: 'B'.repeat(40), auth: 'C'.repeat(20) } };
  r = await b.call('/push/save', { sub, tz: 'UTC' });
  assert.equal(r.json.ok, 1);
  assert.equal(count(env, 'SELECT COUNT(*) n FROM push_subs'), 1);
  r = await b.call('/push/save', { sub: { endpoint: 'https://evil.example/x', keys: sub.keys } });
  assert.equal(r.status, 400);
  r = await b.call('/push/delete', { endpoint: ep });
  assert.equal(r.json.ok, 1);
  assert.equal(count(env, 'SELECT COUNT(*) n FROM push_subs'), 0);

  const ins = env.DB.sqlite.prepare('INSERT INTO passkeys(credential_id,user_id,username,label,public_key,counter,transports,created) VALUES(?,?,?,?,?,?,?,?)');
  ins.run('cred-a', uidOf(env, 'routes'), 'routes', 'laptop', 'pk', 0, '[]', Date.now());
  r = await b.call('/passkey', { a: 'status' });
  assert.equal(r.json.list.length, 1);
  assert.equal(r.json.list[0].label, 'laptop');
  r = await b.call('/passkey', { a: 'remove', id: 'cred-a' });
  assert.equal(r.json.ok, 1);
  assert.equal(count(env, 'SELECT COUNT(*) n FROM passkeys'), 0);

  // Recovery codes can be regenerated and the old ones stop working.
  const first = await b.call('/auth/recovery-new', { p: PW });
  assert.equal(first.status, 200);
  assert.equal(first.json.codes.length, 10);
  const oldCodes = (await signUp(new Browser(env, { ip: '203.0.113.70' }), 'otheruser')).recoveryCodes;
  assert.equal(oldCodes.length, 10);
  const x = new Browser(env, { ip: '203.0.113.71' });
  r = await x.call('/auth/signin', { u: 'otheruser', p: PW });
  assert.equal(r.status, 200);
  const regen = await x.call('/auth/recovery-new', { p: PW });
  assert.equal(regen.status, 200);
  r = await new Browser(env, { ip: '203.0.113.72' }).call('/auth/recover', { u: 'otheruser', code: oldCodes[0], p: 'brand-new-password-3' });
  assert.equal(r.status, 401);
  r = await new Browser(env, { ip: '203.0.113.73' }).call('/auth/recover', { u: 'otheruser', code: regen.json.codes[0], p: 'brand-new-password-3' });
  assert.equal(r.status, 200);

  r = await b.call('/auth/signout', {});
  assert.equal(r.json.ok, 1);
  r = await b.call('/auth/verify', { p: PW });
  assert.equal(r.status, 401);
});
