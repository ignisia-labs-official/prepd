import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { register } from 'node:module';

const sqlText = readFileSync(new URL('../handoff/referral-schema.sql', import.meta.url), 'utf8');
// The Worker imports the schema file as text (a Wrangler Text rule). Teach Node the same thing
// so tests can call worker/referral.js directly.
const loader = `import { readFileSync } from 'node:fs';
export async function load(url, context, nextLoad) {
  if (url.endsWith('.sql')) return { format: 'module', shortCircuit: true, source: 'export default ' + JSON.stringify(readFileSync(new URL(url), 'utf8')) };
  return nextLoad(url, context);
}`;
register('data:text/javascript,' + encodeURIComponent(loader));
const ref = await import('../worker/referral.js');

const DAY = 86400000;
class Stmt {
  constructor(db, sql, args = []) { this.db = db; this.sql = sql; this.args = args; }
  bind(...args) { return new Stmt(this.db, this.sql, args); }
  async first(...extra) {
    const row = this.db.prepare(this.sql).get(...this.args, ...extra);
    return row === undefined ? null : row;
  }
  async all(...extra) {
    return { success: true, results: this.db.prepare(this.sql).all(...this.args, ...extra) };
  }
  async run(...extra) {
    const r = this.db.prepare(this.sql).run(...this.args, ...extra);
    return { success: true, meta: { changes: Number(r.changes) } };
  }
}
function makeEnv() {
  const db = new DatabaseSync(':memory:');
  db.exec(sqlText.split(/\n\/\*@q /)[0]);
  db.exec(`
    CREATE TABLE users(id TEXT PRIMARY KEY, username TEXT, uk TEXT, created INTEGER);
    CREATE TABLE family_members(user_id TEXT NOT NULL PRIMARY KEY, family_id TEXT NOT NULL);
    CREATE TABLE sync_rows(user_id TEXT NOT NULL, t TEXT NOT NULL, id TEXT NOT NULL, data TEXT, del INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(user_id, t, id));
  `);
  return { env: { REFERRAL_ON: '1', DB: { prepare: sql => new Stmt(db, sql) } }, db };
}
function seedUser(db, id, username, created) {
  db.prepare('INSERT INTO users(id, username, uk, created) VALUES (?,?,?,?)').run(id, username, username.toLowerCase(), created);
}

test('held referral events are released after 7 days and then confirm', async () => {
  const { env, db } = makeEnv();
  const now = Date.now();
  seedUser(db, 's1', 'sender1', now - 30 * DAY);
  seedUser(db, 'n_old', 'invitee1', now - 10 * DAY);
  seedUser(db, 'n_new', 'invitee2', now - 5 * DAY);
  const ins = db.prepare('INSERT INTO referral_events(new_user_id, sender_id, status, hold, meals_count, days_count, created_at, confirm_at, confirmed_at) VALUES (?,?,?,?,?,?,?,?,NULL)');
  ins.run('n_old', 's1', 'pending', 1, 3, 2, now - 8 * DAY, now - 6 * DAY);
  ins.run('n_new', 's1', 'pending', 1, 3, 2, now - 1 * DAY, now + 1 * DAY);
  const s = await ref.referralStatus(env, 's1');
  assert.equal(s.confirmed, 1);
  assert.equal(s.pending, 1);
  const oldRow = db.prepare('SELECT status, hold, confirmed_at FROM referral_events WHERE new_user_id=?').get('n_old');
  assert.equal(oldRow.hold, 0);
  assert.equal(oldRow.status, 'confirmed');
  assert.ok(oldRow.confirmed_at > 0);
  const newRow = db.prepare('SELECT status, hold FROM referral_events WHERE new_user_id=?').get('n_new');
  assert.equal(newRow.hold, 1);
  assert.equal(newRow.status, 'pending');
});

