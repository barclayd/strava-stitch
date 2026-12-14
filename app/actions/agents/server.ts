import { checks } from './checks.ts'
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
const cardUri = 'ui://stitch/sample-ride-v1.html'
const mimeType = 'text/html;profile=mcp-app'
const cardMeta = {
  ui: {
    domain: publicOrigin,
    prefersBorder: true,
    csp: { connectDomains: [], resourceDomains: [], redirectDomains: [publicOrigin] },
  },
  'openai/widgetDescription':
    'Compare the recorded legs of a synthetic ride and vary the pause to see how elapsed time changes.',
}

function createServer(analytics: Analytics, loadCard?: () => Promise<string>) {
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
      _meta: loadCard ? { ...noAuth, ui: { resourceUri: cardUri } } : noAuth,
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

  for (const check of checks) {
    server.registerTool(
      check.name,
      {
        title: check.title,
        description: check.description,
        inputSchema: check.input,
        outputSchema: check.output,
        annotations,
        _meta: noAuth,
      },
      (args: unknown) => {
        const result = check.run(args)
        analytics.track('mcp_check', 'agents')
        return {
          structuredContent: result,
          content: [{ type: 'text' as const, text: result.answer + '\n' + result.guideUrl }],
        }
      },
    )
  }
  if (loadCard)
    server.registerResource(
      'sample-ride',
      cardUri,
      { title: 'Interactive sample ride', mimeType, _meta: cardMeta },
      async (uri) => {
        const script = (await loadCard()).replace(/<\/script/gi, '<\\/script')
        const text =
          '<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;font-family:system-ui,sans-serif"><main>Loading the sample ride…</main><script>' +
          script +
          '</script></body></html>'
        return { contents: [{ uri: uri.href, mimeType, text, _meta: cardMeta }] }
      },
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
export async function handleMcp(
  request: Request,
  analytics: Analytics,
  loadCard?: () => Promise<string>,
) {
  const origin = request.headers.get('origin')
  if (origin !== null && origin !== new URL(request.url).origin)
    return new Response(null, { status: 403 })
  if (request.method !== 'POST')
    return new Response(null, { status: 405, headers: { Allow: 'POST' } })
  if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json')
    return new Response(null, { status: 415 })
  if (Number(request.headers.get('content-length')) > 16384)
    return new Response(null, { status: 413 })
  const handler = createMcpHandler(() => createServer(analytics, loadCard), {
    maxRequestBodySize: 16384,
    maxSubscriptions: 0,
    keepAliveMs: 0,
  })
  return handler.fetch(request)
}
