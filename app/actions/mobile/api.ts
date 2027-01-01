import { originals } from '../stitches/originals.ts'
import { createRouter, createContextKey } from 'remix/router'
import { routes } from '../../routes.ts'
import { clientPoint, nativePlatform } from '../../analytics.ts'
import { bikePicker, prepareBikeAccess } from '../stitches/bikes.ts'
import {
  appAccount,
  bikeTicket,
  redeemBikeCode,
  validNonce,
  redeemCode,
} from '../../data/mobile.ts'
import { runtime } from '../../data/runtime.ts'
import { track } from '../../data/analytics.ts'
import { forgetAccount, jobs, job, type Job, type Account } from '../../data/store.ts'
import { revokeAssistantGrants } from '../../data/oauth.ts'
import { listActivities, StravaError } from '../../data/strava.ts'
import { activitySummary, routeCoordinates } from '../stitches/summary.ts'
import { ExportError } from '../stitches/export.ts'
import {
  mergedDescription,
  fileFormat,
  RecordingValidationError,
  type Activity,
} from '../stitches/merge.ts'
import {
  activityIds,
  createPreview,
  selectionMessage,
  ActivityOwnershipError,
} from '../stitches/preview.ts'
import {
  serveDownload,
  listPhotos,
  servePhoto,
  serveBackup,
  submitUpload,
  uploadStatus,
  uploadResult,
} from '../stitches/operations.ts'

type AppSession = NonNullable<Awaited<ReturnType<typeof appAccount>>>
const identity = createContextKey<AppSession | null>(null)
const body = createContextKey<Record<string, unknown>>({})
const failure = (error: string, status = 400) => Response.json({ error }, { status })
const missing = () => failure('This preview has expired or is unavailable.', 404)
const unauthorised = () => failure('Connect Strava to continue.', 401)
const canUpload = (auth: Account) => auth.scope.includes('activity:write')
const api = routes.mobile

// This router never accepts web sessions or MCP grants. The two browser OAuth
// redirects run on the normal cookie-bound router, with an independent state.
const router = createRouter({
  middleware: [
    async (context, next) => {
      const { request, url } = context
      const platform = nativePlatform(request.headers.get('X-Stitch-Platform'))
      if (!platform || request.headers.has('Origin') || request.headers.has('Cookie'))
        return failure('Use the Stitch app.', 403)
      if (request.method !== 'GET' && request.method !== 'POST')
        return failure('Method not supported.', 405)
      const analytics = runtime().analytics
      analytics.attribution = { platform }
      const anonymous = url.pathname === api.token.href() || url.pathname === api.analytics.href()
      if (!anonymous) {
        const session = await appAccount(request, platform)
        if (!session) return unauthorised()
        context.set(identity, session)
      } else if (request.headers.has('Authorization'))
        return failure('Omit authorisation for this request.')
      if (request.method === 'POST') {
        if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json')
          return failure('Send JSON.', 415)
        const json: unknown = await request.json().catch(() => null)
        if (!json || typeof json !== 'object' || Array.isArray(json))
          return failure('Invalid JSON.')
        context.set(body, json as Record<string, unknown>)
      }
      const response = await next()
      const active = context.get(identity)
      if (
        active &&
        response.ok &&
        !url.pathname.endsWith('/status') &&
        !url.pathname.endsWith('/originals') &&
        url.pathname !== api.logout.href() &&
        url.pathname !== api.disconnect.href()
      ) {
        // A failed extension must never turn a completed upload into a failed request.
        const expires = await active.renew().catch(() => undefined)
        if (expires) response.headers.set('X-Stitch-Session-Expires', String(expires))
      }
      return response
    },
  ],
})
router.post(api.token, async ({ get, request }) => {
  const { code, verifier } = get(body)
  const result = await redeemCode(
    nativePlatform(request.headers.get('X-Stitch-Platform'))!,
    code,
    verifier,
  )
  return result ? Response.json(result) : unauthorised()
})
router.post(api.analytics, ({ get }) => {
  const point = clientPoint(get(body))
  if (!point) return failure('Unknown event.')
  track(point.event, point.page, point.placement)
  return new Response(null, { status: 204 })
})
router.post(api.logout, async ({ get }) => {
  await get(identity)!.logout()
  return Response.json({ ok: true })
})
router.post(api.disconnect, async ({ get }) => {
  if (get(body).confirm !== 'disconnect') return failure('Confirm disconnection first.')
  const { auth, logout } = get(identity)!
  await forgetAccount(auth.id)
  await revokeAssistantGrants(auth.id)
  await logout()
  return Response.json({ ok: true })
})
// A malformed Strava summary must not prevent the rest of the page from decoding.
function mobileSummary(activity: Activity) {
  const item = activitySummary(activity)
  const complete =
    Number.isFinite(Date.parse(item.startUtc)) &&
    [item.elapsed, item.distance, item.moving, item.elevation].every(
      (n) => Number.isFinite(n) && n >= 0,
    )
  return {
    ...item,
    name: item.name ?? 'Untitled activity',
    sport: item.sport ?? 'Unknown',
    start: item.start ?? '',
    startUtc: item.startUtc ?? '',
    elapsed: item.elapsed ?? 0,
    moving: item.moving ?? 0,
    distance: item.distance ?? 0,
    elevation: item.elevation ?? 0,
    unavailable: item.unavailable ?? (complete ? undefined : 'Incomplete recording details.'),
  }
}
router.get(api.workspace, async ({ get, url }) => {
  const { auth } = get(identity)!
  const page = Number(url.searchParams.get('page') ?? 1)
  if (!Number.isInteger(page) || page < 1 || page > 9999) return failure('Invalid page.')
  try {
    const date = url.searchParams.get('date')
    const activities = await listActivities(auth.id, page, date)
    return Response.json({
      firstname: auth.firstname,
      canUpload: canUpload(auth),
      page,
      hasMore: activities.length === 30,
      activities: activities
        .filter((r) => Number.isSafeInteger(r?.id) && r.id > 0)
        .map(mobileSummary)
        .filter((a) => !date || a.start.startsWith(date)),
      recent: await jobs(auth.id),
    })
  } catch (error) {
    if (error instanceof RangeError) return failure('Invalid date.')
    track('activity_list_failed', 'workspace')
    throw error
  }
})

