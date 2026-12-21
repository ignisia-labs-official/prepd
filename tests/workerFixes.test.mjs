import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { CompressionStream } from 'node:stream/web';
import { gunzipBase64Json, MAX_COMPRESSED_CHARS } from '../worker/sync-gzip.js';

const sqlText = readFileSync(new URL('../handoff/referral-schema.sql', import.meta.url), 'utf8');
const block = name => {
  const m = sqlText.match(new RegExp('/\\*\\s*@q\\s+' + name + '\\s*\\n([\\s\\S]*?)\\*/'));
  if (!m) throw new Error('Missing SQL block: ' + name);
  return m[1].trim();
};
async function gzipB64(text) {
  const bytes = new TextEncoder().encode(text);
  const stream = new Response(bytes).body.pipeThrough(new CompressionStream('gzip'));
  const buf = new Uint8Array(await new Response(stream).arrayBuffer());
  let s = '';
  for (const b of buf) s += String.fromCharCode(b);
  return btoa(s);
}

test('gzip sync envelope decodes JSON and enforces size and format limits', async () => {
  const body = { dev: 'd1', since: 0, rows: [{ t: 'recipes', id: '1', u: 5, d: 0, v: { name: 'Soup', steps: ['stir'] } }] };
  const encoded = await gzipB64(JSON.stringify(body));
  assert.ok(encoded.length < MAX_COMPRESSED_CHARS);
  assert.deepEqual(await gunzipBase64Json(encoded), body);
  await assert.rejects(() => gunzipBase64Json('not base64!'), e => e.s === 400);
  await assert.rejects(() => gunzipBase64Json(encoded, 10), e => e.s === 413);
  const jsonB64 = btoa(JSON.stringify({ a: 1 }));
  await assert.rejects(() => gunzipBase64Json(jsonB64), e => e.s === 400);
});

test('attachment_insert enforces daily and weekly sender caps atomically', () => {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE referral_attachments(new_user_id TEXT PRIMARY KEY, sender_id TEXT NOT NULL, code TEXT NOT NULL, created_at INTEGER NOT NULL)');
  const ins = db.prepare(block('attachment_insert'));
  const t = 1_800_000_000_000, sender = 'sender1';
  const add = (id, at) => ins.run(id, sender, 'ABCD2345', at, sender, at - 86400000, sender, at - 7 * 86400000).changes;
  for (let i = 0; i < 9; i++) assert.equal(add('old' + i, t - 1000), 1);
  assert.equal(add('new1', t), 1);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM referral_attachments').get().n, 10);
  assert.equal(add('new2', t), 0);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM referral_attachments').get().n, 10);

  const db2 = new DatabaseSync(':memory:');
  db2.exec('CREATE TABLE referral_attachments(new_user_id TEXT PRIMARY KEY, sender_id TEXT NOT NULL, code TEXT NOT NULL, created_at INTEGER NOT NULL)');
  const ins2 = db2.prepare(block('attachment_insert'));
  const add2 = (id, at) => ins2.run(id, sender, 'ABCD2345', at, sender, at - 86400000, sender, at - 7 * 86400000).changes;
  const raw = db2.prepare('INSERT INTO referral_attachments(new_user_id, sender_id, code, created_at) VALUES(?,?,?,?)');
  for (let i = 0; i < 9; i++) raw.run('d' + i, sender, 'ABCD2345', t - 1000);
  for (let i = 0; i < 30; i++) raw.run('w' + i, sender, 'ABCD2345', t - 2 * 86400000);
  assert.equal(db2.prepare('SELECT COUNT(*) n FROM referral_attachments').get().n, 39);
  assert.equal(add2('new1', t), 1);
  assert.equal(add2('new2', t), 0);
  assert.equal(db2.prepare('SELECT COUNT(*) n FROM referral_attachments').get().n, 40);
});

test('public share reads are capped', () => {
  assert.match(block('plans_by_user'), /LIMIT\s+\d+/i);
  assert.match(block('recipes_by_user'), /LIMIT\s+\d+/i);
});
