-- Prepd referral schema and runtime queries (v3).
-- Run this whole file once in D1 before turning REFERRAL_ON on:
--   cd worker && npx wrangler d1 execute prepd --remote --file=../handoff/referral-schema.sql
-- The CREATE statements below are the schema. Every runtime query sits in a
-- /*@q name ... */ block comment, so D1 ignores those blocks when you run this
-- file. The Worker reads the same file as text and uses the named blocks.
-- There is no other SQL for referrals anywhere in the source tree.

CREATE TABLE IF NOT EXISTS referral_codes (
  user_id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  share_id TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL,
  rotated_at INTEGER
);

CREATE TABLE IF NOT EXISTS referral_attachments (
  new_user_id TEXT PRIMARY KEY,
  sender_id TEXT NOT NULL,
  code TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  rewarded_at INTEGER
);

CREATE INDEX IF NOT EXISTS idx_referral_attachments_sender
  ON referral_attachments(sender_id, created_at);

CREATE TABLE IF NOT EXISTS referral_events (
  new_user_id TEXT PRIMARY KEY,
  sender_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('pending','confirmed')),
  hold INTEGER NOT NULL DEFAULT 0,
  meals_count INTEGER NOT NULL DEFAULT 0,
  days_count INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  confirm_at INTEGER NOT NULL,
  confirmed_at INTEGER
);

CREATE INDEX IF NOT EXISTS idx_referral_events_sender
  ON referral_events(sender_id, status);

CREATE TABLE IF NOT EXISTS referral_device_limits (
  device_id TEXT NOT NULL,
  action TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY(device_id, action, window_start)
);

CREATE INDEX IF NOT EXISTS idx_referral_device_limits_window
  ON referral_device_limits(window_start);

-- General fixed-window rate-limit counters used by sign-in and other Worker limits (also
-- created lazily by the Worker when missing, and listed in handoff/d1-migrations.sql).
CREATE TABLE IF NOT EXISTS rl (
  k TEXT PRIMARY KEY,
  n INTEGER NOT NULL,
  w INTEGER NOT NULL
);

/*@q code_by_user
SELECT code, share_id FROM referral_codes WHERE user_id = ?
*/

/*@q code_insert
INSERT OR IGNORE INTO referral_codes(user_id, code, share_id, created_at, rotated_at)
VALUES (?, ?, ?, ?, NULL)
*/

/*@q code_update
UPDATE referral_codes SET code = ?, share_id = ?, rotated_at = ? WHERE user_id = ?
*/

/*@q sender_by_code
SELECT user_id, code, share_id FROM referral_codes WHERE code = ?
*/

/*@q sender_by_share
SELECT user_id FROM referral_codes WHERE share_id = ?
*/

/*@q user_by_id
SELECT id, username, uk FROM users WHERE id = ?
*/

/*@q user_family
SELECT family_id FROM family_members WHERE user_id = ?
*/

/*@q user_joined
SELECT created FROM users WHERE id = ?
*/

/*@q attachment_last_sender
SELECT MAX(created_at) AS last_at FROM referral_attachments WHERE sender_id = ?
*/

/*@q attachment_get
SELECT sender_id, rewarded_at FROM referral_attachments WHERE new_user_id = ?
*/

/*@q attachment_mark_rewarded
UPDATE referral_attachments SET rewarded_at = ? WHERE new_user_id = ?
*/

/*@q attachment_insert
INSERT OR IGNORE INTO referral_attachments(new_user_id, sender_id, code, created_at)
SELECT ?, ?, ?, ?
WHERE (SELECT COUNT(*) FROM referral_attachments WHERE sender_id = ? AND created_at >= ?) < 10
  AND (SELECT COUNT(*) FROM referral_attachments WHERE sender_id = ? AND created_at >= ?) < 40
*/

/*@q attachment_sender_day
SELECT COUNT(*) AS n FROM referral_attachments WHERE sender_id = ? AND created_at >= ?
*/

/*@q attachment_sender_week
SELECT COUNT(*) AS n FROM referral_attachments WHERE sender_id = ? AND created_at >= ?
*/

/*@q attachment_24h
SELECT COUNT(*) AS n FROM referral_attachments WHERE sender_id = ? AND created_at >= ?
*/

/*@q events_for_attachments_24h
SELECT COUNT(*) AS n
FROM referral_events e
JOIN referral_attachments a ON a.new_user_id = e.new_user_id
WHERE a.sender_id = ? AND a.created_at >= ?
*/

/*@q event_exists
SELECT 1 AS x FROM referral_events WHERE new_user_id = ? LIMIT 1
*/

/*@q event_insert
INSERT OR IGNORE INTO referral_events(
  new_user_id, sender_id, status, hold, meals_count, days_count, created_at, confirm_at, confirmed_at
) VALUES (?, ?, 'pending', ?, ?, ?, ?, ?, NULL)
*/

/*@q event_confirm_due
UPDATE referral_events
SET status = 'confirmed', confirmed_at = ?
WHERE sender_id = ? AND status = 'pending' AND hold = 0 AND confirm_at <= ?
*/

/*@q event_counts
SELECT
  COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0) AS pending,
  COALESCE(SUM(CASE WHEN status = 'confirmed' THEN 1 ELSE 0 END), 0) AS confirmed
FROM referral_events
WHERE sender_id = ?
*/

/*@q hold_list
SELECT new_user_id, sender_id, created_at, confirm_at FROM referral_events WHERE hold = 1 ORDER BY created_at DESC
*/

/*@q hold_clear
UPDATE referral_events SET hold = 0 WHERE new_user_id = ? AND hold = 1
*/

/*@q hold_release
UPDATE referral_events SET hold = 0
WHERE sender_id = ? AND hold = 1 AND created_at <= ?
*/

/*@q plans_by_user
SELECT data FROM sync_rows WHERE user_id = ? AND t = 'mealPlans' AND del = 0 ORDER BY id LIMIT 1000
*/

/*@q recipes_by_user
SELECT data FROM sync_rows WHERE user_id = ? AND t = 'recipes' AND del = 0 ORDER BY id LIMIT 1000
*/

/*@q delete_events
DELETE FROM referral_events WHERE sender_id = ? OR new_user_id = ?
*/

/*@q event_revoke
DELETE FROM referral_events WHERE new_user_id = ?
*/

/*@q delete_attachments
DELETE FROM referral_attachments WHERE sender_id = ? OR new_user_id = ?
*/

/*@q delete_codes
DELETE FROM referral_codes WHERE user_id = ?
*/

/*@q limit_get
SELECT n FROM referral_device_limits WHERE device_id = ? AND action = ? AND window_start = ?
*/

/*@q limit_upsert
INSERT INTO referral_device_limits(device_id, action, window_start, n)
VALUES (?, ?, ?, 1)
ON CONFLICT(device_id, action, window_start) DO UPDATE SET n = n + 1
RETURNING n
*/

/*@q limit_prune
DELETE FROM referral_device_limits WHERE window_start < ?
*/
