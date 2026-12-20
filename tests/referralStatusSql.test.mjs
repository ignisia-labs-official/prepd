import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const sqlText = readFileSync(new URL('../handoff/referral-schema.sql', import.meta.url), 'utf8');
const block = name => {
  const m = sqlText.match(new RegExp('/\\*\\s*@q\\s+' + name + '\\s*\\n([\\s\\S]*?)\\*/'));
  if (!m) throw new Error('Missing SQL block: ' + name);
  return m[1].trim();
};

test('user_joined returns the account creation time', () => {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE users(id TEXT PRIMARY KEY, created INTEGER)');
  db.prepare('INSERT INTO users(id, created) VALUES (?, ?)').run('u1', 123);
  assert.equal(db.prepare(block('user_joined')).get('u1').created, 123);
  assert.equal(db.prepare(block('user_joined')).get('nope'), undefined);
});

test('attachment_last_sender returns the newest attributed signup, or null', () => {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE referral_attachments(new_user_id TEXT PRIMARY KEY, sender_id TEXT, created_at INTEGER)');
  const ins = db.prepare('INSERT INTO referral_attachments(new_user_id, sender_id, created_at) VALUES (?, ?, ?)');
  ins.run('n1', 's1', 100);
  ins.run('n2', 's1', 300);
  assert.equal(db.prepare(block('attachment_last_sender')).get('s1').last_at, 300);
  assert.equal(db.prepare(block('attachment_last_sender')).get('s2').last_at, null);
});

test('every SQL block referenced by REQUIRED exists', () => {
  const src = readFileSync(new URL('../worker/referral.js', import.meta.url), 'utf8');
  const list = src.match(/const REQUIRED = \[([\s\S]*?)\];/);
  assert.ok(list, 'REQUIRED list found');
  const names = [...list[1].matchAll(/'([a-z0-9_]+)'/g)].map(m => m[1]);
  assert.ok(names.includes('user_joined') && names.includes('attachment_last_sender'));
  for (const n of names) assert.doesNotThrow(() => block(n), `block ${n}`);
});