export function previewDetails(j: Job, auth: Account) {
  const { records, joins, distance, moving, elapsed, elevation, pointCount } = j.merge
  return {
    ...uploadResult(j),
    id: j.id,
    title: j.title,
    description: j.description ?? mergedDescription(j.merge),
    expires: j.created + 86400000,
    canUpload: canUpload(auth),
    format: fileFormat(records),
    distance,
    moving,
    elapsed,
    elevation,
    pointCount,
    activities: records.map((r) => ({
      ...mobileSummary(r.activity),
      coordinates: routeCoordinates(r),
    })),
    joins: joins.map(({ seconds, metres }) => ({ seconds, metres })),
  }
}

router.post(api.create, async ({ get }) => {
  const { auth } = get(identity)!
  const { activities } = get(body)
  const ids = Array.isArray(activities) && activityIds(activities)
  if (!ids) return failure(selectionMessage)
  try {
    const { job: saved, merge } = await createPreview(auth.id, ids)
    const j = { ...saved, merge }
    return Response.json(
      { ...previewDetails(j, auth), bikes: await bikePicker(j, auth) },
      { status: 201 },
    )
  } catch (error) {
    if (error instanceof StravaError) throw error
    if (error instanceof ActivityOwnershipError) return failure(error.message, 403)
    if (
      error instanceof RecordingValidationError ||
      error instanceof ExportError ||
      (error instanceof Error &&
        /^(These activities overlap\.|Choose activities with the same sport type\.)/.test(
          error.message,
        ))
    )
      return failure(error.message, 422)
    return failure('Could not prepare this preview. Check the recordings and try again.', 422)
  }
})

