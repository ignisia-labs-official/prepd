# Invite friends handoff (v4)

Invite friends is behind one flag, `REFERRAL_ON`, in `worker/wrangler.toml`. It is now set to `"1"` (on). The client asks `/cloud/referral/flag`; when the flag is off, the Settings invite section, reminder toggle, `?invite=` handling, prompt, and all referral routes are hidden or return 404.

## SQL file

All referral SQL is in one file: [`referral-schema.sql`](referral-schema.sql). The top of the file has the `CREATE TABLE` / `CREATE INDEX` statements. Every runtime query is inside a `/*@q name ... */` comment, so D1 ignores it when the owner runs the file, and the Worker reads the same file as text.

Apply it before deploying the Worker that has `REFERRAL_ON = "1"`:

```bash
cd worker
npx wrangler d1 execute prepd --remote --file=../handoff/referral-schema.sql
```

The Worker now also reads the `user_joined` and `attachment_last_sender` blocks from this file. An older Worker without those blocks omits `joinedAt` and `lastInviteAt`; the invite prompt then stays hidden (it fails closed).

Also apply the general migration file to D1 `prepd` (database name `prepd`, Worker `prepd`). It adds the unique index on `family_members(user_id)` and the `rl` rate-limit table:

```bash
cd worker
npx wrangler d1 execute prepd --remote --file=../handoff/d1-migrations.sql
```

Two newer tables are created lazily by the Worker on first use, so no manual migration is required for them (`rl` is also created lazily, but the migration file creates it up front):

```sql
CREATE TABLE IF NOT EXISTS recovery_codes(user_id TEXT NOT NULL, code_hash TEXT NOT NULL, created INTEGER NOT NULL, used_at INTEGER, PRIMARY KEY(user_id, code_hash));
CREATE TABLE IF NOT EXISTS signup_events(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL UNIQUE, created INTEGER NOT NULL, source TEXT, invite_code TEXT, invited INTEGER NOT NULL DEFAULT 0);
```

## Data model

Codes are created for new accounts at sign-up when the flag is on. Existing accounts get their code the first time they open Invite friends.

- `referral_codes`: one row per account. `user_id` (PK), current 8-character `code` (unique, uppercase letters and digits), current `share_id` (unique, unguessable), `created_at`, `rotated_at`. Rotating replaces both `code` and `share_id`, so old invite links and old share links stop resolving.
- `referral_attachments`: one row per new account (`new_user_id` PK). Stores `sender_id` (sender account id), the `code` used, `created_at`, and `rewarded_at` (set once when the reward event is created). Storing `sender_id` means rotating the sender's code does not break existing attachments. `rewarded_at` makes "one reward event per account, ever" permanent even if the owner later deletes the event to revoke it.
- `referral_events`: one row per new account (`new_user_id` PK). `sender_id`, `status` (`pending` or `confirmed`), `hold` (0 or 1), `meals_count`, `days_count`, `created_at`, `confirm_at` (created + 48 hours), `confirmed_at`.
- `referral_device_limits`: fixed-window rate-limit counters keyed by `(device_id, action, window_start)`. The device id is a random local id. IP buckets use separate rows with an `ip:` prefix and are never joined with the device id.
- `recovery_codes`: lazily created. One row per unused/used recovery code per account: `user_id`, `code_hash` (HMAC-SHA256 with the server secret, never the code), `created`, `used_at` (null until used). Codes are 10 single-use codes shown once at sign-up or when regenerated in Settings. Reset marks the code used, changes the password hash, and deletes all sessions. Regenerating requires the current password and replaces all old codes.
- `signup_events`: lazily created. One row per account: `user_id` (unique), `created`, `source` (sanitized referral label from `?ref=` or `direct`/`invite`), `invite_code`, `invited` (0/1). Used for signup tracking and deleted with the account.

No email, phone, contacts, location, or link-open history is stored. Link opens live only in the browser's local storage (`prepd_invite`: first and last code and time, kept 7 days; `prepd_ref`: referral label from a link until sign-up). The server stores no record of who opened a link, when, or how often.

## What to deploy

1. Apply the SQL above (including the new blocks).
2. Deploy the Worker with the new `worker/referral.js`, `worker/recovery.js`, `worker/index.js`, `worker/wrangler.toml`, `handoff/referral-schema.sql`, and the Text rule in `worker/wrangler.toml`:

   ```bash
   cd worker
   npx wrangler deploy
   ```

   `REFERRAL_ON = "1"` is committed, so this deploy turns the feature on. To deploy quietly first, temporarily set it to `"0"`, deploy, verify, then set `"1"` and deploy again.

   Set the Worker secrets before deploying: `TOKEN_SECRET` (existing), `TURNSTILE_SECRET` (required: sign-in and sign-up fail closed with 503 when it is missing; use `TURNSTILE_OPTIONAL=1` only for local development or tests), and `PROXY_SECRET` (required for real per-visitor IP limits). Set the same value as `PROXY_SECRET` on Worker `prepd` and as `PREPD_PROXY_SECRET` in Vercel. `vercel.json` routes `/cloud/*` to `https://prepd.ignisialabs.workers.dev/*` and adds it as the `x-prepd-proxy` request header. Without the matching Vercel value, `/cloud` requests return 403. Without `PROXY_SECRET` on the Worker, forwarded visitor IP headers are ignored and all Vercel traffic shares one egress IP bucket.
