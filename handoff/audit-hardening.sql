-- Prepd audit hardening indexes (idempotent, additive only). No table data is changed:
-- only CREATE INDEX IF NOT EXISTS statements. Safe to run on the live D1 before or after
-- deploying the Worker:
--   cd worker && npx wrangler d1 execute prepd --remote --file=../handoff/audit-hardening.sql
-- Run it more than once if you like; existing indexes are left alone.

-- Sessions: login lookup by hash, and the prune query
-- (DELETE FROM sessions WHERE user_id=? AND h NOT IN (SELECT h ... ORDER BY exp DESC LIMIT ?)).
CREATE INDEX IF NOT EXISTS idx_sessions_user_exp ON sessions(user_id, exp);

-- Rate-limit table: pruning old windows (DELETE FROM rl WHERE w < ?).
CREATE INDEX IF NOT EXISTS idx_rl_w ON rl(w);

-- Public review feed: WHERE action='submitted' ... ORDER BY f.asked_at DESC, f.user_id ASC.
CREATE INDEX IF NOT EXISTS idx_user_feedback_reviews ON user_feedback(asked_at DESC, user_id);

-- Sync pull deltas: WHERE user_id=? AND st>? ORDER BY st.
CREATE INDEX IF NOT EXISTS idx_sync_rows_user_st ON sync_rows(user_id, st);
