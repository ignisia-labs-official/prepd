// Local Worker + D1 test harness for Prepd sync tests.
// Runs the real worker fetch handler against an in-memory SQLite database (node:sqlite)
// with a small D1-compatible adapter. Nothing here talks to production.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

// Node cannot import .sql files as text modules, but Wrangler (and D1 deploys) can. Teach Node
// the same thing so the real worker/index.js runs unchanged in tests. Passkeys are not used by
// these sync tests, so @simplewebauthn/server falls back to inert stubs when worker/node_modules
// is not installed and `npm test` still runs from a fresh checkout.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === '@simplewebauthn/server') {
      try { return nextResolve(specifier, context); }
      catch {
        const stub = ['generateRegistrationOptions', 'verifyRegistrationResponse', 'generateAuthenticationOptions', 'verifyAuthenticationResponse'].map(n => `export const ${n}=()=>({});`).join('');
        return { url: 'data:text/javascript,' + encodeURIComponent(stub), shortCircuit: true };
      }
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.endsWith('.sql')) {
      const text = readFileSync(fileURLToPath(url), 'utf8');
      return { format: 'module', source: 'export default ' + JSON.stringify(text) + ';', shortCircuit: true };
    }
    return nextLoad(url, context);
  }
});
const worker = (await import('../../worker/index.js')).default;

const here = p => new URL(p, import.meta.url);
const SQL_REFERRAL = readFileSync(here('../../handoff/referral-schema.sql'), 'utf8');
const SQL_FAMILY = readFileSync(here('../../handoff/family-invite-codes.sql'), 'utf8');

// Base tables used by the Worker. The owner's D1 database has these already; sync_rows/users/sessions
// columns come from the queries in worker/index.js. Only test data lives here.
export const BASE_SCHEMA = `
CREATE TABLE users(id TEXT PRIMARY KEY, username TEXT NOT NULL, uk TEXT NOT NULL UNIQUE, pw TEXT NOT NULL, created INTEGER, last_open INTEGER, consent INTEGER, terms_v TEXT);
CREATE TABLE sessions(h TEXT PRIMARY KEY, user_id TEXT NOT NULL, exp INTEGER NOT NULL);
CREATE TABLE sync_rows(user_id TEXT NOT NULL, t TEXT NOT NULL, id TEXT NOT NULL, u REAL NOT NULL, del INTEGER NOT NULL DEFAULT 0, data TEXT, st REAL NOT NULL, dev TEXT, PRIMARY KEY(user_id, t, id));
CREATE INDEX idx_sync_rows_user_st ON sync_rows(user_id, st);
CREATE TABLE rl(k TEXT PRIMARY KEY, n INTEGER NOT NULL, w INTEGER NOT NULL);
CREATE TABLE passkeys(credential_id TEXT PRIMARY KEY, user_id TEXT NOT NULL, username TEXT, label TEXT, public_key TEXT, counter INTEGER DEFAULT 0, transports TEXT, created INTEGER);
CREATE TABLE push_subs(endpoint TEXT PRIMARY KEY, user_id TEXT NOT NULL, sub TEXT, tz TEXT);
CREATE TABLE push_state(user_id TEXT PRIMARY KEY, sent TEXT, ignored INTEGER DEFAULT 0, counted INTEGER DEFAULT 0);
CREATE TABLE corr_votes(line_key TEXT NOT NULL, rh TEXT NOT NULL, user_id TEXT NOT NULL, result TEXT NOT NULL, PRIMARY KEY(line_key, rh, user_id));
CREATE TABLE unit_profiles(name_key TEXT PRIMARY KEY, pc INTEGER, d INTEGER);
CREATE TABLE families(id TEXT PRIMARY KEY, name TEXT NOT NULL, owner_id TEXT, created INTEGER);
CREATE TABLE family_members(family_id TEXT NOT NULL, user_id TEXT NOT NULL, role TEXT NOT NULL, joined INTEGER NOT NULL, PRIMARY KEY(family_id, user_id));
CREATE UNIQUE INDEX idx_family_members_user ON family_members(user_id);
CREATE TABLE family_invites(id TEXT PRIMARY KEY, family_id TEXT, family_name TEXT, from_user TEXT, to_user TEXT, created INTEGER, invited_by TEXT);
CREATE TABLE user_feedback(user_id TEXT PRIMARY KEY, asked_at INTEGER, action TEXT, rating INTEGER, comment TEXT);
CREATE TABLE recipe_uses(recipe_id TEXT NOT NULL, user_id TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(recipe_id, user_id));
CREATE TABLE recovery_codes(user_id TEXT NOT NULL, code_hash TEXT NOT NULL, created INTEGER NOT NULL, used_at INTEGER, PRIMARY KEY(user_id, code_hash));
CREATE TABLE signup_events(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL UNIQUE, created INTEGER NOT NULL, source TEXT, invite_code TEXT, invited INTEGER NOT NULL DEFAULT 0);
`;

const BAD_PARAM = v => v === undefined || typeof v === 'boolean' || typeof v === 'bigint';
function bindArgs(args) {
  return args.map(v => {
    if (v === null) return null;
    if (typeof v === 'number') return Number.isFinite(v) ? v : null;
    if (typeof v === 'string') return v;
    if (BAD_PARAM(v)) throw new Error('D1_TYPE_ERROR: unsupported bind value ' + typeof v);
    return String(v);
  });
}