3. Deploy the site (commit to the site repo; Vercel builds `app.js`, `inviteNudge.js`, `inviteRewards.js`, `receiptParser.js`, `cloud.js`, `referral.js`, `boot.js`, `sw.js`, `i18n.js`, `translate.js`, `translate-worker.js`, `recipeFinder.js`, `diet.js`, `saver.js`, `ingredientParser.js`, `ingredient-engine.js`, `index.html`, `legal.js`, `help.js`, and `lang/*.json`). The service-worker cache version is `sk-v77`. The service worker uses network-first for navigations and app assets, with the cache only as an offline fallback; a navigation response is cached only when its content type is `text/html`. App asset links are root-absolute (`/boot.js`, `/app.js`, `/sw.js`, `/manifest.webmanifest`, icons). `vercel.json` CSP `connect-src` now also allows `api.codetabs.com`, `corsproxy.io` and `api.cors.lol`.

## Turn the flag off (rollback)

Set `REFERRAL_ON = "0"` in `worker/wrangler.toml` and run `cd worker && npx wrangler deploy`. No client deploy is needed. While off, the client hides the invite section, reminder toggle, prompt and `?invite=` handling.

## Invite reminder

- `/referral/status` and `/referral/rotate` also return `joinedAt` (`users.created`) and `lastInviteAt` (newest `referral_attachments.created_at` for the sender).
- With `REFERRAL_ON=1`, the app shows an "Invite a friend" sheet on app open when the signed-in account is more than 24 hours old, no attributed signup or successful Share/Copy happened in the last 7 days, the prompt is not snoozed, and it is not disabled.
- Closing the sheet snoozes it for 7 days. Settings has an "Invite reminder" toggle that blocks it permanently on that device.
- Prompt state is local only in IndexedDB `appSettings` key `device_inviteNudge`: `{ disabled, snoozeUntil, lastSharedAt }`. No new server storage is added.
- Deploy the Worker before turning the flag on. An older Worker omits `joinedAt`, so the prompt stays hidden.

The prompt check runs once per app open after account sync, and only when no sheet is open. Share and Copy in the invite sheet record `lastSharedAt` on success. A failed copy, cancelled share, sheet open, or code rotation does not count.

## Reward check (3 meals on 2 days)

- The client sends no counts. After every `/sync`, the Worker reads the new account's live `mealPlans` rows stored under the account's own user id from `sync_rows` (`t = 'mealPlans'`, `del = 0`). Family-shared rows are not counted.
- A meal counts when its `data` JSON has a valid `YYYY-MM-DD` date and a non-empty `recipeId`.
- The reward event is created once (`new_user_id` primary key) when at least 3 valid meals exist on at least 2 different dates.
- The event starts `pending` with `confirm_at = created_at + 48h`. It becomes `confirmed` automatically when 48 hours have passed and `hold = 0`; this is applied on `/referral/status`, `/referral/share`, and `/touch`. A held event is released automatically 7 days after it was created (`hold` cleared) and then confirms on the next check.
- The shared week plan reads the sender's live recipes and meal plans, including family-shared rows when the sender is in a family.
- Sender counts are `pending` and `confirmed` event counts. Rewards are computed from `confirmed` each time the client reads status:
  - 1 confirmed friend: leaf badge on the account card and 3 colour themes (Peach, Cream, Ember).
  - 2 confirmed friends: 3 more colour themes (Sunset, Ocean, Forest).
  - 3 confirmed friends: Menu style for the shared week plan card.
  - 5 confirmed friends: gold avatar ring and gold leaf badge.
- Deleting or revoking an event lowers the count and removes the rewards. No unlock is stored as a one-way flag. The attachment keeps `rewarded_at`, so a revoked event is not created again on later syncs.

## Recovery codes and password reset

- Sign-up returns 10 recovery codes once (`XXXXX-XXXXX`, 32-character alphabet without ambiguous characters, ~50 bits each). The app shows them with Copy all / Download right after account creation, before the passkey offer.
- The Worker stores only `HMAC-SHA256(secret, "rc:" + userId + ":" + code)` in `recovery_codes`.
- `POST /auth/recover` takes `{u, code, p}`: it looks up the user, matches an unused hash, marks it used, updates the password hash, and deletes all sessions and all passkeys. Rate-limited with the auth bucket and a per-username bucket.
- `POST /auth/recovery-new` requires the current password, replaces all existing codes, and returns new ones.
- "Forgot password?" now offers "Use a recovery code" or "Use a passkey" (when the browser supports passkeys). Settings → Account has "Recovery codes" to view/regenerate after confirming the password.
- Codes are deleted with the account. Treat the codes like passwords: anyone with a code can reset the password.
- Adding a passkey in Settings or right after sign-up asks for the current account password. `/passkey` `reg-options` and `reg-verify` re-check it and return 403 when it is wrong.

