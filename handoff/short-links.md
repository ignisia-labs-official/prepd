# Short channel links (ig, tt, rd, quora, pin, bsky, x)

Each short path gives one 302 redirect to the app home `/` and counts the visit in D1.

| Link | Channel |
| --- | --- |
| `https://go-prepd.vercel.app/ig` | Instagram |
| `https://go-prepd.vercel.app/tt` | TikTok |
| `https://go-prepd.vercel.app/rd` | Reddit |
| `https://go-prepd.vercel.app/quora` | Quora |
| `https://go-prepd.vercel.app/pin` | Pinterest |
| `https://go-prepd.vercel.app/bsky` | Bluesky |
| `https://go-prepd.vercel.app/x` | X |

## How it works

- `vercel.json` routes the seven paths to the Cloudflare Worker at
  `https://prepd.ameeksinghv.workers.dev/short/<channel>` and adds the
  `x-prepd-proxy` header from `PREPD_PROXY_SECRET`. Vercel proxies the request,
  so the visitor sees one 302 from the Prepd domain.
- The Worker (`worker/short.js`) adds one to `short_hits(ch, day, n)` in D1
  `prepd`, then answers `302 Location: /` with `Cache-Control: no-store`.
  The table is created on first use, so no SQL migration is needed.
- If D1 is down, the Worker still answers `302 Location: /`. The failed count
  is logged and skipped.
- Vercel Web Analytics does not record these visits: it counts page views from
  its browser script, and a 302 never serves a page.

## Read the counts (read-only)

Open either URL in a browser:

- `https://go-prepd.vercel.app/cloud/short/stats`
- `https://prepd.ameeksinghv.workers.dev/short/stats`

It accepts GET only. It has no write path and is not linked from the site.
It returns JSON:

- `totals`: all-time visits per channel
- `today`: visits today (UTC)
- `last7Days`: visits in the last 7 days, including today (UTC)
- `channels`: channel codes in the same order

## What to deploy

1. Deploy the Worker (a new `worker/short.js` and a small change in
   `worker/entry.js`):

   ```bash
   cd worker
   npx wrangler deploy
   ```

   `PROXY_SECRET` on the Worker and `PREPD_PROXY_SECRET` in Vercel must already
   match (the `/cloud` proxy uses them). No new secret is needed.
2. Deploy the site (commit to the site repo; Vercel builds it). This picks up
   the new routes in `vercel.json`.
3. Check one link, for example `curl -I https://go-prepd.vercel.app/ig` should
   return `302` with `location: /`, then open the stats URL.
