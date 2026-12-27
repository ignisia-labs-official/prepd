-- Prepd Worker reminders. Additive migration: it creates new tables and copies existing
-- account subscriptions. The old push_subs and push_state tables stay in place for rollback.
-- Run once before deploying the Worker code:
--   cd worker && npx wrangler d1 execute prepd --remote --file=../handoff/reminders-worker.sql
-- No SQL is stored in JavaScript. This file is the only schema for Worker reminders.

CREATE TABLE IF NOT EXISTS reminder_subs (
  id TEXT PRIMARY KEY,
  owner_key TEXT NOT NULL,
  user_id TEXT,
  guest_hash TEXT,
  endpoint TEXT NOT NULL UNIQUE,
  sub TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_reminder_subs_owner
  ON reminder_subs(owner_key, active);

CREATE UNIQUE INDEX IF NOT EXISTS idx_reminder_subs_guest
  ON reminder_subs(guest_hash) WHERE guest_hash IS NOT NULL;

CREATE TABLE IF NOT EXISTS reminder_state (
  owner_key TEXT PRIMARY KEY,
  next_due_at INTEGER,
  tz TEXT NOT NULL DEFAULT 'UTC',
  lang TEXT NOT NULL DEFAULT 'en',
  local_minute INTEGER NOT NULL DEFAULT 1080,
  days TEXT,
  max_per_week INTEGER NOT NULL DEFAULT 3,
  sent TEXT NOT NULL DEFAULT '[]',
  ignored INTEGER NOT NULL DEFAULT 0,
  counted INTEGER NOT NULL DEFAULT 0,
  summary TEXT,
  summary_at INTEGER,
  last_open_at INTEGER,
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_reminder_state_due
  ON reminder_state(next_due_at);

-- Copy existing account subscriptions. These start at 18:00 in their saved time zone.
INSERT OR IGNORE INTO reminder_subs(id, owner_key, user_id, guest_hash, endpoint, sub, active, created, updated)
SELECT
  lower(hex(randomblob(16))),
  'u:' || s.user_id,
  s.user_id,
  NULL,
  s.endpoint,
  s.sub,
  1,
  CAST(strftime('%s', 'now') AS INTEGER) * 1000,
  CAST(strftime('%s', 'now') AS INTEGER) * 1000
FROM push_subs s
WHERE s.endpoint IS NOT NULL AND s.sub IS NOT NULL AND s.user_id IS NOT NULL;

-- Copy reminder state where one exists, then add defaults for the remaining subscriptions.
INSERT OR IGNORE INTO reminder_state(owner_key, tz, lang, local_minute, days, max_per_week, sent, ignored, counted, created, updated)
SELECT
  'u:' || p.user_id,
  COALESCE((SELECT s.tz FROM push_subs s WHERE s.user_id = p.user_id AND s.tz IS NOT NULL AND s.tz != '' ORDER BY s.rowid DESC LIMIT 1), 'UTC'),
  'en',
  1080,
  NULL,
  3,
  COALESCE(p.sent, '[]'),
  COALESCE(p.ignored, 0),
  COALESCE(p.counted, 0),
  CAST(strftime('%s', 'now') AS INTEGER) * 1000,
  CAST(strftime('%s', 'now') AS INTEGER) * 1000
FROM push_state p
WHERE p.user_id IN (SELECT user_id FROM push_subs WHERE endpoint IS NOT NULL AND sub IS NOT NULL AND user_id IS NOT NULL);

INSERT OR IGNORE INTO reminder_state(owner_key, tz, lang, local_minute, days, max_per_week, sent, ignored, counted, created, updated)
SELECT
  'u:' || s.user_id,
  COALESCE((SELECT s2.tz FROM push_subs s2 WHERE s2.user_id = s.user_id AND s2.tz IS NOT NULL AND s2.tz != '' ORDER BY s2.rowid DESC LIMIT 1), 'UTC'),
  'en',
  1080,
  NULL,
  3,
  '[]',
  0,
  0,
  CAST(strftime('%s', 'now') AS INTEGER) * 1000,
  CAST(strftime('%s', 'now') AS INTEGER) * 1000
FROM push_subs s
WHERE s.endpoint IS NOT NULL AND s.sub IS NOT NULL AND s.user_id IS NOT NULL
GROUP BY s.user_id;

-- Account deletion already removes the user row. Clean up the new reminder rows in the same statement.
CREATE TRIGGER IF NOT EXISTS trg_users_delete_reminders
AFTER DELETE ON users
BEGIN
  DELETE FROM reminder_subs WHERE user_id = OLD.id OR owner_key = 'u:' || OLD.id;
  DELETE FROM reminder_state WHERE owner_key = 'u:' || OLD.id;
END;
