import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { publicReviews } from '../worker/feedback.js';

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

const seed = () => {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE users(id TEXT PRIMARY KEY, username TEXT, email TEXT)');
  db.exec('CREATE TABLE user_feedback(user_id TEXT PRIMARY KEY, asked_at INTEGER NOT NULL, action TEXT NOT NULL, rating INTEGER, comment TEXT)');
  const user = (id, name) => db.prepare('INSERT INTO users(id, username) VALUES (?, ?)').run(id, name);
  const fb = (user_id, at, action, rating, comment) => db.prepare('INSERT INTO user_feedback(user_id, asked_at, action, rating, comment) VALUES (?, ?, ?, ?, ?)').run(user_id, at, action, rating, comment);
  user('u1', 'alice'); user('u2', 'bob'); user('u3', 'carol'); user('u4', 'dave'); user('u5', 'erin');
  fb('u1', 5000, 'submitted', 5, 'Love the pantry count');
  fb('u2', 4000, 'submitted', 4, 'Great week planner');
  fb('u3', 3000, 'submitted', 2, 'Not for me');
  fb('u4', 2000, 'submitted', 1, 'Too slow');
  fb('u5', 1000, 'dismissed', 5, 'Never submitted');
  fb('guest-1', 6000, 'submitted', 5, 'Guest device review');
  fb('u6', 9000, 'submitted', 5, null);
  return { db, env: { DB: d1(db) } };
};

test('public reviews return only submitted 4 and 5 star reviews with a username and text', async () => {
  const { env } = seed();
  const out = await publicReviews(env, { limit: 10 });
  assert.equal(out.total, 2);
  assert.equal(out.next, null);
  assert.deepEqual(out.reviews, [
    { username: 'alice', rating: 5, text: 'Love the pantry count' },
    { username: 'bob', rating: 4, text: 'Great week planner' }
  ]);
  for (const r of out.reviews) {
    assert.deepEqual(Object.keys(r).sort(), ['rating', 'text', 'username']);
  }
});

test('public reviews exclude rows with no matching account or no username', async () => {
  const { db, env } = seed();
  db.prepare('INSERT INTO users(id, username) VALUES (?, ?)').run('u9', '   ');
  db.prepare('INSERT INTO user_feedback(user_id, asked_at, action, rating, comment) VALUES (?, ?, ?, ?, ?)').run('u9', 7000, 'submitted', 5, 'No name');
  const out = await publicReviews(env, {});
  assert.equal(out.total, 2);
  assert.ok(out.reviews.every(r => r.username.trim() && r.rating >= 4));
});

test('public reviews are paged with a cursor and never repeat a row', async () => {
  const { env } = seed();
  const first = await publicReviews(env, { limit: 1 });
  assert.equal(first.reviews.length, 1);
  assert.equal(first.reviews[0].username, 'alice');
  assert.equal(first.total, 2);
  assert.ok(first.next);
  const second = await publicReviews(env, { limit: 1, cursor: first.next });
  assert.equal(second.reviews.length, 1);
  assert.equal(second.reviews[0].username, 'bob');
  assert.equal(second.next, null);
});

test('public reviews cap the page size and reject a bad cursor', async () => {
  const { env } = seed();
  const out = await publicReviews(env, { limit: 500 });
  assert.ok(out.reviews.length <= 12);
  await assert.rejects(() => publicReviews(env, { cursor: 'not-a-cursor' }), e => e.s === 400);
  await assert.rejects(() => publicReviews(env, { cursor: '1; DROP TABLE users' }), e => e.s === 400);
});

test('public reviews fail soft when the feedback table is missing', async () => {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE users(id TEXT PRIMARY KEY, username TEXT)');
  const out = await publicReviews({ DB: d1(db) }, {});
  assert.deepEqual(out, { reviews: [], total: 0, next: null });
});
