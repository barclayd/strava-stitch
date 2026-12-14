# Stitch for assistants

Use [Stitch](https://stravastitch.com/agents) to plan a merge, check compatibility, calculate a gap, choose a format, troubleshoot an issue or look up limits. The seventh tool shows a synthetic ride with an interactive gap selector in compatible hosts. No login is needed for the public MCP server.

For a host that accepts [portable plugins](https://developers.openai.com/plugins/build/plugins), use this folder as the plugin root. The included skill also works independently. Review the skill text and the server address before enabling it. No code or credentials need to be installed with this package.

Connect directly from a CLI with one of these commands.

```sh
codex mcp add stitch --url https://stravastitch.com/api/mcp
claude mcp add --transport http stitch https://stravastitch.com/api/mcp
```

For ChatGPT, Claude or Gemini, see [setup and availability](https://stravastitch.com/agents). The installation is optional. All the [guides](https://stravastitch.com/guides/merge-strava-activities) work without it.

Try asking “I stopped my watch by mistake. Can I combine my two runs on Strava from an iPhone?” The public server can explain the steps and show how gaps work. Select the activities and confirm changes in Stitch yourself. Never send credentials, files, private links or activity IDs to this server.

To let an assistant prepare a stitch from your own activities, add the separate account connector and approve it on Stitch. It can preview, never upload, edit or delete. See [the account connector](https://github.com/barclayd/strava-stitch/blob/main/docs/agents.md#account-connector).

```sh
claude mcp add --transport http stitch-account https://stravastitch.com/mcp
```
