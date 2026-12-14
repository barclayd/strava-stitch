# Merge a split ride with two local MCP servers

This proof of concept answers a practical question. Can an assistant hand two
recordings to Stitch, let the athlete check the join and wait for their decision
before submitting a single merged file?

The MCP calls, Stitch merge and GPX export are real. The two rides are synthetic
and the upload runs entirely in memory. The demo uses no Strava connection,
credentials, AI model or production endpoints.

## Try it

From the repository root with Node 24.3 or newer, run

```sh
npm ci
npm run demo:agent
```

1. Open the printed loopback link on the same computer within ten minutes.
2. Check the map and the 3 min 8 sec gap between the two recordings. The merged
   ride covers 26.51 km. Stitch leaves the 123 m between recordings untracked.
3. Choose **Approve simulated upload** to see the receipt and download the GPX.
   It contains all 280 points in two track segments. Compare the SHA-256 shown
   in the receipt with the terminal output.
4. Press Ctrl+C to stop. Run the demo again and choose **Cancel** to see the
   client stop without submitting the file.

## How the handoff works

The [client](client.ts) starts two [MCP servers](server.ts) over stdio. It calls
`list_activities` and `get_activity_streams` on the sample source, then passes
the two recordings to `preview_merge` on Stitch. The source uses a demo format
and Stitch accepts only the exact built-in samples.

Stitch returns a review link. The client polls `merge_status` and calls
`simulate_upload` only after approval in the browser. The server also checks
the decision before encoding the GPX and reading the multipart upload in memory.
Retries return the same receipt. Cancelling or letting the link expire prevents
the upload. Neither recording is deleted.

## Try a local assistant

An MCP client that supports local stdio servers can launch just the Stitch
server with the repository root as its working directory. Use the following
command after installing dependencies.

```sh
node --import remix/node-tsx scripts/agent-demo/server.ts stitch
```

For example, ask the assistant

> Merge the two demo rides. Call preview_merge with no arguments and give me
> the review link. Wait for me to review it in my browser. Then check
> merge_status and call simulate_upload only if I approved it.

In this mode Stitch fetches both recordings from the sample MCP server itself.
Only the summary, review link and receipt need to pass through chat. The
assistant has no MCP tool for approval. The local page demonstrates the
interaction and does not authenticate a real athlete.

## Scope

This demo runs separately from the [public Stitch tools](https://stravastitch.com/agents). It does not implement or test
Strava's own MCP interface. The live version is the [account connector](../../docs/agents.md#account-connector),
which works alongside Strava's MCP server and needs agreement with Strava under
its [API Policy](https://www.strava.com/legal/api_policy) before it is promoted.
Keep real athlete data, tokens and private links out of the demo.
