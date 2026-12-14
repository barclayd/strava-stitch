import { McpServer, createMcpHandler } from '@modelcontextprotocol/server'
import { z } from 'zod'
import type { Analytics } from '../../data/analytics.ts'
import { publicOrigin } from '../../seo.ts'
import {
  docs,
  version,
  privacy,
  planInput,
  planOutput,
  sampleOutput,
  planDescription,
  sampleDescription,
  plan,
  sample,
  service,
  prompts,
} from './guide.ts'
import { readingList } from './discovery.ts'

const annotations = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
}
const noAuth = { securitySchemes: [{ type: 'noauth' }] }
function createServer(analytics: Analytics) {
  const server = new McpServer(
    {
      name: 'stitch',
      title: 'Stitch · Activity merging',
      version,
      websiteUrl: docs,
      icons: [{ src: publicOrigin + '/favicon-96.png', mimeType: 'image/png', sizes: ['96x96'] }],
    },
    { instructions: privacy },
  )
  server.registerTool(
    'plan_activity_merge',
    {
      title: 'Plan an activity merge',
      description: planDescription,
      inputSchema: planInput,
      outputSchema: planOutput,
      annotations,
      _meta: noAuth,
    },
    ({ scenario }) => {
      const result = plan({ scenario })
      analytics.track('mcp_plan', 'agents')
      return {
        structuredContent: result,
        content: [
          {
            type: 'text' as const,
            text: [
              result.answer,
              ...result.steps,
              result.nextUrl,
              'Guide: ' + result.guideUrl,
            ].join('\n'),
          },
        ],
      }
    },
  )
  server.registerTool(
    'preview_sample_merge',
    {
      title: 'Preview a sample ride',
      description: sampleDescription,
      inputSchema: z.strictObject({}),
      outputSchema: sampleOutput,
      annotations,
      _meta: noAuth,
    },
    () => {
      const result = sample()
      analytics.track('mcp_sample', 'agents')
      return {
        structuredContent: result,
        content: [
          {
            type: 'text' as const,
            text:
              'Synthetic ride only. ' +
              (result.distanceMetres / 1000).toFixed(2) +
              ' km in two segments, ' +
              result.gapSeconds +
              ' seconds apart. ' +
              result.gapMetres +
              ' m stay unrecorded. Preview: ' +
              result.previewUrl +
              '\nSample GPX: ' +
              result.downloadUrl,
          },
        ],
      }
    },
  )
  server.registerResource(
    'stitch-guides',
    publicOrigin + service.llms.href(),
    { title: 'Stitch guides and limits', mimeType: 'text/markdown' },
    (uri) => ({ contents: [{ uri: uri.href, text: readingList(), mimeType: 'text/markdown' }] }),
  )
  server.registerPrompt(
    'merge_split_activity',
    {
      title: 'Combine a split recording',
      description: 'Walk through the merge on a phone without sharing a route.',
    },
    () => ({
      messages: [
        {
          role: 'user' as const,
          content: {
            type: 'text' as const,
            text:
              prompts[0] + ' Explain the effect of the gap and how to keep a backup. ' + privacy,
          },
        },
      ],
    }),
  )
  return server
}

// A fresh handler cannot retain a request or analytics context across Worker invocations.
export async function handleMcp(request: Request, analytics: Analytics) {
  const origin = request.headers.get('origin')
  if (origin !== null && origin !== new URL(request.url).origin)
    return new Response(null, { status: 403 })
  if (request.method !== 'POST')
    return new Response(null, { status: 405, headers: { Allow: 'POST' } })
  if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json')
    return new Response(null, { status: 415 })
  if (Number(request.headers.get('content-length')) > 16384)
    return new Response(null, { status: 413 })
  const handler = createMcpHandler(() => createServer(analytics), {
    maxRequestBodySize: 16384,
    maxSubscriptions: 0,
    keepAliveMs: 0,
  })
  return handler.fetch(request)
}
