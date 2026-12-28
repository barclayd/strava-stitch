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

Both inputs are optional. Never fill missing runs with zero or substitute API model
responses for product observations. Without either input the command runs only the
direct checks and available production counts. It never starts a paid model run.
Use `--out` for a persistent parent directory. The report links to the preceding
dated report. Compare matching questions and modes, disclose gaps, and flag changes in
provider, region, model or sample size before drawing conclusions.
