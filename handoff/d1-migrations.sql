-- Prepd D1 safety migrations (idempotent). Run once in D1 before/after deploying:
--   cd worker && npx wrangler d1 execute prepd --remote --file=../handoff/d1-migrations.sql
-- Database name is `prepd`. Safe to run more than once.

-- Rate-limit counters (also created lazily by the Worker when missing).
CREATE TABLE IF NOT EXISTS rl (
  k TEXT PRIMARY KEY,
  n INTEGER NOT NULL,
  w INTEGER NOT NULL
);

-- One family per user. If this fails because duplicates already exist, remove the
-- duplicate family_members rows first, then run this file again.
CREATE UNIQUE INDEX IF NOT EXISTS idx_family_members_user
  ON family_members(user_id);

-- Legacy username-invite table. The app no longer creates rows here; the table may be
-- absent on newer databases, and account deletion cleans it up when present.
CREATE TABLE IF NOT EXISTS family_invites (
  id TEXT PRIMARY KEY,
  family_id TEXT,
  family_name TEXT,
  from_user TEXT,
  to_user TEXT,
  created INTEGER,
  invited_by TEXT
);