async function ownPreview(
  session: AppSession,
  id: string,
  action: (j: Job, auth: Account) => Response | Promise<Response>,
) {
  const j = await job(id, session.auth.id)
  return j ? action(j, session.auth) : missing()
}
router.get(api.show, ({ get, params }) =>
  ownPreview(get(identity)!, params.id, async (j, auth) =>
    Response.json({ ...previewDetails(j, auth), bikes: await bikePicker(j, auth) }),
  ),
)
router.post(api.bikeAccess, ({ get, params, request }) =>
  ownPreview(get(identity)!, params.id, async (j, auth) => {
    const { state, challenge, title, description } = get(body)
    if (!validNonce(state) || !validNonce(challenge)) return failure('Invalid request.')
    const connection = await prepareBikeAccess(j, auth, title, description)
    if (!connection) return failure('Reopen the preview to check your bike list.', 409)
    const ticket = await bikeTicket({
      ...connection,
      platform: nativePlatform(request.headers.get('X-Stitch-Platform'))!,
      state,
      challenge,
      preview: j.id,
    })
    return ticket ? Response.json({ ticket }) : failure('Try again.', 503)
  }),
)
router.post(api.bikes, ({ get, params, request }) =>
  ownPreview(get(identity)!, params.id, async (j, auth) => {
    const { code, verifier } = get(body)
    if (
      !(await redeemBikeCode(
        nativePlatform(request.headers.get('X-Stitch-Platform'))!,
        code,
        verifier,
        j.id,
        auth,
      ))
    )
      return failure('This bike request has expired.', 400)
    return Response.json({ bikes: await bikePicker(j, auth) })
  }),
)
router.get(api.download, ({ get, params, request }) =>
  ownPreview(get(identity)!, params.id, (j) => serveDownload(j, request)),
)
router.get(api.backup, ({ get, params }) => ownPreview(get(identity)!, params.id, serveBackup))
router.get(api.photos, ({ get, params }) => ownPreview(get(identity)!, params.id, listPhotos))
router.get(api.photo, ({ get, params }) =>
  ownPreview(get(identity)!, params.id, (j) => servePhoto(j, params.photo)),
)
router.get(api.originals, ({ get, params }) => ownPreview(get(identity)!, params.id, originals))
router.get(api.status, ({ get, params }) => ownPreview(get(identity)!, params.id, uploadStatus))
router.post(api.upload, ({ get, params }) =>
  ownPreview(get(identity)!, params.id, (j, auth) => {
    const data = get(body)
    if (
      data.confirm !== 'upload' ||
      data.gaps !== 'reviewed' ||
      typeof data.title !== 'string' ||
      !data.title.trim() ||
      data.title.length > 100 ||
      typeof data.description !== 'string' ||
      (data.bike !== undefined && typeof data.bike !== 'string') ||
      (data.removal !== undefined && data.removal !== 'removed')
    )
      return failure('Review the joins and confirm before uploading.')
    if (!canUpload(auth)) return failure('Reconnect Strava and allow uploads.', 403)
    // Continue only prepares the dialog, even if another client has since
    // confirmed removal. Explicit submissions and retries include removal.
    if (
      data.removal !== 'removed' &&
      j.removalConfirmed &&
      ['ready', 'failed', 'duplicate'].includes(j.state)
    )
      return Response.json(uploadResult(j, '', 'removed'))
    const form = new FormData()
    for (const key of ['title', 'description', 'confirm', 'gaps', 'removal', 'bike'])
      if (typeof data[key] === 'string') form.set(key, data[key])
    return submitUpload(
      auth,
      j,
      form,
      (saved, error, preparation) => Response.json(uploadResult(saved, error, preparation)),
      async () => {
        const latest = await job(j.id, auth.id)
        return latest ? Response.json(uploadResult(latest)) : missing()
      },
    )
  }),
)

export async function serveMobile(request: Request) {
  let response: Response
  try {
    response = await router.fetch(request)
    if (!response.ok && !response.headers.get('Content-Type')?.includes('application/json'))
      response = failure('Request unavailable.', response.status)
  } catch (error) {
    response =
      error instanceof StravaError
        ? failure(error.message, error.status === 401 ? 401 : error.status === 429 ? 429 : 502)
        : failure('Stitch could not complete this request. Please try again.', 503)
  }
  response.headers.set('Cache-Control', 'private, no-store')
  response.headers.set('Referrer-Policy', 'no-referrer')
  response.headers.set('X-Robots-Tag', 'noindex, nofollow')
  response.headers.set('X-Content-Type-Options', 'nosniff')
  return response
}
