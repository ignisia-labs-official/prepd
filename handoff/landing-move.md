# Landing move handoff

The landing page now lives in the main app repo and deploys with it on one domain.

- App: `https://go-prepd.vercel.app/`
- Landing: `https://go-prepd.vercel.app/landing/`
- Vercel project: `smartkitchen` (`prj_tj28hqGha5q7epng2wMsrByPXCMj`), publish root = repo root.

## Source of truth

Edit the landing in `singhameek/prepd-landing`, then run from that repo:

```bash
node sync-to-app.mjs ../prepd/landing
```

This copies `index.html`, `assets/`, `brand/`, and `og-image.jpg` into `prepd/landing/` and writes `prepd/landing/GENERATED.md`. Do not edit the copy by hand. `robots.txt` and `sitemap.xml` are not copied; the app root owns them.

## What changed

- `landing/`: landing HTML, CSS, JS, images, favicon, `og-image.jpg`, and `GENERATED.md`. Landing keeps its own `assets/site.css` and `assets/app.js`; the app does not import them. Asset paths are relative.
- `vercel.json`: `cleanUrls: true`; redirect `/landing` -> `/landing/` (308) so relative landing assets resolve; SPA catch-all rewrite `/((?!landing(?:/|$)).*)` to `/index` (the `.html` form is a redirect under `cleanUrls`); `/landing`, `/landing/`, and `/landing/*.html` use `Cache-Control: no-cache, must-revalidate`; unhashed landing assets use `public, max-age=3600`; CSP allows Google Fonts CSS and font files.
- `sw.js`: at the time of the landing move the cache name was `sk-v66` (it is now `sk-v77`, with network-first app assets and HTML-only navigation caching); requests and cache puts under `/landing` are skipped before `respondWith`; `landing/index.html` is not precached; activate deletes all older caches (including `sk-v64` and `sk-v65`) and keeps `skipWaiting` and `clients.claim`.
- Service worker offline fixes: `vendor/dexie.js` is now precached (the app imports it on boot), and cached responses are served without `content-encoding` / `content-length` headers because Vercel sends brotli and Cache API stores decoded bodies. The navigation fallback returns the cached shell even when the network fetch fails or returns a non-ok response.
- `boot.js`: strips only `ref` from the query string with `history.replaceState` before the app, router, or referral code reads the URL. `invite`, `perf`, other params, and the hash are kept. No page redirect exists in the app, so later reloads and auth flows no longer see `ref`. Sign-up and sign-in use in-page sheets and XHR only.
- Landing links to the app use `?ref=landing`. Both the app and landing load `/_vercel/insights/script.js` (same origin, allowed by CSP) and the Vercel project has Web Analytics enabled. Analytics counts `/` and `/landing` as separate pages.
- Search: landing canonical and `og:url` are `https://go-prepd.vercel.app/landing/`; `og:image` and `twitter:image` are `https://go-prepd.vercel.app/landing/og-image.jpg`; JSON-LD URLs point to `https://go-prepd.vercel.app/`; no old-domain text remains in the landing repo or copy.
- Root `sitemap.xml` lists `/` and `/landing/`; root `robots.txt` and landing repo `robots.txt` point to `https://go-prepd.vercel.app/sitemap.xml`.
- Referral work from `1c95c19` is unchanged (`worker/`, `referral.js`, schema, and flag stay as shipped).

## Landing repo

The same landing edits are committed to `singhameek/prepd-landing` (`d1e2573`): `index.html`, `assets/early.js`, `sync-to-app.mjs`, `README.md`, `robots.txt`, `sitemap.xml`. The inline `classList.add('js')` script moved to `assets/early.js` so the app CSP can stay without inline scripts.

## Deploy trigger

Vercel deploys `singhameek/prepd` `main` automatically to `go-prepd.vercel.app`. Vercel blocks commits authored by an unlinked bot account, so owner-authored follow-up commits were used to trigger production deploys. Keep future commits on `main` authored by a GitHub account linked to Vercel.

## Checks after deploy

```bash
for u in / /landing /landing/ /landing/index.html /settings /landing/nope; do
  curl -sSI "https://go-prepd.vercel.app$u" | tr -d '\r' | grep -iE '^HTTP/|^location:|^cache-control:'
done
curl -s https://go-prepd.vercel.app/robots.txt
curl -s https://go-prepd.vercel.app/sitemap.xml
curl -s https://go-prepd.vercel.app/landing/ | grep -E 'canonical|og:url|_vercel/insights|ref=landing'
```

Expected: `/` returns 200; `/landing` returns 308 to `/landing/`; `/landing/` returns 200 with no redirect and `no-cache, must-revalidate`; `/landing/index.html` redirects to `/landing/`; `/landing/nope` is 404; `/settings` serves the app; landing assets have `max-age=3600`.

## Roll back

1. In Vercel, roll back the `smartkitchen` production deployment to the last deployment before this change. This restores `/` and removes `/landing/` from the live site at once.
2. In Git, revert the landing-move commits in `singhameek/prepd` (remove `landing/`, `sitemap.xml`, `handoff/landing-move.md`; restore `vercel.json`, `sw.js`, `boot.js`, `robots.txt`) and commit `d1e2573` in `singhameek/prepd-landing`.
3. Service worker rollback: the reverted `sw.js` brings back `sk-v65`; the next visit updates the worker and its activate step deletes `sk-v66`. Browsers may need one reload to take the old worker.
4. The old landing domain redirect is owned by another chat and is not touched by this rollback.
