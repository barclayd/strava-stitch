import { McpServer, createMcpHandler, type CallToolResult } from '@modelcontextprotocol/server'
import { z } from 'zod'
import { runtime } from '../../data/runtime.ts'
import { getConfig } from '../../data/config.ts'
import { account, job, jobs, type JobMetadata } from '../../data/store.ts'
import { mcpPath, type GrantProps } from '../../data/oauth.ts'
import { routes } from '../../routes.ts'
import type { Merge } from '../stitches/merge.ts'
import { activityIds, createPreview, refreshUpload, selectionMessage } from '../stitches/preview.ts'

const previewLifetime = 86400000

export const instructions = [
  'Stitch combines two to eight of a Strava athlete’s own activities into one activity, for example a ride split by a paused or crashed recording.',
  'Find the activities with the Strava MCP, or ask the athlete for their strava.com activity links, then call preview_stitch.',
  'Stitch never uploads, edits or deletes anything for the athlete. Share review_url with them: they check the joins, keep the backup, delete the originals in Strava and confirm the upload on Stitch.',
  'Then call stitch_status for the new Strava activity. Never open the review page for the athlete.',
].join(' ')

const reviewUrl = (id: string) => getConfig().origin + routes.stitches.show.href({ id })
const activityUrl = (id: number) => `https://www.strava.com/activities/${id}`
const round = (value: number, places = 0) => Number(value.toFixed(places))

function result(data: Record<string, unknown>): CallToolResult {
  return { structuredContent: data, content: [{ type: 'text', text: JSON.stringify(data) }] }
}
const failure = (message: string): CallToolResult => ({
  isError: true,
  content: [{ type: 'text', text: message }],
})
const problem = (error: unknown) =>
  error instanceof Error ? error.message : 'Something went wrong. Please try again.'

