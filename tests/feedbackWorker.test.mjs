import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { feedbackStatus, feedbackSave } from '../worker/feedback.js';

const DAY = 86400000;
const d1 = db => ({
  prepare(sql) {
    let args = [];
    const stmt = {
      bind(...p) { args = p; return stmt; },
      async first() { return db.prepare(sql).get(...args); },
      async run() { const r = db.prepare(sql).run(...args); return { meta: { changes: Number(r.changes) } }; },
      async all() { return { results: db.prepare(sql).all(...args) }; }
    };
    return stmt;
  }
});
const withTable = () => {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE users(id TEXT PRIMARY KEY, created INTEGER)');
  db.exec('CREATE TABLE user_feedback(user_id TEXT PRIMARY KEY, asked_at INTEGER NOT NULL, action TEXT NOT NULL, rating INTEGER, comment TEXT)');
  return { db, env: { DB: d1(db) } };
};
const withOutTable = () => {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE users(id TEXT PRIMARY KEY, created INTEGER)');
  return { db, env: { DB: d1(db) } };
};

test('missing user_feedback table fails soft for status and save', async () => {
  const { db, env } = withOutTable();
  db.prepare('INSERT INTO users(id, created) VALUES (?, ?)').run('u1', Date.now() - 30 * DAY);
  assert.deepEqual(await feedbackStatus(env, 'u1'), { available: false, asked: false, eligible: false, joinedAt: db.prepare('SELECT created FROM users WHERE id=?').get('u1').created });
  assert.deepEqual(await feedbackSave(env, 'u1', { action: 'dismissed' }), { ok: false, available: false, recorded: false });
});

test('eligibility needs an account at least 7 days old and not yet asked', async () => {
  const { db, env } = withTable();
  const now = Date.now();
  db.prepare('INSERT INTO users(id, created) VALUES (?, ?)').run('young', now - 6 * DAY);
  db.prepare('INSERT INTO users(id, created) VALUES (?, ?)').run('old', now - 7 * DAY);
  db.prepare('INSERT INTO users(id, created) VALUES (?, ?)').run('asked', now - 30 * DAY);
  db.prepare('INSERT INTO user_feedback(user_id, asked_at, action, rating, comment) VALUES (?, ?, ?, ?, ?)').run('asked', now - DAY, 'dismissed', null, null);

  const young = await feedbackStatus(env, 'young');
  assert.equal(young.available, true);
  assert.equal(young.asked, false);
  assert.equal(young.eligible, false);

  const old = await feedbackStatus(env, 'old');
  assert.equal(old.available, true);
  assert.equal(old.asked, false);
  assert.equal(old.eligible, true);

  const asked = await feedbackStatus(env, 'asked');
  assert.equal(asked.available, true);
  assert.equal(asked.asked, true);
  assert.equal(asked.eligible, false);
});

test('submitted feedback is saved once and the first answer is preserved', async () => {
  const { db, env } = withTable();
  db.prepare('INSERT INTO users(id, created) VALUES (?, ?)').run('u1', Date.now() - 30 * DAY);
  const first = await feedbackSave(env, 'u1', { action: 'submitted', rating: 5, comment: '  Great\n\tapp  ' });
  assert.deepEqual(first, { ok: true, available: true, recorded: true });
  assert.equal((await feedbackStatus(env, 'u1')).asked, true);
  assert.equal((await feedbackStatus(env, 'u1')).eligible, false);
  const row = db.prepare('SELECT * FROM user_feedback WHERE user_id=?').get('u1');
  assert.equal(row.action, 'submitted');
  assert.equal(row.rating, 5);
  assert.equal(row.comment, 'Great app');

  const second = await feedbackSave(env, 'u1', { action: 'submitted', rating: 1, comment: 'second' });
  assert.deepEqual(second, { ok: true, available: true, recorded: false });
  const kept = db.prepare('SELECT * FROM user_feedback WHERE user_id=?').get('u1');
  assert.equal(kept.rating, 5);
  assert.equal(kept.comment, 'Great app');
});

test('dismissed and declined actions record the ask with no rating or comment', async () => {
  const { db, env } = withTable();
  db.prepare('INSERT INTO users(id, created) VALUES (?, ?)').run('d', Date.now() - 30 * DAY);
  db.prepare('INSERT INTO users(id, created) VALUES (?, ?)').run('x', Date.now() - 30 * DAY);
  assert.equal((await feedbackSave(env, 'd', { action: 'dismissed', rating: 5, comment: 'ignored' })).recorded, true);
  assert.equal((await feedbackSave(env, 'x', { action: 'declined' })).recorded, true);
  const d = db.prepare('SELECT * FROM user_feedback WHERE user_id=?').get('d');
  const x = db.prepare('SELECT * FROM user_feedback WHERE user_id=?').get('x');
  assert.equal(d.action, 'dismissed');
  assert.equal(d.rating, null);
  assert.equal(d.comment, null);
  assert.equal(x.action, 'declined');
  assert.equal(x.rating, null);
  assert.equal(x.comment, null);
  assert.equal((await feedbackStatus(env, 'd')).asked, true);
  assert.equal((await feedbackStatus(env, 'x')).asked, true);
});

test('invalid action and rating are rejected with 400', async () => {
  const { env } = withTable();
  for (const action of ['', 'sent', null, 5]) {
    await assert.rejects(() => feedbackSave(env, 'u1', { action }), e => e.s === 400);
  }
  for (const rating of [0, 6, 2.5, 'five', null, undefined]) {
    await assert.rejects(() => feedbackSave(env, 'u1', { action: 'submitted', rating }), e => e.s === 400 && /rating/i.test(e.message));
  }
});

test('comments are cleaned and cut to 500 characters', async () => {
  const { db, env } = withTable();
  db.prepare('INSERT INTO users(id, created) VALUES (?, ?)').run('u1', Date.now() - 30 * DAY);
  const long = 'a'.repeat(600);
  assert.equal((await feedbackSave(env, 'u1', { action: 'submitted', rating: 4, comment: long })).recorded, true);
  const row = db.prepare('SELECT comment FROM user_feedback WHERE user_id=?').get('u1');
  assert.equal(row.comment.length, 500);
  assert.equal(row.comment, 'a'.repeat(500));
});

test('no migration DDL for user_feedback is committed in worker source', () => {
  for (const f of ['worker/feedback.js', 'worker/index.js']) {
    const src = readFileSync(new URL('../' + f, import.meta.url), 'utf8');
    assert.ok(!/(CREATE\s+TABLE|ALTER\s+TABLE|CREATE\s+INDEX)[^;]*user_feedback/i.test(src), f);
  }
});
