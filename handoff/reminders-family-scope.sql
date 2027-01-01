-- Prepd Worker reminders: runtime read queries for the scheduler.
-- Shared rows (pantryItems, mealPlans, recipes, groceryList) are stored under the
-- family id once an account belongs to a family. No SQL is stored in JavaScript.

/* @q family_ids
SELECT DISTINCT user_id, family_id
FROM family_members
WHERE user_id IN (SELECT value FROM json_each(?1));
*/

/* @q own_rows
SELECT user_id, t, id, data, st
FROM sync_rows
WHERE user_id IN (SELECT value FROM json_each(?1))
  AND del = 0
  AND t IN ('settings', 'features', 'pantryItems', 'mealPlans', 'recipes');
*/

/* @q family_rows
SELECT user_id, t, id, data, st
FROM sync_rows
WHERE user_id IN (SELECT value FROM json_each(?1))
  AND del = 0
  AND t IN ('pantryItems', 'mealPlans', 'recipes');
*/