class Stmt {
  constructor(db, sql, args = []) { this.db = db; this.sql = sql; this.args = args; }
  bind(...args) { return new Stmt(this.db, this.sql, args); }
  stmt() {
    let s;
    try { s = this.db.sqlite.prepare(this.sql); } catch (e) { throw new Error('D1 prepare failed: ' + e.message + ' :: ' + this.sql.slice(0, 200)); }
    const args = bindArgs(this.args);
    return { s, args };
  }
  first(col) {
    const { s, args } = this.stmt();
    const row = s.get(...args);
    if (!row) return null;
    const out = { ...row };
    return col ? out[col] : out;
  }
  all() {
    const { s, args } = this.stmt();
    const rows = s.all(...args).map(r => ({ ...r }));
    return { results: rows, success: true, meta: { duration: 0, changes: 0, last_row_id: 0, rows_read: rows.length, rows_written: 0 } };
  }
  run() {
    const { s, args } = this.stmt();
    const r = s.run(...args);
    return { results: [], success: true, meta: { duration: 0, changes: Number(r.changes || 0), last_row_id: Number(r.lastInsertRowid || 0), rows_read: 0, rows_written: Number(r.changes || 0) } };
  }
  raw() { return this.all().results.map(r => Object.values(r)); }
}

export class LocalD1 {
  constructor() {
    this.sqlite = new DatabaseSync(':memory:');
    this.sqlite.exec(BASE_SCHEMA);
    this.sqlite.exec(SQL_REFERRAL);
    this.sqlite.exec(SQL_FAMILY);
  }
  prepare(sql) { return new Stmt(this, String(sql)); }
  async batch(stmts) {
    const out = [];
    this.sqlite.exec('BEGIN');
    try {
      for (const st of stmts) {
        if (!(st instanceof Stmt)) throw new Error('batch expects prepared statements');
        const isSelect = /^\s*(SELECT|WITH)\b/i.test(st.sql);
        out.push(isSelect ? st.all() : st.run());
      }
      this.sqlite.exec('COMMIT');
    } catch (e) {
      try { this.sqlite.exec('ROLLBACK'); } catch { }
      throw e;
    }
    return out;
  }
  async exec(sql) { this.sqlite.exec(String(sql)); return { count: 0, duration: 0 }; }
  rowCount(table, where = '', ...args) {
    return this.sqlite.prepare(`SELECT COUNT(*) n FROM ${table} ${where}`).get(...args).n;
  }
}

export function createEnv(overrides = {}) {
  const DB = overrides.DB || new LocalD1();
  // RL_* bindings are left unset on purpose: when they are missing the Worker applies the same
  // limits in local memory (auth 10, api 300, write 30 per 60 s), which is what wrangler.toml sets.
  return {
    DB,
    TOKEN_SECRET: 'test-only-token-secret-0123456789abcdef',
    ALLOWED_ORIGINS: 'https://go-prepd.vercel.app',
    ...overrides
  };
}

const API_ORIGIN = 'https://prepd.ameeksinghv.workers.dev';
const WEB_ORIGIN = 'https://go-prepd.vercel.app';

// Simulates one browser profile: keeps its own cookie jar and IP, and calls the Worker fetch handler.
export class Browser {
  constructor(env, { ip = '203.0.113.10', cookie = '' } = {}) {
    this.env = env; this.ip = ip; this.cookie = cookie; this.calls = 0;
  }
  async raw(path, body, { headers = {}, method = 'POST' } = {}) {
    this.calls++;
    const h = {
      'Content-Type': 'application/json',
      Origin: WEB_ORIGIN,
      'CF-Connecting-IP': this.ip,
      ...headers
    };
    if (this.cookie) h.Cookie = 'prepd_sess=' + this.cookie;
    const req = new Request(API_ORIGIN + path, { method, headers: h, body: method === 'POST' ? (typeof body === 'string' ? body : JSON.stringify(body ?? {})) : undefined });
    const res = await worker.fetch(req, this.env, {});
    const set = res.headers.get('Set-Cookie');
    if (set) {
      const m = /prepd_sess=([^;]*)/.exec(set);
      if (m) this.cookie = m[1] || '';
    }
    let json = null;
    try { json = await res.json(); } catch { }
    return { status: res.status, json, headers: res.headers };
  }
  async call(path, body) { return this.raw(path, body); }
}

export const sleep = ms => new Promise(r => setTimeout(r, ms));

// Test account helper: creates an account, keeping the session cookie in this Browser.
export async function signUp(browser, username, password = 'test-password-123') {
  const r = await browser.call('/auth/signup', { u: username, p: password, age13: true, agree: true, v: '2026-01-01' });
  if (r.status !== 200) throw new Error('signup failed: ' + r.status + ' ' + JSON.stringify(r.json));
  return r.json;
}
export async function signIn(browser, username, password = 'test-password-123') {
  const r = await browser.call('/auth/signin', { u: username, p: password });
  if (r.status !== 200) throw new Error('signin failed: ' + r.status + ' ' + JSON.stringify(r.json));
  return r.json;
}

// A row as cloud.js collectDelta() sends it. `u` is the client edit time; `v` is the stored record.
export const row = (t, id, v, u = Date.now(), d = 0) => ({ t, id: String(id), u, d, v: d ? null : v });

export function recipe(id, name, extra = {}, u = Date.now()) {
  return row('recipes', id, { id: Number(id), name, text: '', ingredients: [], steps: [], servings: 2, _u: u, ...extra }, u);
}
