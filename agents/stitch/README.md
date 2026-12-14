# Stitch for assistants

Use [Stitch](https://stravastitch.com/agents) to plan an activity merge, see a synthetic example or help an athlete combine GPX tracks on their own device. No login is needed for the public MCP server.

For a host that accepts [portable plugins](https://developers.openai.com/plugins/build/plugins), use this folder as the plugin root. The included skill also works independently. Review the skill text and the server address before enabling it. No code or credentials need to be installed with this package.

Connect directly from a CLI with one of these commands.

```sh
codex mcp add stitch --url https://stravastitch.com/api/mcp
claude mcp add --transport http stitch https://stravastitch.com/api/mcp
```

For ChatGPT, Claude or Gemini, see [setup and availability](https://stravastitch.com/agents). The installation is optional. All the [guides](https://stravastitch.com/guides/merge-strava-activities) work without it.

Try asking “I stopped my watch by mistake. Can I combine my two runs on Strava from an iPhone?” The public server can explain the steps and show how gaps work. Select the activities and confirm changes in Stitch yourself. Never send credentials, files, private links or activity IDs to this server.
