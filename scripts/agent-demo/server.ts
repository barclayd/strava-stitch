import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'
import { z } from 'zod'
import { connect, fetchSamples } from './client.ts'
import { samples, mergeSamples } from './fixtures.ts'
import { Preview } from './preview.ts'
import { startReview } from './review.tsx'

const mode = process.argv[2]
if (mode !== 'source' && mode !== 'stitch') throw new Error('Choose source or stitch.')
const server = new McpServer({ name: 'demo-' + mode, version: '1.0.0' })
const readOnly = { readOnlyHint: true, openWorldHint: false }
const local = { destructiveHint: false, openWorldHint: false, idempotentHint: true }

function result(data: Record<string, unknown>): CallToolResult {
  return { structuredContent: data, content: [{ type: 'text', text: JSON.stringify(data) }] }
}

if (mode === 'source') {
  server.registerTool(
    'list_activities',
    {
      description: 'List the two synthetic rides in this local demo.',
      inputSchema: z.strictObject({}),
      annotations: readOnly,
    },
    () => result({ demo: true, activities: samples.map(({ id, name }) => ({ id, name })) }),
  )

  server.registerTool(
    'get_activity_streams',
    {
      description: 'Return a synthetic recording as an opaque string for preview_merge.',
      inputSchema: z.strictObject({ id: z.union([z.literal(1), z.literal(2)]) }),
      annotations: readOnly,
    },
    ({ id }) => result({ demo: true, stream: samples.find((s) => s.id === id)!.stream }),
  )
} else {
  // A single short-lived review per local stdio client. The MCP has no approval tool.
  let current: Preview | undefined
  const review = await startReview(() => current)
  process.stdin.once('end', () => review.close())
  const identity = z.strictObject({ previewId: z.uuid() })
  function lookup(id: string) {
    if (!current || current.id !== id) throw new Error('Unknown demo preview.')
    return current
  }
  // A chat client can ask for the demo without echoing raw samples through a model.
  async function localPair() {
    const source = await connect('source')
    try {
      return await fetchSamples(source)
    } finally {
      await source.close()
    }
  }
  server.registerTool(
    'preview_merge',
    {
      description:
        'Merge two synthetic rides. Call with no arguments to fetch them locally. Show the review URL to the athlete, who must decide in their own browser. Never send private data or open the review on their behalf.',
      inputSchema: z.strictObject({
        streams: z
          .array(z.string().max(32000))
          .length(2)
          .optional()
          .describe('Only for the supplied demo client. Omit in chat.'),
      }),
      annotations: local,
    },
    async ({ streams }) => {
      const ride = mergeSamples(streams ?? (await localPair()))
      if (!current || current.phase === 'expired' || current.phase === 'cancelled')
        current = new Preview(ride)
      return result({
        ...current.status(),
        previewId: current.id,
        reviewUrl: review.url(current.id),
        distanceMetres: Math.round(ride.distance),
        points: ride.pointCount,
        gapSeconds: ride.joins[0].seconds,
        gapMetres: Math.round(ride.joins[0].metres!),
      })
    },
  )
  server.registerTool(
    'merge_status',
    {
      description: 'Check the athlete’s decision and the simulated upload receipt.',
      inputSchema: identity,
      annotations: readOnly,
    },
    ({ previewId }) => result(lookup(previewId).status()),
  )
  server.registerTool(
    'simulate_upload',
    {
      description:
        'After browser approval, encode the GPX and simulate one multipart upload in memory. Never contacts Strava.',
      inputSchema: identity,
      annotations: local,
    },
    async ({ previewId }) => result(await lookup(previewId).simulateUpload()),
  )
}

await server.connect(
  new StdioServerTransport(process.stdin, process.stdout, { maxBufferSize: 128 * 1024 }),
)
