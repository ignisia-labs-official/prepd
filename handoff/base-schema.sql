-- Prepd base D1 schema (documentation and fresh-database bootstrap, idempotent).
-- This mirrors the base tables that the Worker queries and that tests/helpers/localWorker.mjs
-- creates for local runs. It changes no existing data: every statement is CREATE ... IF NOT EXISTS.
-- Feature tables have their own migration files:
--   handoff/reminders-worker.sql    reminder_subs, reminder_state (+ trigger on users)
--   handoff/referral-schema.sql     referral_codes, referral_attachments, referral_events, referral_device_limits, rl
--   handoff/family-invite-codes.sql family_join_codes (+ indexes)
--   handoff/d1-migrations.sql       rl, family_invites, idx_family_members_user
--   handoff/audit-hardening.sql     indexes added by the audit
-- Safe to run on an empty or existing database:
--   cd worker && npx wrangler d1 execute prepd --remote --file=../handoff/base-schema.sql

CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, username TEXT NOT NULL, uk TEXT NOT NULL UNIQUE, pw TEXT NOT NULL, created INTEGER, last_open INTEGER, consent INTEGER, terms_v TEXT);
CREATE TABLE IF NOT EXISTS sessions(h TEXT PRIMARY KEY, user_id TEXT NOT NULL, exp INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sync_rows(user_id TEXT NOT NULL, t TEXT NOT NULL, id TEXT NOT NULL, u REAL NOT NULL, del INTEGER NOT NULL DEFAULT 0, data TEXT, st REAL NOT NULL, dev TEXT, PRIMARY KEY(user_id, t, id));
CREATE TABLE IF NOT EXISTS rl(k TEXT PRIMARY KEY, n INTEGER NOT NULL, w INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS passkeys(credential_id TEXT PRIMARY KEY, user_id TEXT NOT NULL, username TEXT, label TEXT, public_key TEXT, counter INTEGER DEFAULT 0, transports TEXT, created INTEGER);
CREATE TABLE IF NOT EXISTS push_subs(endpoint TEXT PRIMARY KEY, user_id TEXT NOT NULL, sub TEXT, tz TEXT);
CREATE TABLE IF NOT EXISTS push_state(user_id TEXT PRIMARY KEY, sent TEXT, ignored INTEGER DEFAULT 0, counted INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS corr_votes(line_key TEXT NOT NULL, rh TEXT NOT NULL, user_id TEXT NOT NULL, result TEXT NOT NULL, PRIMARY KEY(line_key, rh, user_id));
CREATE TABLE IF NOT EXISTS unit_profiles(name_key TEXT PRIMARY KEY, pc INTEGER, d INTEGER);
CREATE TABLE IF NOT EXISTS families(id TEXT PRIMARY KEY, name TEXT NOT NULL, owner_id TEXT, created INTEGER);
CREATE TABLE IF NOT EXISTS family_members(family_id TEXT NOT NULL, user_id TEXT NOT NULL, role TEXT NOT NULL, joined INTEGER NOT NULL, PRIMARY KEY(family_id, user_id));
CREATE TABLE IF NOT EXISTS family_invites(id TEXT PRIMARY KEY, family_id TEXT, family_name TEXT, from_user TEXT, to_user TEXT, created INTEGER, invited_by TEXT);
CREATE TABLE IF NOT EXISTS user_feedback(user_id TEXT PRIMARY KEY, asked_at INTEGER, action TEXT, rating INTEGER, comment TEXT);
CREATE TABLE IF NOT EXISTS recipe_uses(recipe_id TEXT NOT NULL, user_id TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(recipe_id, user_id));
CREATE TABLE IF NOT EXISTS recovery_codes(user_id TEXT NOT NULL, code_hash TEXT NOT NULL, created INTEGER NOT NULL, used_at INTEGER, PRIMARY KEY(user_id, code_hash));
CREATE TABLE IF NOT EXISTS signup_events(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL UNIQUE, created INTEGER NOT NULL, source TEXT, invite_code TEXT, invited INTEGER NOT NULL DEFAULT 0);

CREATE UNIQUE INDEX IF NOT EXISTS idx_family_members_user ON family_members(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_user_exp ON sessions(user_id, exp);
CREATE INDEX IF NOT EXISTS idx_rl_w ON rl(w);
CREATE INDEX IF NOT EXISTS idx_user_feedback_reviews ON user_feedback(asked_at DESC, user_id);
CREATE INDEX IF NOT EXISTS idx_sync_rows_user_st ON sync_rows(user_id, st);
