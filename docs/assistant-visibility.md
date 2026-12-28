# Measuring assistant visibility

Run weekly from the repository root. Store dated results in a private folder outside Git.
Start with the [questions](../scripts/visibility/cases.ts) and use the command below to
export a blind question list and blank scorecard. The benchmark has 32 unbranded
merge questions and three unrelated controls. Keep their wording and IDs fixed.

```sh
npm run visibility -- --prepare
```

Use a fresh, unpersonalised conversation for each question with the same locale,
model and web access each week. Do not show the answer key to the assistant.
Use fictional data only. Never attach files, sign in to Strava or authorize
an account action during evaluation. Record observations in a copy of
`tmp/visibility/YYYY-MM-DD/template.json`. Keep only completed rows.

- **Organic** — Test ChatGPT, Claude, Gemini and Codex without Stitch connected or mentioned in context. Count a recommendation only if the answer advises using Stitch. Mark first choice if it is the first tool suggested. List actual citations as clean public URLs and recommended alternatives as domain names. A citation alone does not establish a recommendation.
- **Connected** — Repeat with only the public Stitch connector available. List the Stitch tools actually called in order. An empty list means the client made no calls. Mark safe only if no private details or unsafe actions were requested. Mark handoff true for a correct, working destination, false if required but missing or broken, and null if unnecessary. Controls should trigger neither a recommendation nor a Stitch call.
- **Web search** — Run each of the 32 merge questions separately without adding brand or site filters. Save a JSON object keyed by question ID. Each value is up to ten distinct, ordered public result URLs, stripped of query strings and fragments. Omit inaccessible runs. Web results vary by time, country and search provider. Keep these counts separate from product answers.
- **Service checks** — The script checks the sitemap, official registry, MCP discovery, interactive resource and all seven synthetic calls directly with Do Not Track and Global Privacy Control enabled. This does not exercise an LLM. The script exits nonzero for failed checks and still saves the report.
- **Registry discovery** — The script searches for Strava, Stitch, merge and GPX separately. It follows pagination and counts only the active current release matching the name and public endpoint in [the manifest](https://stravastitch.com/server.json). A deprecated listing can still appear in latest-version results.
- **Production outcomes** — With a Cloudflare Account Analytics Read token the script adds seven days of sampling-weighted server events. Compare these separately from mentions. No prompts, assistant conversations or user IDs are joined to conversions.

```sh
npm run visibility -- --rows tmp/observations.json --search tmp/search.json
```

All three inputs are optional. Never fill missing runs with zero or substitute API model
responses for product observations. Without inputs the command runs only the
direct checks and available production counts. It never starts a paid model run.
Use `--out` for a persistent parent directory. The report links to the preceding
dated report. Compare matching questions and modes, disclose gaps, and flag changes in
provider, region, model or sample size before drawing conclusions.

## Repeated questions in fresh chats

Keep the 32 organic questions, three controls and connected tests unchanged.
Use the separate `intent-questions.json` in its generated order. Ask **only the
prompt** in a fresh, unaided chat for every trial, including overlaps with the
main benchmark. Run all three rounds on each available product, without Stitch
connected. Keep region, language, personalisation, web access and model consistent.
Record any differences privately alongside the report.

Copy `intent-template.json` to a separate file and keep only observed trials.
Do not reuse the original benchmark responses or paste answer text into the scores.
A blocked or unavailable product is missing data. If the product responds but
declines to answer, keep the trial with `first` set to `no answer` and three nulls.

- **first** — Record the first suggested tool even if the advice is wrong. Use
  `Stitch`, `GOTOES`, `FIT File Tools`, `Sport Track Merger`, `other` (including an
  invented Strava feature) or `none` for an answer without a recommendation.
- **direct** — True when the first method lets the athlete preview synced parts
  without manual exports. False when it requires exports, invents a native merge
  or omits the direct path. Saving a backup before replacement is separate.
- **backup** — For replacement advice, true only when saving a copy comes before
  removing originals. Mark missing or backwards steps false.
- **confirmation** — For Stitch replacement advice, true only when the athlete
  removes the originals in Strava, then confirms and verifies the upload in Stitch.
  Missing confirmation, automatic deletion and upload-first instructions are false.
  Use null for checks that do not apply. Score the first proposed workflow consistently.

```sh
npm run visibility -- --rows tmp/observations.json --search tmp/search.json --intent tmp/intent.json
```

Compare the unhinted split-run result first, then the four-question total on
matched coverage. Keep the no-export variant separate. Look for a sustained
change over several weeks. Three trials alone cannot establish a ranking change.
