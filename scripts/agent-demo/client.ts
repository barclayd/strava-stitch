import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { fileURLToPath } from 'node:url'
import { setTimeout as wait } from 'node:timers/promises'
import { once } from 'node:events'
import { z } from 'zod'

export async function connect(mode: 'source' | 'stitch') {
  const client = new Client({ name: 'stitch-demo-host', version: '1.0.0' })
  const script = fileURLToPath(new URL('./server.ts', import.meta.url))
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ['--import', 'remix/node-tsx', script, mode],
    }),
  )
  return client
}

export async function call(client: Client, name: string, args: Record<string, unknown> = {}) {
  const response = await client.callTool({ name, arguments: args })
  if (response.isError || !response.structuredContent) throw new Error('Demo tool failed: ' + name)
  return z.record(z.string(), z.unknown()).parse(response.structuredContent)
}

// Deterministic orchestration keeps the complete sample payload out of model context.
export async function fetchSamples(source: Client) {
  const { activities } = await call(source, 'list_activities')
  const ids = z
    .array(z.object({ id: z.number() }))
    .length(2)
    .parse(activities)
  return Promise.all(
    ids.map(async ({ id }) =>
      z.string().parse((await call(source, 'get_activity_streams', { id })).stream),
    ),
  )
}

export async function startDemo(source: Client, stitch: Client) {
  const streams = await fetchSamples(source)
  return z
    .object({
      previewId: z.uuid(),
      reviewUrl: z.url(),
      points: z.number(),
      distanceMetres: z.number(),
      gapSeconds: z.number(),
      gapMetres: z.number(),
    })
    .parse(await call(stitch, 'preview_merge', { streams }))
}

async function run() {
  const source = await connect('source')
  try {
    const stitch = await connect('stitch')
    try {
      const preview = await startDemo(source, stitch)
      console.log('Synthetic rides only · no Strava connection')
      console.log(
        `Merged ${preview.points} points · ${preview.distanceMetres} m · ${preview.gapSeconds} s gap`,
      )
      console.log('Open this review on the same computer within 10 minutes\n' + preview.reviewUrl)
      const key = { previewId: preview.previewId }
      while (true) {
        const { phase } = await call(stitch, 'merge_status', key)
        if (phase === 'approved') {
          const receipt = await call(stitch, 'simulate_upload', key)
          console.log(`Simulated upload · ${receipt.bytes} bytes · SHA-256 ${receipt.sha256}`)
          console.log('Download the sample in the browser.')
        } else if (phase === 'expired') {
          console.log('Review expired.')
          return
        } else if (phase === 'cancelled') {
          console.log('Cancelled. No simulated upload.')
        }
        if (phase !== 'review') {
          // Keep the final page available through the browser's POST/redirect/GET.
          console.log('Press Ctrl+C to close the demo.')
          await once(process, 'SIGINT', { signal: AbortSignal.timeout(600000) }).catch(() => {})
          return
        }
        await wait(750)
      }
    } finally {
      await stitch.close()
    }
  } finally {
    await source.close()
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await run()