test('referralAfterSync counts only the invitee own plans, not family-shared plans', async () => {
  const { env, db } = makeEnv();
  const now = Date.now();
  seedUser(db, 's1', 'sender1', now - 30 * DAY);
  seedUser(db, 'n1', 'invitee1', now - 2 * DAY);
  db.prepare('INSERT INTO referral_attachments(new_user_id, sender_id, code, created_at, rewarded_at) VALUES (?,?,?,?,NULL)').run('n1', 's1', 'ABCD2345', now);
  db.prepare('INSERT INTO family_members(user_id, family_id) VALUES (?,?)').run('n1', 'fam1');
  const insPlan = db.prepare('INSERT INTO sync_rows(user_id, t, id, data, del) VALUES (?,?,?,?,0)');
  const plan = (id, date, recipeId) => JSON.stringify({ id, date, recipeId });
  insPlan.run('fam1', 'mealPlans', 'f1', plan(1, '2026-12-20', 1));
  insPlan.run('fam1', 'mealPlans', 'f2', plan(2, '2026-12-21', 1));
  insPlan.run('fam1', 'mealPlans', 'f3', plan(3, '2026-12-21', 2));
  await ref.referralAfterSync(env, 'n1');
  assert.equal(db.prepare('SELECT COUNT(*) c FROM referral_events').get().c, 0, 'family plans alone must not qualify');
  assert.equal(db.prepare('SELECT rewarded_at FROM referral_attachments WHERE new_user_id=?').get('n1').rewarded_at, null);
  insPlan.run('n1', 'mealPlans', 'o1', plan(10, '2026-12-22', 5));
  insPlan.run('n1', 'mealPlans', 'o2', plan(11, '2026-12-23', 5));
  insPlan.run('n1', 'mealPlans', 'o3', plan(12, '2026-12-23', 6));
  await ref.referralAfterSync(env, 'n1');
  const ev = db.prepare('SELECT * FROM referral_events WHERE new_user_id=?').get('n1');
  assert.ok(ev, 'own plans create the reward event');
  assert.equal(ev.meals_count, 3);
  assert.equal(ev.days_count, 2);
  assert.equal(ev.status, 'pending');
  assert.ok(db.prepare('SELECT rewarded_at FROM referral_attachments WHERE new_user_id=?').get('n1').rewarded_at > 0);
});

test('malformed invite codes do not consume signup-gate quota', async () => {
  const { env, db } = makeEnv();
  for (let i = 0; i < 40; i++) await ref.referralSignupGate(env, 'not-a-code', 'device_aaaaaaaaaaaaaaaa', '198.51.100.7');
  assert.equal(db.prepare("SELECT COUNT(*) c FROM referral_device_limits WHERE action='signup_code'").get().c, 0);
});

test('rotating device ids cannot get past the signup-gate IP cap', async () => {
  const { env } = makeEnv();
  const ip = '203.0.113.55';
  let ok = 0, limited = 0;
  for (let i = 0; i < 35; i++) {
    const dev = 'device_' + String(i).padStart(12, '0');
    try { await ref.referralSignupGate(env, 'ABCD2345', dev, ip); ok++; }
    catch (e) { if (e.s === 429) limited++; else throw e; }
  }
  assert.equal(ok, 30);
  assert.equal(limited, 5);
});

test('one device is capped per day even when the IP changes', async () => {
  const { env } = makeEnv();
  const dev = 'device_same_device_0001';
  let ok = 0, limited = 0;
  for (let i = 0; i < 14; i++) {
    try { await ref.referralSignupGate(env, ['ABCD2345'], dev, '203.0.113.' + (10 + i)); ok++; }
    catch (e) { if (e.s === 429) limited++; else throw e; }
  }
  assert.equal(ok, 10);
  assert.equal(limited, 4);
});

test('referralShare rate-limits share reads per IP', async () => {
  const { env } = makeEnv();
  const id = 'A'.repeat(24);
  let notFound = 0, limited = 0;
  for (let i = 0; i < 125; i++) {
    try { await ref.referralShare(env, id, '198.51.100.99'); }
    catch (e) { if (e.s === 404) notFound++; else if (e.s === 429) limited++; else throw e; }
  }
  assert.equal(notFound, 120);
  assert.equal(limited, 5);
  let other = null;
  try { await ref.referralShare(env, id, '198.51.100.100'); } catch (e) { other = e.s; }
  assert.equal(other, 404, 'another IP is not blocked');
});
