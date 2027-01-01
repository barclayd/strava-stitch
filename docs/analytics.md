# Stitch funnel analytics

Stitch uses **Cloudflare Workers Analytics Engine**, in the `strava_stitch_funnel`
dataset on the existing Cloudflare account. Cloudflare's standard Web Analytics
[does not support custom events](https://developers.cloudflare.com/web-analytics/faq/).
These events are queried through Analytics Engine, not the Web Analytics page-view dashboard.

## Activation

Merging the PR deploys through the existing native Cloudflare production build.
Production enables `ANALYTICS_ENABLED` and binds `FUNNEL` to `strava_stitch_funnel`.
Cloudflare [creates the dataset on its first write](https://developers.cloudflare.com/analytics/analytics-engine/get-started/).
There is no browser token, external analytics script, new production secret, or manual dataset creation.
Tracking starts after deployment; earlier interactions cannot be recovered.

Local development and staging disable tracking by default and use separate dataset names.
Branch version uploads do not receive production traffic. To disable tracking, set
the production `ANALYTICS_ENABLED` value to `false` and deploy the configuration.

## Weekly health report

Run `npm run health` with the read token below or `npm run health -- --wrangler`
with a signed-in local Wrangler account. The token stays in the reporting process.
The report compares the two most recent complete Monday–Sunday weeks in London,
including clock changes. The scheduled Monday 08:30 UK review uses the same command.
The production query weights counts for sampling and fails if the result reaches its row limit.

Review conversion changes in percentage points alongside the denominators.
Check new or increasing failures, mobile and desktop differences, and the shares of
previews taking at least 10 seconds and uploads taking at least 30 seconds.
Timing covers the start of preview processing to the saved result or failure,
and the successful upload claim to the first observed outcome. The latter includes
encoding, Strava processing, polling delays and time away from the page. Failed
polls and browser interruptions can describe the same incident. Never add them together.
Missing history, including the rollout week, can distort comparisons.

### Native app comparisons

The iOS and Android apps send the same interaction labels as the corresponding
website controls to `/mobile/v1/analytics`. This endpoint accepts only an event,
page and placement. It rejects cookies, origins, credentials, private fields and
server-only outcomes. The server counts Strava connections, previews, downloads,
uploads, bike assignment and final outcomes through the shared implementation.

The weekly health report and `npm run analytics` split results by client. An app
request has `blob6 = mobile` and `blob11 = ios` or `android`. A web browser on a
phone still contributes to Web and the aggregate mobile category. Use one
breakdown at a time to avoid double counting. An assistant placement without
a native client is shown separately. Missing platforms on historical rows
cannot be backfilled. Treat rows with no coverage as unknown.
For background expiry and bike updates the server reuses the platform label
saved with an eligible preview. Interactive events use the requesting client.
There is no device ID or joining of events across devices.

A guide opens in the browser. Its referral, video page views and return link
belong to the browser. App launches are page views, separate from 30-minute
web arrivals or store install counts. The native welcome screen records `example_click` when a
rider taps **Try with sample rides**. A sample review, merge and restart count
as `example_review_click`, `example_finish_click` and `example_choose_click`,
respectively. These are interactions with the bundled example. They never
count towards actual previews or uploads. Compare `connect_click` placement
`home` on the welcome screen with `example` on the sample result.
Only the production service records real conversions. During QA exclude the
device in the app's privacy settings before connecting, including when using
a physical phone. This suppresses interaction posts and sends a DNT signal
on API calls and an exclusion flag through browser sign-in. Browser exclusions
remain separate. A preview created while excluded has no outcome metrics.

### Additional signals from 20 December 2026

- **Connection.** `oauth_expired`, `oauth_missing_session` and `oauth_invalid_state`
  count rejected callbacks separately. Unsolicited returns and replays can appear here.
  The gap between starts and validated returns is an estimate. `strava_write_missing`
  is a subset of successful connections without upload permission.
  `activity_list_failed` covers a failed workspace load.
- **Selection.** `selection_first`, `selection_pair`, `selection_sport` and
  `selection_overlap` count the first single selection, eligible pair and attempts
  to activate a locked sport or overlap row, once per real picker. A non-empty
  search with no matches after 500 ms emits `selection_empty_search` once per picker.
- **Confirmation.** `upload_continue_click`, `upload_dialog_open`,
  `upload_dialog_dismiss`, `upload_confirm_click` and `upload_retry_click` count
  browser actions. `originals_present`, `originals_removed` and `originals_check_failed`
  count server checks, which can repeat. `upload_confirmed` requires a successful
  atomic claim. `upload_prepare_failed` is a subset of upload failures before submission.
  `upload_request_failed` and `upload_poll_interrupted` cover browser request errors,
  the latter once per interruption. `upload_request_slow` and `upload_poll_slow` count
  browser requests taking at least ten seconds, including the network round trip. `upload_poll_failed` counts failed server checks.
- **Backups.** `backup_click` and `backup_download_failed` cover browser transfers.
  `backup_started`, `backup_failed` and `backup_downloaded` cover the server ZIP.
  `photo_capture_started` and `photo_capture_failed` include automatic attempts,
  incomplete downloads and unavailable photos. `photo_download_failed` flags a
  capture with one or more failed image transfers. `photo_zip_started` and
  `photo_zip_failed` cover manual photo archives. `backup_storage_failed` counts
  a local storage problem once per backup view. Multiple signals can coincide.
- **Final outcome.** The existing expiry cleanup emits one of `outcome_download_only`,
  `outcome_uploaded`, `outcome_failed`, `outcome_duplicate`, `outcome_unresolved`
  or `outcome_expired` for eligible previews. A backup ZIP alone does not qualify
  as a merged download. Expiry lags creation by about 24–25 hours. Disconnecting
  early, exclusion, unreadable metadata or a missed write can leave outcomes absent.
- **Reliability.** Format comparisons start once a merge reaches its export check.
  `bike_assigned`, `bike_failed` and `bike_skipped` count the final result of a
  scheduled assignment after any retries. No bike or recording identifiers are sent.
- **Acquisition.** `arrival` describes the first public page in a 30-minute window
  in the existing session. The source and most recent guide are carried through
  OAuth and into the encrypted preview. A guide's arrivals count initial landings,
  while completions can also follow an internal visit to the guide. A recognised
  source tag or referring host supplies the category. Direct includes hidden
  referrers. Crawler traffic can inflate landings. Assistant previews are separate
  from website referrals by AI assistants. Source and guide totals overlap.

Only previews created with collection enabled can produce background metrics.
Opening a preview with browser exclusion, DNT or GPC removes those metrics from
that preview. Existing session labels cease to apply after 30 minutes and are
discarded on the next request. The preview copy expires with the encrypted job.

## Reading the funnel

Create a Cloudflare API token with **Account → Account Analytics → Read** for the
Stitch account. Make it available locally as `CLOUDFLARE_API_TOKEN` (never commit it), then run:

```sh
npm run analytics         # Last 7 days
npm run analytics -- 30   # Last 30 days
```

The report leads with **real stitch outcomes**: previews created, merged activity
files served, backup bundles served, and completed uploads. Acquisition and upload
attempts follow, then **demo exploration** in its own table. Demo step clicks from
both the homepage and the standalone example stay separate from real previews and
downloads. Device counts and event ratios follow. Every event is also broken down
by page, CTA placement, failure reason and device category. Account and
dataset settings come from `wrangler.jsonc`.
The opening sample uses `guide_intro`. The closing example and connection use `guide`.
Client clicks include the specific guide page. OAuth events report `home` or
`workspace` and preserve the placement through the callback. Include historical
`guide_intro` connections when comparing with the previous layout. Header connections
retain the separate `header` placement.
The read token is only used locally; it is not needed by the application to collect events.
The same queries can be used with the [SQL API](https://developers.cloudflare.com/analytics/analytics-engine/sql-api/)
or Cloudflare's supported analytics integrations.

These are **aggregate event counts, not unique people or a cohort conversion rate**.
A person can reconnect, view multiple pages, or upload several activities. Stitch has
no separate registration form: `strava_connected` is the successful onboarding step,
and includes returning users reconnecting. We do not create identifiers to join an
individual's journey across steps or visits. Ad blockers, opt-outs, closed tabs, and
background-write failures can reduce counts; analytics is best effort.

### Comparing mobile and desktop

New events include `mobile`, `desktop`, `tablet`, or `unknown`. The report shows
page views, connection starts/completions, successful/failed previews, and upload
starts/completions for each category. Historical events without a category appear
separately as `not_recorded`, never as desktop or new unknown traffic, and are
excluded from device ratios. Overall totals still include them.

The device ratio table uses these definitions, with counts in the preceding table:

| Report column | Numerator / denominator |
| --- | --- |
| Connected / started | `strava_connected` / `strava_connect_started` |
| Preview success / all results | `preview_created` / (`preview_created` + `preview_failed`) |
| Upload starts / previews | `upload_started` / `preview_created` |
| Uploaded / started | `upload_completed` / `upload_started` |

All figures use sampling-weighted event totals within the selected period.
`n/a` means no denominator events, not a zero conversion rate. These are **event
ratios, not unique-user conversion rates**: reconnects, retries, closed tabs, events
spanning the report boundary, and device changes affect them. They can exceed 100%
and are not clamped. Preview success covers attempts reaching a recorded result,
not every click or rejected form. Demo interactions do not enter these ratios.
Use the raw event table to compare failure reasons by device. Wait for more than a
handful of outcomes before deciding an experience or experiment performs better.

The server infers the category from the request's existing `User-Agent` and
[`Sec-CH-UA-Mobile`](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Sec-CH-UA-Mobile)
headers; it stores only the fixed category, never either header. A negative mobile
hint alone does not prove a desktop. Recognizable tablets are kept separate,
including Android tablets without a mobile marker. Missing/unrecognized headers
and recognizable automated clients become `unknown`.

Classification is approximate: iPads and other tablets requesting a desktop site
may look like desktops, and headers can be spoofed. It does not change the UI or
serve as bot/security detection. We do not collect screen dimensions, request extra
client hints, introduce cookies, or persist a device category in sessions or jobs.
The category belongs to the request recording each event: an OAuth callback or the
status poll first observing an upload completion may come from a different browser
than the initial action. No cross-device journey is inferred.

This adds one short label to each existing write, with no additional analytics
requests or storage lookups. Existing privacy signals and testing exclusions apply.
Device breakdowns begin after deployment; past events cannot be backfilled.

### Homepage video

`npm run analytics` separates the homepage player from older links and guide visits.
For placement `inline_video` on `home`, `video_click` counts play requests.
`video_play` counts the first playing state and `video_complete` counts the first
ended state after playback starts. Pauses and replays in that player do not increment
these counts. A blocked player or missing player events can leave a click without a
start. Reaching the end does not guarantee someone watched every second.

When playback starts, a connection initiated from that page can carry a boolean
in the existing ten-minute OAuth request. A successful callback then counts
`strava_connected_after_video` alongside `strava_connected` with the original
button placement. This is a subset of connections. It does not establish that
watching caused a connection. No viewer identifier or viewing history is saved.
Analytics exclusions apply to playback and connection counts.

## Excluding your own browser when testing

Before testing production, open [Privacy & your data → Interaction counts](https://stravastitch.com/privacy#analytics)
and choose **Exclude this browser**. This works without connecting Strava. The
CSRF-protected native form sets the host-only `stitch_analytics_opt_out=1` cookie
at `/`, with SameSite=Lax, Secure on HTTPS, and a one-year lifetime. It stores only
the same boolean value for everyone, never a browser or athlete identifier.

The server checks it on every request, including OAuth callbacks, downloads,
uploads, and status polls. Excluded pages omit the analytics script and context.
Already-open tabs check the cookie before sending an event, including restored
pages, without attaching cookies to analytics requests. The preference is readable
by the browser script for this purpose; it is not an authentication credential.

The exclusion survives sign-out and reconnection. Enable it separately in each
browser/profile/device used for testing. **Remove this browser’s exclusion** clears
the cookie; Do Not Track and Global Privacy Control still override collection.
Clearing cookies also removes the preference. It affects future events only:
earlier testing cannot be identified or subtracted from these anonymous totals.

Review real outcomes weekly with `npm run analytics -- 7`. Downloads mean a file
was served, not proof it was saved. Do not sum previews, downloads, and uploads as
unique completed stitches, or treat demo clicks as new signups.

## Event definitions

| Event | Meaning |
| --- | --- |
| `page_view` | A tracked document finishes rendering, including Remix navigation, pagination, and history traversal |
| `connect_click` | A Connect with Strava button is activated |
| `stitch_click` | A CTA to combine activities is activated and links to the Stitch workspace |
| `example_click` | An example CTA is activated |
| `example_choose_click` | The example’s Choose activities tab or the mobile Try again button is activated |
| `example_review_click` | The example’s Review the join tab or button is activated |
| `example_finish_click` | The example’s Bring it together tab or button is activated, or the rider merges the sample on mobile |
| `guide_click` | A guide CTA is activated |
| `preview_click` | The preview button is activated |
| `upload_click` | Legacy combined continue and confirm clicks from cached clients |
| `view_on_strava_click` | The completed activity link is activated |
| `strava_connect_started` | A valid, CSRF-protected connection request starts OAuth |
| `strava_connected` | OAuth succeeds, required permissions are granted, and the account is saved |
| `strava_connect_cancelled` | Strava returns an error/cancellation for a valid OAuth request |
| `strava_connect_failed` | A valid OAuth callback cannot complete the connection |
| `preview_created` | Selected activities have been fetched, validated, merged, and saved |
| `preview_failed` | Activity fetching, validation, merging, or saving throws during preview creation |
| `example_downloaded` | The illustrative example file is served |
| `activity_downloaded` | An account-owned stitched file is served |
| `backup_downloaded` | An account-owned backup bundle is served |
| `upload_started` | The file is ready for Strava submission after confirmation, including retries |
| `upload_accepted` | Strava returns a processing upload identifier |
| `upload_completed` | Strava confirms a created activity, once per stored state transition |
| `upload_duplicate` | Strava identifies a duplicate |
| `upload_failed` | Local file preparation or Strava submission fails |
| `upload_unknown` | The outcome is uncertain and automatic retries are blocked |

Downloads mean the server served a file, not proof it was saved on a device.
Completion is recorded when Stitch learns the outcome from the initial upload response
or a status poll. If the browser closes before polling finishes, the completion may
not be observed until the user returns and checks the preview. Repeated/concurrent
polls do not create another completion event.

Client events accept only fixed event/page/placement labels. The browser cannot submit
server conversion events. Server events are emitted after successful application steps;
failed CSRF, ownership, and upload-claim checks cannot generate success events.
An anonymous click endpoint cannot establish that every accepted event came from a real person.

## Assistants and the GPX merger

The `agents` and `files` page labels identify the assistant guide and in-browser
GPX page. `stitch_click` on `agents` counts clicks through to Stitch. Server
events `mcp_plan`, `mcp_sample`, `api_plan` and `api_sample` count successfully
handled requests, including retries and automation. These totals do not
identify an assistant, a unique user, a recommendation or an upload. The report
keeps them apart from real account outcomes. No tool arguments, prompts, GPX
contents, file names or local preview events are collected.

## Website languages

The website reports the displayed language with each event. A first visit to
the English homepage can suggest a language. `language_accepted` and
`language_changed` count the destination language. `language_dismissed`
counts keeping English. A Google arrival can therefore be English even when
the subsequent preview is Spanish. The weekly report and `npm run analytics`
group event counts by language, excluding native apps and historical rows
without a language. These are counts of events, not unique people.

Language preferences are functional cookies. They have no identifier and the
analytics endpoint accepts only a supported two-letter code. It never receives
the browser preference list as an event field. Standard opt-outs still apply.

## Data and privacy

Each row contains `blob1 = event`, `blob2 = page`, `blob3 = placement`,
`blob4 = schema version (v1)`, `blob5 = failure reason or empty string`,
`blob6 = device category`, and `double1 = 1`. Optional server dimensions are
`blob7 = source category`, `blob8 = guide`, `blob9 = fit or gpx`,
`blob10 = duration band` (boundaries at 2, 5, 10, 30 and 60 seconds), and
`blob11 = native platform` (empty outside the apps). Website events use `blob12 = language` (en, de, es, fr, it or nl). Existing
event names, dimension positions and v1 queries remain valid. Older rows have an
empty device field. `index1` is the event name and
Cloudflare supplies the timestamp and sampling weight. Page labels are `home`,
`workspace`, `example`, `preview`, `guide`, `duplicateGuide`, `indoorGuide`,
`runGuide`, `rideGuide`, `garminGuide`, and `privacy`. These fixed topic labels distinguish guide
visits without collecting URLs or search terms. Placement labels are
`header`, `home`, `example`, `preview`, `guide`, `guide_intro`, `footer`, or `unknown`.
OAuth keeps the selected placement through the callback so connections can be compared by CTA.

No athlete IDs, job IDs, names, descriptions, GPS, activity types, search terms,
query strings, full URLs, referrers, IP addresses, or raw browser headers are written
to the dataset.

For `strava_connect_failed`, `blob5` contains an optional fixed failure reason:
`missing_code`, `token_exchange_failed`, `token_exchange_timeout`, `token_exchange_rejected`,
`strava_rate_limit`, `strava_unavailable`, `invalid_athlete`, `missing_activity_permission`,
`save_failed`, or `session_failed`. Token exchange failures distinguish timeouts, HTTP
rejections, rate limits (429), and Strava server errors (5xx). Other exchange failures,
including network errors and malformed/incomplete token responses, use
`token_exchange_failed`. Storage and session failures keep their own stage even when
their error resembles a Strava or timeout error. No response bodies, codes, tokens,
granted scopes, account details, or exception messages are recorded. Rejected states and cancellations
have separate events with no failure reason or callback parameters.

For `preview_failed`, `blob5` contains an optional fixed failure reason: `activity_load`,
`streams_load`, `recording_validation`, `merge_validation`, `overlapping_activities`,
`different_sports`, `export_failed`, `save_failed`, `strava_rate_limit`,
`strava_connection`, or `strava_unavailable`. These distinguish the stage or known
failure category without recording exception text or private activity details.
From 13 December 2026, export preflight distinguishes `fit_sensor`, `fit_timestamp`,
`fit_duration`, `fit_distance`, `fit_encoding` and `gpx_encoding`. Include these alongside
`export_failed` when comparing total failures over time. Older events have no field-level
detail. These categories describe file preparation before the preview is saved. An
upload error occurs at a different stage.

Known recording validation failures use the following fixed reasons.

| Reason | Meaning |
| --- | --- |
| `manual_activity` | A manually entered activity has no recorded samples |
| `unsupported_sport` | Stitch does not support the activity's sport |
| `missing_timeline` | The timeline is missing or has fewer than two samples |
| `sample_limit` | One activity or the combined selection exceeds 200,000 samples. Previous caps were 100,000 and 50,000 |
| `misaligned_streams` | Streams are incomplete, have different lengths, or disagree with their original sample count |
| `missing_start_time` | The original start time is invalid, lacks a timezone, or is unavailable |
| `incomplete_summary` | Distance, moving time, or elevation gain is missing, invalid, or negative |
| `invalid_timestamp` | A sample time is invalid, negative or outside the date range, or the activity has fewer than two distinct times |
| `timestamp_backwards` | Sample times go backwards within one activity |
| `timestamp_conflict` | Two samples at the same time disagree on a sensor value, distance or position |
| `timestamp_precision` | Distinct sample times coincide at millisecond precision |
| `invalid_gps` | A recorded coordinate is malformed or outside the valid range |
| `invalid_sensor` | A provided sensor sample is not a finite number |
| `distance_backwards` | Recorded distance is negative or decreases between samples |

Before 20 December 2026, `invalid_timestamp` also included all fractional, repeated
and out-of-order offsets. Include the three new reasons when comparing periods.
These reasons come from typed validation errors, not exception message matching.
Unexpected recording errors retain `recording_validation`. Diagnostic codes do not
change validation behavior. Only the fixed reason is stored; no sample
values, counts, activity identifiers, sport types, or raw exception messages are added.
The report's full event table already includes this dimension; privacy exclusions
still apply. Specific reasons start after this change is deployed. Older
`recording_validation` events and events with an empty reason cannot be diagnosed
more precisely retrospectively.
The browser sends events without cookies or referrers. The endpoint creates no session.
The random document-render marker used to detect navigation is never sent to analytics
and does not identify a person. Both browser and server collection honour DNT and GPC.
Cloudflare still handles ordinary network requests as the hosting provider.
The public privacy page explains collection and the [three-month retention](https://developers.cloudflare.com/analytics/analytics-engine/limits/).

Always account for Cloudflare sampling when querying:

```sql
SELECT blob1 AS event, blob2 AS page, blob3 AS placement, blob5 AS reason, blob6 AS device,
       blob11 AS platform, SUM(_sample_interval * double1) AS total
FROM strava_stitch_funnel
WHERE timestamp >= NOW() - INTERVAL '7' DAY AND blob4 = 'v1'
GROUP BY event, page, placement, reason, device, platform
ORDER BY event, page, placement, reason, device, platform
```

This query gives daily totals for trends:

```sql
SELECT toDate(timestamp) AS day, blob1 AS event,
       SUM(_sample_interval * double1) AS total
FROM strava_stitch_funnel
WHERE timestamp >= NOW() - INTERVAL '30' DAY AND blob4 = 'v1'
GROUP BY day, event
ORDER BY day, event
```

Check Cloudflare's current [Analytics Engine pricing](https://developers.cloudflare.com/analytics/analytics-engine/pricing/)
as traffic grows. The application does not provision a paid plan.

## Assistant usage

The public API and MCP counters include automated requests. The weekly visibility
check sets DNT and GPC to exclude itself. Sample views and tool calls never count
as previews or completed uploads.

The account connector sets a single flag on the encrypted preview for its existing
24-hour lifetime. Upload events for that preview use the fixed placement
`assistant`. The athlete still confirms every upload on the site. The weekly
ratio divides completed uploads by created previews with this placement. Retries,
opt-outs and reporting boundaries affect the result. It measures events across
all clients and cannot attribute an upload to a particular assistant or prompt.
