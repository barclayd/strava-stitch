# Stitch

Combine your Strava activities in seconds. Free to use, always.

A TypeScript / Remix 3 application for combining Strava activities into one
activity of the same sport. Preview the recordings and gaps, download GPX or FIT and backups, then explicitly confirm
an upload. Production: [stravastitch.com](https://stravastitch.com).

Try the [local MCP demo](scripts/agent-demo/README.md) to merge two synthetic rides,
review the join and simulate an upload without a Strava account.

## Native apps

See the [mobile release plan](mobile/README.md), [iOS build](mobile/ios/README.md),
[Android build](mobile/android/README.md) and [mobile API](mobile/api.md).
The apps use SwiftUI and Kotlin with Jetpack Compose. Both share the website’s
Strava integration, example recordings, upload checks and analytics.

Run `npm run mobile:design` after changing the site's design and
`npm run mobile:check` to check generated assets. See the
[design guide](mobile/design/README.md) for visual review steps.

## Using Stitch with an assistant

See [the setup guide](https://stravastitch.com/agents), [portable plugin](agents/stitch)
and [developer documentation](docs/agents.md). The public API and MCP tools
provide guidance and synthetic examples. The [GPX merger](https://stravastitch.com/merge-gpx)
runs on the athlete's device. A separate local MCP server can prepare original
GPX files from a dedicated folder for review.

Connected athletes can also approve the [account connector](docs/agents.md#account-connector)
at `https://stravastitch.com/mcp`. With Strava's own MCP server finding the
activities, an assistant can prepare a stitch preview. The athlete still reviews
the joins, deletes the originals and confirms the upload on Stitch.

## Development

Use Node 24.3+ and run commands from the repository root:

```sh
npm ci
cp .dev.vars.example .dev.vars
chmod 600 .dev.vars
npm run dev
```

Fill in `.dev.vars` before starting: the Strava client secret, a random
`SESSION_SECRET` of at least 32 characters, a separate `TOKEN_ENCRYPTION_KEY`
containing 32 random bytes encoded as base64, and a random webhook verification
token. Never commit these values. Keep the encryption key stable.

Wrangler serves [localhost:44100](http://localhost:44100), compiles browser assets,
and uses local Durable Object storage in `.wrangler/`. Reload after interface
changes. The Strava client ID and local origin are in `wrangler.jsonc`.
The local callback is `http://localhost:44100/auth/strava/callback`.

Street maps use a self-hosted OpenStreetMap basemap in R2. Local development falls
back to the route-only preview until the local `MAPS` bucket is seeded. See
[map setup, privacy and costs](docs/map-background-options.md) for the regional QA
extract and the global snapshot update procedure.

## Deploy to Cloudflare

```sh
npx wrangler login
npm run build
npm run deploy
```

`build` compiles browser assets and bundles the Worker into `dist/worker` without
publishing. `deploy` rebuilds and publishes the production environment. Cloudflare
provisions the configured Durable Objects, custom-domain DNS, and HTTPS.

### Automatic deployments

Cloudflare Workers Builds is connected to `barclayd/strava-stitch`. In the Worker's
Settings → Builds, keep these settings:

| Setting | Value |
| --- | --- |
| Production branch | `main` |
| Build command | `npm run build` |
| Deploy command | `npm run deploy` |
| Version command | `npx wrangler versions upload --env production` |
| Builds for non-production branches | Enabled |
| Root directory | `/` |

Merging a pull request into `main` automatically builds and deploys production.
Other branches build and upload an undeployed version without changing the live
site. The explicit production environment is essential: bare `wrangler deploy`
uses the top-level local settings, including the localhost origin.

Cloudflare currently [does not generate preview URLs for Workers that implement
Durable Objects](https://developers.cloudflare.com/workers/versions-and-deployments/preview-urls/#limitations),
including Stitch. Branch build results are available in Cloudflare and GitHub,
but clickable branch previews are unavailable with the current architecture.
Use local development to review the application before merging.

### Environment setup

For a new installation, update the account, client ID, and domains in
`wrangler.jsonc`. Provision each of the four secrets from `.dev.vars.example` with
`npx wrangler secret put SECRET_NAME --env production` before deploying. A staging
environment is also configured and needs its own secrets before use; deploy it
with `npx wrangler deploy --env staging`.

Set the Strava app's website and authorization callback domain to the production
origin and hostname. The production callback URL is
`https://stravastitch.com/auth/strava/callback`. Register
[Strava webhooks](https://developers.strava.com/docs/webhooks/) at
`https://stravastitch.com/webhooks/strava`, using the production verification token;
set the returned subscription ID in the production vars and deploy again.
Strava allows one webhook subscription per application, so staging should use a
separate Strava application if it needs its own subscription.

Athlete connections and previews use separate SQLite-backed Durable Objects per
athlete. Sessions use separate objects per browser session. Private payloads are
encrypted; previews become inaccessible after 24 hours and are purged by hourly
alarms. Anonymous sessions expire after seven days. Signed-in browsers and mobile
apps renew on use for 90 days, up to 12 months from sign-in. Sign-out revokes the
current session. Disconnecting invalidates every session for that connection,
even if the same athlete connects again. Strava controls the lifetime of access
tokens. Stitch refreshes them on demand and stores rotated tokens encrypted.
Upload claims and token refreshes are coordinated per athlete. Disconnecting removes stored athlete data. Webhook deauthorization is checked
against Strava before removing data. Keep production secrets backed up privately; losing the encryption key makes
existing connections unreadable. Local prototype data is not migrated on deployment.

## Maintenance

### Ride On shared connection

Ride On reuses Strava client `262735` as part of the same service. The callback
domain stays `stravastitch.com`; existing Stitch login and webhook URLs remain
unchanged. Its new `/auth/ride-on/callback` route relays only OAuth result fields
to the fixed `https://api.ride-on.cc/integrations/strava/callback` destination.

The exported `RideOnStrava` WorkerEntrypoint is private: Ride On binds to it using
Cloudflare service binding `STRAVA_STITCH` with `service: strava-stitch` and
`entrypoint: RideOnStrava`. It supports configuration, code exchange, connection
status and a projection of completed cycling activities. No such read/exchange
routes are mounted on Stitch's public router. Tokens remain in the existing
per-athlete encrypted store and refresh through its existing coordination.

Each saved account now has a stable `connectionId`, preserved across refresh and
re-authorization while the account exists. Forgetting the account removes it;
reconnecting creates a new ID, invalidating an old Ride On mapping. Existing
accounts get an ID the next time they are saved. Ride On disconnect only unlinks
Ride On; Stitch disconnect or verified Strava revocation removes the shared
credentials. No automatic activity deletion or upload is introduced.

Deploy Stitch production before deploying/enabling Ride On's binding. No new
secret, Strava callback-domain change or webhook subscription is required. Both
products share scopes and Strava request limits. Ride On explains Stitch's upload
permission and stores no activity/GPS payloads from these reads. Its first release
does not import routes or generate speed defaults. See Ride On's `docs/strava.md`
for the full API contract and coordinated rollout/rollback procedure.

### Owner connection

The exported `OwnerStrava` WorkerEntrypoint is a private, read-only bridge for the
owner's own tools. A tool binds to it with a Cloudflare service binding using
`service: strava-stitch` and `entrypoint: OwnerStrava`; nothing is mounted on
Stitch's public router. It lists activities after a timestamp (30 a page, oldest
first) and reads one activity with its description. Results are a projection of
the summary, with its average heart rate, power and cadence, and no tokens, GPS,
streams, photos or athlete details.

It also reads a public segment by id, with its distance, altitude and latlng
streams when asked (`segment(id, { streams: true })`), so a tool can draw a road
from the segment that maps it. That's the segment's own geometry, which anyone on
Strava can see: never a private segment, and nothing of anyone's efforts on it.

The athlete is fixed by the `OWNER_ATHLETE_ID` secret, never by the caller, so no
other connected athlete can be read through it. Without the secret every call
returns `NOT_CONFIGURED`:

```sh
npx wrangler secret put OWNER_ATHLETE_ID --env production
```

The owner connects to Stitch as usual; tokens stay in the existing per-athlete
store and refresh through its existing coordination. No new callback domain,
scope or webhook subscription is required. Reads share Stitch's Strava request
limits. Deploy Stitch before deploying a tool that binds to `OwnerStrava`.

### Checks

```sh
npm test
npm run typecheck
npm run format
npm run types  # after changing Wrangler bindings or vars
```

Tests run the real Worker and Durable Objects locally with mocked Strava calls.
They cover OAuth/CSRF, account isolation, GPX/FIT/ZIP preservation, confirmed uploads,
duplicate handling, token refresh, deauthorization, session concurrency, and
storage persistence. They never modify live activities. Type declarations are
generated from Wrangler configuration; do not edit them by hand.

## Activity handling

- Supports two to eight activities of the same exact sport, up to 200,000 recorded samples
  in total (about 55 hours 33 minutes at one sample per second). Previews use lossless
  compression before encryption. GPX downloads stream in chunks, large GPX uploads
  use gzip, and backups compress one file at a time.
  Response-size and encrypted-storage safeguards also apply; see
  [large-recording limits and benchmarks](docs/large-recordings.md).
  All sport types in [Strava's upload API](https://developers.strava.com/docs/uploads/) are
  listed in `app/data/sports.ts`. Manual entries, unsupported types, overlapping recordings,
  and activities without at least two recorded timestamps are rejected. Search by name,
  date, or sport and selection operate on a page of 30 activities. The picker checks
  UTC start times and elapsed durations, including pauses. Preview still checks
  the full sample timelines and rejects shared endpoints.
- Within one recording, samples at the exact same time are combined only if all
  shared readings agree. Missing readings can be filled from the matching sample.
  The preview explains when this happens. Raw sample counts still apply to the limit.
  Conflicting readings, backwards times and recordings with fewer than two distinct
  times are rejected. Stitch never shifts samples to resolve an overlap.
- GPS is optional. Exports use GPX when every sample has GPS, otherwise FIT encoded with
  Garmin's FIT SDK. Original timestamps and available GPS, elevation, temperature,
  heart rate, and cadence are preserved at the file format's precision. FIT rounds heart rate and
  temperature to whole units and stores fractional cadence and subsecond record times
  at 1/128 resolution. Out-of-range values are rejected before a preview is saved. Recorded distance is
  normalized across recordings when complete; FIT also includes summary distances.
- Each recording retains its boundary. FIT timer events stop at the end of each source
  and resume at the start of the next; laps mark source boundaries. Original within-activity
  timer events, original laps, pool lengths, workout sets, power, device metadata, and social
  history are unavailable or not transferred. Strava may recalculate totals and moving time.
- Direct uploads explicitly set `sport_type` from the stored recordings. Standalone imports
  may detect a broader sport from GPX/FIT; check the result. Backup ZIPs contain reconstructed
  sources, the stitched file, sport and description metadata in `activities.json`, and a limitations README.
  These are not original device files.
- Cycling previews offer an optional bike choice. Only a separate, rider-initiated
  permission request asks for `profile:read_all` to read the connected athlete’s bikes.
  Without it, Stitch keeps the bike shared by all recordings or leaves Strava’s default
  in place. Choosing the default explicitly also skips the gear update. Stitch applies
  a chosen bike only to the newly created activity. The athlete’s Durable Object checks queued uploads
  if the browser closes. A bike update failure never retries the upload.
- Photos are fetched on the private preview using Strava's undocumented activity-photo
  read route (as used by [stravalib](https://stravalib.readthedocs.io/en/latest/reference/api/stravalib.client.Client.get_activity_photos.html)).
  Fetches require ownership, paginate, compare independent photo counts and fail closed on
  missing media. Only Strava's known photo CDN is permitted; redirects and non-image or
  oversized responses are rejected. Limits are 80 photos, 10 MiB per image and 64 MiB of
  browser image data per preview. This integration needs live multi-photo verification
  with the application's Strava access; mocked tests do not establish endpoint availability.
  The gallery renders decoded blobs committed to IndexedDB, never remote image URLs.
  Local copies expire with the 24-hour preview and are removed on the next storage access;
  sign-out/disconnect clears them when browser storage and JavaScript are available.
  Photo references remain encrypted in the existing preview store; server image storage
  and new OAuth scopes are not required. Photos download separately as a ZIP and must
  be added back manually in Strava. Camera resolution, videos and social history are not guaranteed.
  The checklist records completed response/archive preparation, not an unverifiable disk save;
  a green "Backups checked" badge additionally requires the user to open and check the files.
  Partial, failed, unknown-count and expired backups cannot earn that badge. It describes
  backups for this preview, not a guarantee that deleting an activity is lossless.
- The upload form combines nonblank source descriptions in chronological order, separated
  by a newline. Users can edit or clear the description before confirming an upload.
  Submitted edits are saved with the title and kept for retries. Descriptions are sent
  directly to Strava and included in backup metadata, not embedded in GPX/FIT files.
- OAuth requests `read`, `activity:read`, `activity:read_all`, and `activity:write`.
  Uploads always require explicit confirmation and use the athlete's privacy defaults.
- Strava has no activity deletion API. “Continue to upload” checks the originals and opens
  a preparation dialog. It preserves edited titles and descriptions for the backup.
  After saving the backup and deleting the originals in Strava, the athlete chooses
  “Confirm originals removed” to review the upload. “Verify and upload to Strava”
  checks the originals again before sending the file. Without JavaScript, one
  button confirms removal and requests the upload. Stitch never deletes activities.
- Check [Strava athlete capacity and review requirements](https://developers.strava.com/docs/rate-limits/)
  before opening access to other athletes.

See [AGENTS.md](AGENTS.md) for code organization. Retain the DM Sans licence in
`public/fonts/` when distributing the application.

## Website languages

English stays on the original paths. German, Spanish, French, Italian and
Dutch use translated paths under `/de/`, `/es/`, `/fr/`, `/it/` and `/nl/`.
Add each new public route to `app/i18n/paths.ts`. OAuth, API and download
paths stay unchanged. The homepage suggests a supported browser language,
and the header remembers an explicit choice for one year.

Use `t('English source copy')` at the point of display. Add the source to
`app/i18n/en.ts` and its translation to each language file, preserving
numbered placeholders. Use the `ui` group for interactive components and
`pages` for server-only copy. Only the selected UI dictionary is included
in interactive HTML. Keep athlete data and internal values outside translation
lookups. Use `link()` for internal page links and `localeTag()` with Intl.
The catalogue, routing, SEO and private preview checks run with `npm test`.

## Funnel analytics

Cloudflare Analytics Engine records aggregate CTA clicks, completed Strava connections,
previews, downloads, and upload outcomes. It is enabled in production and disabled in
development/staging by default. See [the event catalogue and reporting instructions](docs/analytics.md).
Use `npm run health` for the two most recent complete UK weeks. A signed-in Wrangler session also works with `npm run health -- --wrangler`.
Run `npm run analytics -- 7` with an Account Analytics Read token to view the last week's counts.
The report separates real previews, merged-file downloads, and completed uploads from
demo exploration. Before testing production, use **Exclude this browser** at
[Privacy & your data → Interaction counts](https://stravastitch.com/privacy#analytics).
This suppresses browser and server events from that browser, including OAuth callbacks,
and persists through sign-out. Repeat for each browser used for testing.

## Search visibility

Public titles, descriptions, canonical URLs, social images, and structured data
live in `app/seo.ts`. Guides render on the server using `app/ui/guide-article.tsx`. The
small `guide-reader.js` script enhances section tracking and reading progress. The
article, contents links and examples work without the Remix client. Edit the main guide
in `app/actions/guide-page.tsx` and update `guideUpdated` only when
the content materially changes. `scripts/build-images.ts` generates the share cards
and icons during the asset build; no athlete data is used in the artwork.

The production sitemap lists the homepage, guides, video, privacy page, assistant setup and local GPX merger.
Focused guide metadata lives in `app/guide-topics.ts`, with article sections in
`app/actions/guide-sections.tsx`. Keep each topic useful on its own, with distinct
examples, accurate limitations, and links from the main guide. Merge, combine,
and stitch wording belongs together; do not create duplicate synonym pages.
Private pages, downloads, signed-in responses, query variants, and non-production
hosts send `noindex`; authentication remains the access control. Keep session-bearing
HTML private/no-store. Add future public pages to the registry and typed routes.

In [Google Search Console](https://search.google.com/search-console), use the
`stravastitch.com` Domain property, verify ownership through DNS, and retain its
verification record. After deployment, submit
`https://stravastitch.com/sitemap.xml` and inspect the homepage and guide URLs.
Track impressions, clicks, CTR, and average position for a query regex such as
`(join|combine|merge).*strava.*activit` in Performance. Search Console requires no
analytics script in Stitch. Indexing and ranking take time and are not guaranteed.

### Ride On activity imports

The private `RideOnStrava` entrypoint also supports owner/grant-checked reads:

- `GET /import-page/:athleteId?grant=…&after=…&before=…&page=…` returns cycling
  activity IDs and the next Strava page. Bounds are epoch seconds; pages use
  30 upstream activities before filtering.
- `GET /import-activity/:athleteId?grant=…&activity=…` returns availability, UTC
  start timestamp, local calendar date (`riddenOn`) and the transient `latlng`
  stream. Speed, elevation and power are not forwarded by this import reader. It does not store GPS or return
  unrelated activity fields. A detail 404 returns `available: false`; a missing
  stream returns an empty trace. Ownership and grant are rechecked after reads.
- `GET /connection/:athleteId?grant=…&verify=true` verifies revoked access before
  returning connection status. These routes are never mounted on the public router.

`RIDEON_IMPORT_ENABLED` is `true` in production and `false` locally/staging. The
existing webhook forwards minimal activity refresh hints through the
`RIDEON_EVENTS` queue producer to Ride On's existing `ride-monitoring` consumer.
A failed durable enqueue returns 503 for Strava to retry. The consumer verifies
actual resources; unsigned webhook payloads are never authority to delete data.
The existing Stitch revocation verification remains in place.

Deploy Ride On's new consumer and migration before enabling event production.
Production needs no new queue: it reuses the existing monitoring queue. Staging
uses `ride-monitoring-staging` and needs its own isolated consumer before enablement.
Ride On retains the local ride date plus identifiers needed for ownership, route
association, deduplication and deletion. It automatically logs the best saved
route reaching 50% coverage, with optional correction/dismissal. GPS is transient;
matching evidence expires after seven days. Date records survive that expiry.
This is Dan's product decision, not evidence of Strava approval. Disconnect and
verified source deletion still remove retained dates. The full API contract and
rollout are documented in Ride On's `docs/strava.md`.
