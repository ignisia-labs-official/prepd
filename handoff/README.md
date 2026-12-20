# Invite friends handoff (v3)

The feature is behind one flag, `REFERRAL_ON`, in `worker/wrangler.toml`. It ships off (`"0"`). The client asks `/cloud/referral/flag`; when the flag is off, the Settings entry point, `?invite=` handling, and all referral routes are hidden or return 404.

## SQL file

All referral SQL is in one file: [`referral-schema.sql`](referral-schema.sql). The top of the file has the `CREATE TABLE` / `CREATE INDEX` statements. Every runtime query is inside a `/*@q name ... */` comment, so D1 ignores it when the owner runs the file, and the Worker reads the same file as text.

Run it once, before turning the flag on:

```bash
cd worker
npx wrangler d1 execute prepd --remote --file=../handoff/referral-schema.sql
```

## Data model

Codes are created for new accounts at sign-up when the flag is on. Existing accounts get their code the first time they open Invite friends.

- `referral_codes`: one row per account. `user_id` (PK), current 8-character `code` (unique, uppercase letters and digits), current `share_id` (unique, unguessable), `created_at`, `rotated_at`. Rotating replaces both `code` and `share_id`, so old invite links and old share links stop resolving.
- `referral_attachments`: one row per new account (`new_user_id` PK). Stores `sender_id` (sender account id), the `code` used, `created_at`, and `rewarded_at` (set once when the reward event is created). Storing `sender_id` means rotating the sender's code does not break existing attachments. `rewarded_at` makes "one reward event per account, ever" permanent even if the owner later deletes the event to revoke it.
- `referral_events`: one row per new account (`new_user_id` PK). `sender_id`, `status` (`pending` or `confirmed`), `hold` (0 or 1), `meals_count`, `days_count`, `created_at`, `confirm_at` (created + 48 hours), `confirmed_at`.
- `referral_device_limits`: fixed-window rate-limit counters keyed by `(device_id, action, window_start)`. The device id is a random local id. IP buckets use separate rows with an `ip:` prefix and are never joined with the device id.

No email, phone, contacts, location, or link-open history is stored. Link opens live only in the browser's local storage (`prepd_invite`: first and last code and time, kept 7 days). The server stores no record of who opened a link, when, or how often.

## What to deploy

1. Run the SQL above.
2. Deploy the Worker with the new `worker/referral.js`, `worker/errors.js`, `worker/index.js`, `handoff/referral-schema.sql`, and the Text rule in `worker/wrangler.toml`:

   ```bash
   cd worker
   npx wrangler deploy
   ```

   Keep `REFERRAL_ON = "0"` for this deploy. The Text rule bundles the `.sql` file into the Worker.
3. Deploy the site (commit to `main`; Vercel builds `app.js`, `cloud.js`, `referral.js`, `sw.js`, `index.html`, `legal.js`, `help.js`). The new service-worker cache version is `sk-v65`.

## Turn the flag on

After the SQL is applied and the Worker and site are live, set the single flag in `worker/wrangler.toml`:

```toml
REFERRAL_ON = "1"
```

Then deploy the Worker again with `cd worker && npx wrangler deploy`. No client deploy is needed for the flag. Until then the feature is invisible.

## Reward check (3 meals on 2 days)

- The client sends no counts. After every `/sync`, the Worker reads the new account's live `mealPlans` rows from `sync_rows` (`t = 'mealPlans'`, `del = 0`), for the account id and, if the account is in a family, the family id too.
- A meal counts when its `data` JSON has a valid `YYYY-MM-DD` date and a non-empty `recipeId`.
- The reward event is created once (`new_user_id` primary key) when at least 3 valid meals exist on at least 2 different dates.
- The event starts `pending` with `confirm_at = created_at + 48h`. It becomes `confirmed` automatically when 48 hours have passed and `hold = 0`; this is applied on `/referral/status`, `/referral/share`, and `/touch`. A held event stays `pending` until cleared.
- The shared week plan reads the sender's live recipes and meal plans, including family-shared rows when the sender is in a family.
- Sender counts are `pending` and `confirmed` event counts. Rewards are computed from `confirmed` each time the client reads status: 1 = leaf badge, 3 = three colour themes, 5 = extra share card style. Deleting or revoking an event lowers the count and removes the rewards. No unlock is stored as a one-way flag. The attachment keeps `rewarded_at`, so a revoked event is not created again on later syncs.

## Cheat guards and limits

- One attachment and one reward per new account, enforced by `new_user_id` primary keys. One sender per new account.
- Self-invite (same account id or same username) is ignored at sign-up.
- Sender limits: 10 attachments in a trailing 24 hours and 40 in a trailing 7 days. Over the limit, the account is still created but no attachment is stored.
- Rate limits: code lookup 30/hour per device and 60/hour per IP (separate rows); sign-up with a code 10/day per device and 30/day per IP (separate rows). The device limit allows more than one account on a shared device.
- Burst hold: when the sender has at least 5 attachments in the last 24 hours and fewer than half of those accounts (including the new one) have reached the reward bar, the new event is created with `hold = 1`. There is no screen for the hold; it only stays pending.

## Clear a hold

The exact statements are the `hold_list`, `hold_clear`, and `event_revoke` blocks in `referral-schema.sql`. No SQL is copied into this note.

1. Copy the statement from the `hold_list` block in `referral-schema.sql` and run it to list held events (`new_user_id`, `sender_id`, `created_at`, `confirm_at`):

   ```bash
   cd worker
   npx wrangler d1 execute prepd --remote --command "<hold_list statement>"
   ```

2. Copy the statement from the `hold_clear` block, replace its `?` with the `new_user_id` from step 1, and run it:

   ```bash
   cd worker
   npx wrangler d1 execute prepd --remote --command "<hold_clear statement with the id>"
   ```

3. The event stays `pending` until it is 48 hours old and the sender next opens the app, loads invite status, or opens a share link. It then confirms automatically because `hold` is 0.

## Revoke a confirmed reward

Copy the statement from the `event_revoke` block in `referral-schema.sql`, replace its `?` with the `new_user_id`, and run it with the same `wrangler d1 execute` command. The sender's confirmed count drops on the next status read, so the badge, themes and card style are removed. `rewarded_at` on the attachment stops the event from being created again.
