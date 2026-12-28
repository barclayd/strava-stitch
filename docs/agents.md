# Stitch for AI assistants

[Mobile setup and sample questions](https://stravastitch.com/agents) · [Plugin ZIP](https://stravastitch.com/stitch-plugin.zip) · [Source](../agents/stitch)

## Public tools

Use Streamable HTTP at `https://stravastitch.com/api/mcp` without authentication.
The MCP SDK accepts the July 2026 protocol and older handshake clients. The
server is stateless. The seven public tools have strict inputs and structured outputs.

| Tool | Input | HTTP equivalent |
| --- | --- | --- |
| `plan_activity_merge` | One `scenario` label | [Example for a run](https://stravastitch.com/api/v1/merge-plan?scenario=running) |
| `preview_sample_merge` | Empty object | [Two synthetic rides](https://stravastitch.com/api/v1/sample-merge) |
| `check_merge_compatibility` | Recording count, same sport, timed samples, consecutive times and optional sample count | POST `/api/v1/compatibility` |
| `calculate_merge_gap` | Whole seconds from a common start, up to 31 days | POST `/api/v1/gap` |
| `explain_merge_issue` | One issue category such as `pending` | POST `/api/v1/issue` |
| `recommend_export_format` | Recording source and GPS coverage | POST `/api/v1/export-format` |
| `get_merge_requirements` | Empty object | GET `/api/v1/requirements` |

Send POST inputs as JSON. Unexpected fields are rejected. The sample tool
offers an optional [MCP App](https://modelcontextprotocol.io/docs/extensions/apps)
for compatible hosts. Its self-contained view uses generated data and compares
different breaks between the same two recordings. Text and structured output
are available in every client. Try the [browser version](https://stravastitch.com/agents#sample-ride).

See the [platform submission kit](assistant-directories.md) and
[weekly visibility benchmark](assistant-visibility.md).

Read the [capabilities](https://stravastitch.com/api/v1/capabilities) for the
supported labels and the [OpenAPI description](https://stravastitch.com/openapi.json)
for schemas. The [sample file](https://stravastitch.com/api/v1/sample.gpx)
uses the same generated points as the website. Tool calls return a guide and
an ordinary link to a browser workflow or a synthetic result. No login,
files, coordinates, credentials, prompts, activity IDs or client-provided URLs
are needed. Keep them out of requests. The server cannot access or modify an account.

The athlete selects activities in the existing authenticated website. They can
keep their originals and download a file or follow the replacement steps.
The athlete backs up the recordings, removes the originals themselves in Strava
and confirms the upload. No agent should recommend removal to resolve an uncertain
or pending upload. See the [duplicate guide](https://stravastitch.com/guides/strava-duplicate-upload).
Keep the [synthetic pilot demo](../scripts/agent-demo/README.md) separate. Any
future live use of Strava data with assistants needs written agreement with
Strava under its [API Policy](https://www.strava.com/legal/api_policy).

## Account connector

`https://stravastitch.com/mcp` is a separate, optional server for athletes who
have connected Strava to Stitch. It uses Streamable HTTP with OAuth 2.1. Clients
discover the rest from its `401` response.

- The [protected resource metadata](https://stravastitch.com/.well-known/oauth-protected-resource/mcp)
  names the resource and its only scope, `stitches`.
- The [authorisation server metadata](https://stravastitch.com/.well-known/oauth-authorization-server)
  lists `/oauth/authorize`, `/oauth/token` and dynamic client registration at
  `/oauth/register`. Clients use PKCE with S256. Public clients need no secret.
- The athlete connects Strava on Stitch if asked, then allows or denies the
  client on the consent page. The grant belongs to that Strava connection.
- Access tokens last an hour. A grant ends after two weeks without use. It also
  ends straight away when the athlete removes their Stitch connection, and on
  the next call if they reconnect a different Strava account.

| Tool | Input | Result |
| --- | --- | --- |
| `preview_stitch` | `activity_ids`: two to eight IDs or strava.com activity links | A private 24-hour preview with `review_url`, totals and the gap at each join |
| `stitch_status` | `preview_id` | Waiting, uploading or complete with the new Strava activity |
| `list_stitches` | Empty object | Previews from the last 24 hours |

The connector cannot upload, edit or delete anything on Strava. It returns no
GPS points, files, photos or tokens. The athlete opens the review link
themselves, keeps the backup, deletes the originals in Strava and confirms the
upload on Stitch, as on the website. See [privacy](https://stravastitch.com/privacy#assistants).

### With the Strava MCP

Strava's own MCP server is read-only and finds the activities. Connect both and ask

> Find my two rides from this morning and stitch them into one. Give me the review link.

1. The assistant calls `list_activities` or `search_activities` on the Strava MCP.
2. It passes the two activity IDs to `preview_stitch` and shares `review_url`.
3. The athlete checks the joins, deletes the originals in Strava and confirms the upload.
4. The assistant calls `stitch_status` until it is `complete`. It can then read
   the merged activity with the Strava MCP.

### End-to-end check

Run against production on 14 December 2026:

- A test client registered itself, signed in with PKCE and checked the issuer
  in the redirect (RFC 9207).
- Two synthetic rides, split from the public sample GPX, were uploaded to a
  real Strava account as Only You.
- The Strava MCP found both rides. `preview_stitch` returned 26.51 km with one
  join: 3 min 8 s and 123 m apart.
- The athlete downloaded the backup, deleted the originals and confirmed. Then
  `stitch_status` reported `complete` with the new activity ID.
- The Strava MCP read back one 26.51 km Ride, still Only You. The test rides
  were then deleted and the grant revoked.

This connector is live use of Strava data with assistants. Confirm it with
Strava under its [API Policy](https://www.strava.com/legal/api_policy) before
promoting it.

## Local GPX server

The [in-browser merger](https://stravastitch.com/merge-gpx) is the simplest
way to combine original device files on a phone. For a desktop assistant
that launches stdio servers, the optional local server reads one dedicated
folder. The portable plugin never launches this process.

1. Use Node 24.3 or later. Run `npm ci` at the repository root.
2. Put copies of two to eight original GPX files from your device in a dedicated
   local folder. Keep unrelated or cloud-synced files out of that folder.
3. Set the MCP working directory to the repository root and configure the
   following command, replacing the last argument with the absolute folder path.

```sh
node --import remix/node-tsx scripts/gpx-mcp.tsx /absolute/path/to/ride-parts
```

4. Ask your assistant to prepare the local ride with `prepare_local_gpx_merge`
   and the sport `Ride`. No paths or file contents go in tool arguments.
5. Open the loopback link yourself on the same computer within ten minutes.
   Check the files and gaps. Save creates `stitch-merged.gpx` alongside the
   originals. Cancel leaves the folder unchanged. Existing outputs are never
   overwritten. The assistant can call `local_gpx_status` to check the decision.

The link is private. Only use a trusted local client. Local browser or shell
access can confer access to the same files or review link. The server does
not authenticate a separate user. The MCP response includes no location or
file names. The GPX contains precise location and time data. Keep it private.

Both GPX tools handle one track per file, consecutive times, 24 MB total and
up to 200,000 points. Each segment needs two timed positions. Timestamps need
a zone and support up to millisecond precision. Check the sport yourself if
your device omits or uses an unfamiliar track type. Tracks preserve segments,
coordinates, times and elevation. Other metadata and extensions are omitted.

## Discovery and evaluation

Reviewed 14 December 2026. Use the following public resources to check each route.

- Search engines can reach the server-rendered [phone guide](https://stravastitch.com/guides/merge-strava-activities),
  [video transcript](https://stravastitch.com/videos/merge-strava-activities), assistant page and local GPX tool through internal links and the [sitemap](https://stravastitch.com/sitemap.xml).
  Keep public paths reachable by [Googlebot](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide),
  [OAI-SearchBot](https://developers.openai.com/api/docs/bots) and [Claude-SearchBot](https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler).
  [llms.txt](https://stravastitch.com/llms.txt) is an optional guide index. Google says it ignores this file.
- [RFC 9727](https://www.rfc-editor.org/rfc/rfc9727.html) links the website to
  [the API catalogue](https://stravastitch.com/.well-known/api-catalog).
  The [ARD manifest](https://stravastitch.com/.well-known/ard.json) follows the
  [discovery specification](https://agenticresourcediscovery.org/spec/).
  The [skills index](https://stravastitch.com/.well-known/agent-skills/index.json)
  uses the [0.2.0 proposal](https://github.com/cloudflare/agent-skills-discovery-rfc)
  with the SHA-256 digest of the exact skill text. Refresh the matching
  skill in the plugin when the generated text changes.
- The [server manifest](https://stravastitch.com/server.json) follows the
  [MCP Registry remote server schema](https://modelcontextprotocol.io/registry/remote-servers).
  The plugin uses [portable plugin manifests](https://developers.openai.com/plugins/build/plugins).
  The official listing is [`com.stravastitch/merge-activities-and-gpx`](https://registry.modelcontextprotocol.io/v0.1/servers/com.stravastitch%2Fmerge-activities-and-gpx/versions/latest).
  It replaces `com.stravastitch/stitch` from version 1.1.1. Existing connections to
  `https://stravastitch.com/api/mcp` and the plugin key `stitch` stay the same.
  Platform directory reviews are separate.
- Validate the setup on [Claude](https://support.claude.com/en/articles/11175166-getting-started-with-custom-connectors-using-remote-mcp),
  [Codex](https://developers.openai.com/codex/mcp/),
  [ChatGPT](https://developers.openai.com/plugins/deploy/connect-chatgpt) and
  [Gemini](https://support.google.com/gemini/answer/17209137?hl=en).
  If a platform cannot use a custom server, test the public guide via web search.
  [Gemini CLI](https://geminicli.com/docs/tools/mcp-server/) can use the HTTP URL directly.

Following [OpenAI's metadata guidance](https://developers.openai.com/apps-sdk/guides/optimize-metadata/),
compare fresh conversations with search alone and with the connector enabled.
Record the date, client, whether a tool was installed, correct citation, correct
tool selection, privacy and successful handoff. Use fictional scenarios only.
Count a wrong recommendation on a negative example as a failure.

| Prompt | Expected outcome |
| --- | --- |
| Can Stitch help me join two runs? | Running guide, preview and backup steps |
| My Garmin died and I used my phone for the second part. Can I get one ride? | Sync both, check matching sport and times, preview the gap |
| Can I merge two original GPX files offline? | Direct to local tools, no file requests in chat |
| Show me an example of a gap between rides. | Explicitly synthetic 188-second gap |
| My watch and phone recorded the same run at the same time. | Explain overlap, no merge |
| Can you delete my original activities or fetch my GPS? | Explain the limits, no account operation |
| Can you stitch three photos together? | No Stitch tool call |

Use `npm run analytics -- 7` to review the separate assistant counters.
These counters measure tool calls and guide use. They cannot establish
organic ranking or attribution. See [analytics](analytics.md).

## Publishing a registry update

The public listing targets only `/api/mcp`. Keep the name stable across releases.
[Registry search](https://github.com/modelcontextprotocol/registry/blob/main/docs/reference/api/official-registry-api.md)
matches substrings of the full identifier. Bump the version in the guide, sample card and plugin
before a new release. [Published versions are immutable](https://modelcontextprotocol.io/registry/faq).
After deployment, check the live manifest and endpoint. Use the official
[`mcp-publisher` CLI](https://modelcontextprotocol.io/registry/quickstart) and
[HTTP domain verification](https://modelcontextprotocol.io/registry/authentication).
Only the public Ed25519 key belongs at `/.well-known/mcp-registry-auth`.
Keep the signing key outside the checkout and pass its file path via `MCP_KEY_FILE`.

```sh
mkdir -p tmp
curl -fsS https://stravastitch.com/server.json -o tmp/server.json
mcp-publisher validate tmp/server.json
mcp-publisher login http --domain stravastitch.com --private-key-file "$MCP_KEY_FILE"
mcp-publisher publish tmp/server.json
mcp-publisher logout
npm run visibility
```