/** Accept the IDs the Strava MCP returns, or activity links the athlete pastes. */
function activityId(value: string | number) {
  if (typeof value === 'number') return Number.isSafeInteger(value) ? String(value) : ''
  const link = /^https:\/\/(?:www\.)?strava\.com\/activities\/(\d{1,16})(?:[/?#].*)?$/.exec(
    value.trim(),
  )
  return link ? link[1] : value.trim()
}

function previewSummary(saved: JobMetadata, merged: Merge) {
  return {
    preview_id: saved.id,
    review_url: reviewUrl(saved.id),
    expires_at: new Date(saved.created + previewLifetime).toISOString(),
    title: saved.title,
    sport: merged.records[0]?.activity.sport_type,
    activities: merged.records.map(({ activity }) => ({
      id: activity.id,
      name: activity.name,
      start: activity.start_date_local ?? activity.start_date,
      distance_metres: round(activity.distance),
      moving_seconds: activity.moving_time,
    })),
    totals: {
      distance_metres: round(merged.distance),
      moving_seconds: merged.moving,
      elapsed_seconds: merged.elapsed,
      elevation_gain_metres: round(merged.elevation),
      samples: merged.pointCount,
    },
    joins: merged.joins.map((join) => ({
      after_activity_id: join.after,
      before_activity_id: join.before,
      gap_seconds: join.seconds,
      gap_metres: join.metres === null ? null : round(join.metres),
    })),
    next_steps: [
      'Share review_url with the athlete. They check each join on the map and download the backup.',
      'The athlete deletes the original activities in Strava themselves. Strava’s API cannot delete activities and Stitch never does.',
      'The athlete confirms the upload on the review page. Then call stitch_status for the new Strava activity.',
    ],
  }
}

function nextStep(j: JobMetadata) {
  switch (j.state) {
    case 'ready':
      return j.removalConfirmed
        ? 'The originals are deleted. Waiting for the athlete to confirm the upload at review_url.'
        : 'Waiting for the athlete to review the preview, delete the originals in Strava and confirm the upload at review_url.'
    case 'submitting':
    case 'processing':
      return 'Strava is processing the upload. Check again in a few seconds.'
    case 'complete':
      return 'Done. The stitched activity is on Strava at strava_activity_url.'
    case 'duplicate':
      return 'Strava rejected the upload as a duplicate. The athlete must delete the originals in Strava, then try again at review_url.'
    case 'failed':
      return 'The upload failed. The athlete can try again at review_url.'
    case 'unknown':
      return 'Strava did not confirm the result. The athlete should check their Strava activities before trying again.'
  }
}

function statusSummary(j: JobMetadata) {
  return {
    preview_id: j.id,
    review_url: reviewUrl(j.id),
    title: j.title,
    state: j.state,
    originals_removed: !!j.removalConfirmed,
    strava_activity_id: j.activityId ?? null,
    strava_activity_url: j.activityId ? activityUrl(j.activityId) : null,
    error: j.error || null,
    next_step: nextStep(j),
  }
}

export function createMcpServer(owner: number) {
  const server = new McpServer(
    { name: 'stitch', title: 'Stitch', version: '1.0.0', websiteUrl: getConfig().origin },
    { instructions },
  )
  const previewId = z.uuid().describe('The preview_id that preview_stitch returned.')

  server.registerTool(
    'preview_stitch',
    {
      title: 'Preview a stitched activity',
      description:
        'Combine two to eight of the athlete’s own Strava activities into one private Stitch preview, kept for 24 hours. The activities must share a sport and must not overlap in time. Nothing on Strava changes. Returns the review_url to share with the athlete, the totals and the gap at each join.',
      inputSchema: z.strictObject({
        activity_ids: z
          .array(z.union([z.string().max(200), z.number()]))
          .min(2)
          .max(8)
          .describe('Strava activity IDs, or strava.com/activities links, in any order.'),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({ activity_ids }) => {
      const ids = activityIds(activity_ids.map(activityId))
      if (!ids) return failure(selectionMessage)
      try {
        const { job: saved, merge } = await createPreview(owner, ids, 'assistant')
        return result(previewSummary(saved, merge))
      } catch (error) {
        return failure(problem(error))
      }
    },
  )

  server.registerTool(
    'stitch_status',
    {
      title: 'Check a stitch',
      description:
        'Check a preview’s progress: waiting for the athlete, uploading, or complete with the new Strava activity. Call it after the athlete says they have confirmed the upload.',
      inputSchema: z.strictObject({ preview_id: previewId }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ preview_id }) => {
      const j = await job(preview_id, owner)
      if (!j) return failure('This preview has expired or is not available to this account.')
      try {
        await refreshUpload(j)
      } catch (error) {
        return result({ ...statusSummary(j), error: problem(error) })
      }
      return result(statusSummary(j))
    },
  )

  server.registerTool(
    'list_stitches',
    {
      title: 'List recent stitches',
      description: 'List the athlete’s Stitch previews from the last 24 hours, newest first.',
      inputSchema: z.strictObject({}),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async () =>
      result({
        stitches: (await jobs(owner)).map((j) => ({
          preview_id: j.id,
          title: j.title,
          state: j.state,
          review_url: reviewUrl(j.id),
        })),
      }),
  )
  return server
}

function revoked(): Response {
  const metadata = `${getConfig().origin}/.well-known/oauth-protected-resource${mcpPath}`
  return Response.json(
    { error: 'invalid_token', error_description: 'Reconnect Stitch to continue.' },
    {
      status: 401,
      headers: {
        'Cache-Control': 'no-store',
        'WWW-Authenticate': `Bearer error="invalid_token", error_description="Reconnect Stitch to continue.", resource_metadata="${metadata}"`,
      },
    },
  )
}

/**
 * Serve one stateless MCP request for the athlete in the grant. A grant only works while the
 * Strava connection it was approved with is still in place; otherwise it is revoked.
 */
export async function serveMcp(request: Request, props: GrantProps, token?: string) {
  // Stateless: no sessions to resume or end, and no server-initiated stream to hold open.
  if (request.method !== 'POST')
    return new Response(null, { status: 405, headers: { Allow: 'POST' } })
  const current = await account(props.athleteId)
  if (!current || current.connectionId !== props.connectionId) {
    const oauth = runtime().oauth?.()
    if (oauth && token) {
      const grant = await oauth.unwrapToken(token).catch(() => null)
      if (grant)
        await oauth.revokeGrant(grant.grantId, grant.userId).catch(() => {
          console.warn('assistant_grant_revoke_failed')
        })
    }
    return revoked()
  }
  const handler = createMcpHandler(() => createMcpServer(props.athleteId), {
    responseMode: 'json',
    maxRequestBodySize: 16384,
    maxSubscriptions: 0,
    keepAliveMs: 0,
  })
  const response = await handler.fetch(request)
  response.headers.set('Cache-Control', 'no-store')
  response.headers.set('X-Content-Type-Options', 'nosniff')
  return response
}
