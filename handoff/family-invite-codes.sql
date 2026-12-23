-- Prepd Family invite codes (additive to families, family_members and family_invites).
-- Run this whole file once in D1 before deploying the Worker routes that use it:
--   cd worker && npx wrangler d1 execute prepd --remote --file=../handoff/family-invite-codes.sql
-- The CREATE statements below are the schema. Runtime statements live in named @q block
-- comments, so D1 ignores them when this file is run. Worker code reads this same file
-- as text and uses the named blocks. There is no other SQL for family invite codes.

CREATE TABLE IF NOT EXISTS family_join_codes (
  code TEXT PRIMARY KEY,
  family_id TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created INTEGER NOT NULL,
  expires INTEGER NOT NULL,
  used INTEGER NOT NULL DEFAULT 0,
  used_by TEXT,
  used_at INTEGER
);

CREATE INDEX IF NOT EXISTS idx_family_join_codes_family
  ON family_join_codes(family_id, used, expires);

-- One family per user. Join and leave run in single batches so this cannot be raced.
CREATE UNIQUE INDEX IF NOT EXISTS idx_family_members_user
  ON family_members(user_id);

CREATE INDEX IF NOT EXISTS idx_family_join_codes_created
  ON family_join_codes(created_by, created);

/*@q member_by_user
SELECT fm.family_id, fm.role, f.name AS family_name, f.owner_id
FROM family_members fm
JOIN families f ON f.id = fm.family_id
WHERE fm.user_id = ?
*/

/*@q owner_family
SELECT f.id, f.name
FROM family_members fm
JOIN families f ON f.id = fm.family_id
WHERE fm.user_id = ? AND fm.role = 'owner'
*/

/*@q join_code_insert
INSERT INTO family_join_codes(code, family_id, created_by, created, expires)
VALUES (?, ?, ?, ?, ?)
*/

/*@q join_codes_active
SELECT code, family_id, created, expires
FROM family_join_codes
WHERE family_id = ? AND used = 0 AND expires > ?
ORDER BY created DESC
LIMIT 20
*/

/*@q join_codes_count_active
SELECT COUNT(*) AS n
FROM family_join_codes
WHERE family_id = ? AND used = 0 AND expires > ?
*/

/*@q join_code_revoke
DELETE FROM family_join_codes
WHERE code = ? AND family_id = ?
*/

/*@q join_codes_purge_family
DELETE FROM family_join_codes
WHERE family_id = ? AND (used = 1 OR expires <= ?)
*/

/*@q join_code_lookup
SELECT code, family_id, created, expires, used
FROM family_join_codes
WHERE code = ?
*/

/*@q join_code_consume
UPDATE family_join_codes
SET used = 1, used_by = ?, used_at = ?
WHERE code = ? AND used = 0 AND expires > ?
*/

/*@q member_insert
INSERT INTO family_members(family_id, user_id, role, joined)
SELECT ?1, ?2, ?3, ?4
WHERE EXISTS (SELECT 1 FROM family_join_codes WHERE code = ?5 AND used = 1 AND used_by = ?2)
*/

/*@q family_by_id
SELECT id, name FROM families WHERE id = ?
*/

/*@q join_codes_delete_family
DELETE FROM family_join_codes WHERE family_id = ?
*/

/*@q join_codes_delete_user
DELETE FROM family_join_codes WHERE created_by = ? OR used_by = ?
*/