## Signup tracking

- `boot.js` reads `?ref=` from the landing URL before removing it, sanitizes it to `[a-z0-9_-]{1,40}`, and saves it in `localStorage.prepd_ref`.
- `cloud.signUp` sends that `ref` (plus the invite code when the referral flag is on).
- `/auth/signup` stores one row in `signup_events`: `source` = sanitized `ref`, else `invite` when an invite code was sent, else `direct`; `invite_code`; `invited` = 1 when the account was attached to a sender.
- After a successful sign-up the client also sends a Vercel Web Analytics event `signup` with `{ source }` (no personal data).

## Recipe sharing removed

- Removed from the client: "Share recipes without your name" toggle (Settings and welcome), Send recipe button, Recipe inbox, recipe hash links (`#r=`, `#recipe=`), and community recipe lookup/use on recipe import.
- Removed from the Worker: `/recipes/share`, `/recipes/get`, `/recipes/find`, `/recipes/use`, `/shared/counts`, `/inbox/send`, `/inbox/list`, `/inbox/delete`, `/ingredient/known`. Account deletion verifies the password, deletes the account's legacy `recipes_public`/`recipe_ings` rows and `shared_inbox` rows when those tables exist, and deletes `recovery_codes`/`signup_events`.
- Kept: family sharing, shared week plans (`?invite=`), and private per-user corrections and unit weights (used only to improve matching for that account).

## Recipe search fallbacks

- `recipeFinder.js` now tries our allowlisted `/api/fetch` and `api.allorigins.win/raw` at once, then (after 1.5 s if neither answers) races `api.allorigins.win/get`, `api.codetabs.com/v1/proxy/?quest=`, `corsproxy.io/?url=` and `api.cors.lol/?url=`. Losing requests are aborted, and allorigins JSON `{contents}` responses are unwrapped.
- JSON-LD parsing now finds recipes nested under `@graph`, `mainEntity`, `mainEntityOfPage` and `itemListElement`, handles `HowToSection`/`HowToStep` instructions, and falls back to microdata (`itemprop="recipeIngredient"`).
- Search adds spelling variants, shorter queries, HTML search pages, and more path exclusions. If allorigins is down, the other relays keep search working; update `vercel.json` CSP `connect-src` when adding any new relay.

## Other changes in this release

- Languages: only the six most-spoken languages are offered: English, Chinese (Simplified), Hindi, Spanish, Arabic (right-to-left), French. Larger NLLB model removed; each language uses its compact Opus model. `i18n.js` retries failed dynamic translations, times out catalog/model fetches, and applies `dir="rtl"` for Arabic.
- Ingredient detail: fixed at High (full list). The selector in Settings and the saved `detail` preference are gone.
- Ingredient engine: hardened against non-string input, huge/NaN quantities, control and bidi characters, prototype-key names, oversized names and inputs. Self-tests still pass (152).
- Diet and allergy checks: expanded hidden-ingredient rules, plant-milk/butter exclusions, label-safe phrases ("gluten-free", "vegan", "dairy-free"), custom avoids with Unicode/plurals, and optional `uncertain` flags for unknown items under strict mode. Labelled corpus test passes 299/299.
- Receipt scanning: `receiptParser.js` is pure/testable. Photos are upscaled when small, contrast-stretched, and locally thresholded; OCR runs with PSM 6 and automatically retries a second pass on the thresholded image when lines are few or confidence is low. Lines are deduped and merged by confidence.
- App speed: Settings no longer awaits network calls before rendering (invite status refresh is background, status/push checks run in parallel); startup does not wait for referral init unless the URL has an `?invite=` code, and language initialization is capped at 120 ms before first paint.

## Cheat guards and limits

- One attachment and one reward per new account, enforced by `new_user_id` primary keys. One sender per new account.
- Self-invite (same account id or same username) is ignored at sign-up.
- Sender limits: 10 attachments in a trailing 24 hours and 40 in a trailing 7 days. Over the limit, the account is still created but no attachment is stored.
- Rate limits: code lookup 30/hour per device and 60/hour per IP; sign-up with a code 10/day per device and 30/day per IP; shared plan reads (`/referral/share`) 120/hour per IP. IP and device buckets are enforced independently and the IP bucket is charged first, so changing the device id cannot raise or reset the IP allowance. Malformed invite codes do not use sign-up-gate quota.
- Burst hold: when the sender has at least 5 attachments in the last 24 hours and fewer than half of those accounts (including the new one) have reached the reward bar, the new event is created with `hold = 1`. There is no screen for the hold; it stays pending until cleared manually or released automatically after 7 days.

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

3. The event stays `pending` until it is 48 hours old and the sender next opens the app, loads invite status, or opens a share link. It then confirms automatically because `hold` is 0. Held events also release automatically 7 days after creation.

## Revoke a confirmed reward

Copy the statement from the `event_revoke` block in `referral-schema.sql`, replace its `?` with the `new_user_id`, and run it with the same `wrangler d1 execute` command. The sender's confirmed count drops on the next status read, so the badge, themes and card style are removed. `rewarded_at` on the attachment stops the event from being created again.
