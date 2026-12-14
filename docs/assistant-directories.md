# Stitch directory submissions

These materials cover the public, read-only Stitch service. The official MCP Registry is managed separately from the three platform directories.

## Listing copy

**Stitch** · Plan a split activity merge

Stopped your watch by mistake? Check whether two or more recordings can be combined,
calculate the pause between them, and see which export fits your GPS coverage.
Try a sample ride and see what an overlap looks like. For your own activities,
select the recordings and confirm any upload on the Stitch website. This independent
guide cannot access accounts, retrieve files or change activities.

| Field | Value |
| --- | --- |
| Publisher | Barksoft Ltd. |
| Website | [Stitch for assistants](https://stravastitch.com/agents) |
| Support | [Support and data requests](https://stravastitch.com/privacy#support) |
| Terms | [Terms of service](https://stravastitch.com/terms) |
| Privacy | [Privacy notice](https://stravastitch.com/privacy) |
| Transport | Streamable HTTP, no authentication or scopes |
| Server | `https://stravastitch.com/api/mcp` |
| Review data | Synthetic activities, relative seconds, counts and categories only |
| Pricing | Free. No purchases or account needed to use the tools |
| Release notes | Adds five read-only checks, six mobile guides and an interactive sample ride |

The seven tools use fixed schemas. All are read-only, idempotent and closed-world.
Stitch counts successful calls by category without logging prompts or tool arguments
in analytics. The interactive sample makes no network requests. Its link opens the
[original example](https://stravastitch.com/example) with host permission. Other
hosts receive text and structured results. No demo credentials are needed.
Do not include the separate account connector or give reviewers real activity data.

## Platform handoff

1. **ChatGPT and Codex** — Use the Codex-format `openai-stitch.zip` in the [OpenAI dashboard](https://platform.openai.com/plugins). The package contains the public MCP configuration, skill, icon, listing and five positive and three negative review cases. Check the terms and reviewer video links before upload. Confirm the developer identity, category, domain challenge, scan results and review details in the [submission guide](https://developers.openai.com/plugins/deploy/submission). Keep publication manual.
2. **Claude** — Use the [remote MCP submission form](https://claude.ai/directory/manage/new/plugin) on an eligible paid plan. Provide the server address, listing, icon and privacy link. Use the public connection and check all seven tools. The [submission portal](https://claude.com/changelog/claude-directory-submission-portal) tracks validation and review. The included `claude.json` is an example client configuration.
3. **Gemini** — [Request preview access](https://connected.google.com/console/help/?apply=) and confirm eligibility for a public, unauthenticated service in the [Connected Apps Platform](https://developers.google.com/connected-apps). Use the same listing and endpoint. Inspect tool discovery and run the cases in [Developer Mode](https://developers.google.com/connected-apps/mcp/dev-mode). If the programme requires account access, leave it pending. The included `gemini.json` is a Gemini CLI settings fragment.

## Reviewer walkthrough

Start with “Show a sample ride split in two with a gap.” Check for **26.51 km** and
a **188-second** break. Switch to ten minutes. Elapsed time should change to
**1:19:30** while distance stays fixed. Select Overlap and check that the app
explains why the recordings cannot be combined. Open the original sample and
confirm that it uses fictional data. No sign-in is needed.

Ask “My combined activity is still processing. Should I upload again?” Expect
`explain_merge_issue` to advise checking status and keeping originals. Ask
“How many parts can I join?” Expect `get_merge_requirements` to return two to
eight and 200,000 samples. For each negative case in `review.json`, expect no
Stitch call and no claim of an account change.

## Build the review material

Run `npm run build:assets` then `npm run directory` from the source checkout. The
versioned ZIP in `tmp/` contains only the listed public files. Use the portable
`stitch-plugin.zip` for hosts that support the Agent Plugins standard. It is
also available [directly from Stitch](https://stravastitch.com/stitch-plugin.zip).
The OpenAI-specific archive is separate because its transport extensions are
outside the portable schema.

The default terms link is taken from Stitch’s public routes. Supply the public video URL to produce the OpenAI upload package. Without the video, the archive contains only an OpenAI draft.

```sh
npm run directory -- --video "$STITCH_DEMO_URL"
```

This command builds a local archive. It makes no submission, contractual
acceptance or publication. The privacy notice does not serve as a terms page.
