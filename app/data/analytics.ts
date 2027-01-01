import { language, type Language } from '../i18n/languages.ts'
import type {
  Attribution,
  Metrics,
  AnalyticsEvent,
  AnalyticsPage,
  AnalyticsPlacement,
  AnalyticsFailureReason,
} from '../analytics.ts'
import {
  analyticsOptedOut,
  analyticsPages,
  nativePlatform,
  channels,
  isGuide,
  timings,
  clientPoint,
  connectionFailureReasons,
  missingSessionReasons,
  photoZipFailures,
  previewFailureReasons,
} from '../analytics.ts'
import { runtime } from './runtime.ts'
import { analyticsDevice } from './analytics-device.ts'

export function timing(start?: number) {
  if (start === undefined) return
  const elapsed = Date.now() - start
  if (elapsed < 0) return
  const index = [2000, 5000, 10000, 30000, 60000, Infinity].findIndex((limit) => elapsed < limit)
  return timings[index]
}
export type Analytics = {
  language?: Language
  attribution?: Attribution
  enabled: boolean
  track(
    event: AnalyticsEvent,
    page: AnalyticsPage,
    placement?: AnalyticsPlacement,
    reason?: AnalyticsFailureReason,
    metrics?: Metrics,
  ): void
}

export function createAnalytics(
  env: Pick<Env, 'ANALYTICS_ENABLED' | 'FUNNEL'>,
  request?: Request,
): Analytics {
  const enabled =
    env.ANALYTICS_ENABLED === 'true' &&
    request?.method !== 'HEAD' &&
    request?.headers.get('DNT') !== '1' &&
    request?.headers.get('Sec-GPC') !== '1' &&
    !analyticsOptedOut(request?.headers.get('Cookie'))
  const device = enabled ? analyticsDevice(request?.headers) : 'unknown'
  const analytics: Analytics = {
    enabled,
    track(event, page, placement = 'unknown', reason, metrics) {
      if (!enabled || !analytics.enabled) return
      // Use the current client for interactive events. A background expiry or bike
      // update has no request, so it inherits the preview's client instead.
      const platform = nativePlatform(request ? analytics.attribution?.platform : metrics?.platform)
      const lang = !platform && language(request ? analytics.language : metrics?.language)
      const reasons =
        event === 'preview_failed'
          ? previewFailureReasons
          : event === 'strava_connect_failed'
            ? connectionFailureReasons
            : event === 'oauth_missing_session'
              ? missingSessionReasons
              : event === 'photo_zip_failed'
                ? photoZipFailures
                : []
      try {
        // Cloudflare writes this in the background. Analytics must never block an activity operation.
        env.FUNNEL.writeDataPoint({
          indexes: [event],
          blobs: [
            event,
            page,
            placement,
            'v1',
            reason && reasons.some((allowed) => allowed === reason) ? reason : '',
            platform ? 'mobile' : device,
            ...(metrics || platform || lang
              ? [
                  channels.find((value) => value === metrics?.channel) ?? '',
                  analyticsPages.find((value) => isGuide(value) && value === metrics?.guide) ?? '',
                  metrics?.format === 'gpx' || metrics?.format === 'fit' ? metrics.format : '',
                  timings.find((value) => value === metrics?.timing) ?? '',
                ]
              : []),
            ...(platform || lang ? [platform ?? ''] : []),
            ...(lang ? [lang] : []),
          ],
          doubles: [1],
        })
      } catch {
        console.warn(JSON.stringify({ event: 'analytics_unavailable' }))
      }
    },
  }
  return analytics
}

export const track = (
  event: AnalyticsEvent,
  page: AnalyticsPage,
  placement?: AnalyticsPlacement,
  reason?: AnalyticsFailureReason,
  metrics?: Metrics,
) =>
  runtime().analytics.track(
    event,
    page,
    placement,
    reason,
    metrics ?? runtime().analytics.attribution,
  )

// A stateless endpoint: it never loads an athlete, creates a session, or accepts conversion events.
export async function receiveAnalytics(request: Request, analytics: Analytics): Promise<Response> {
  const headers = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' }
  const reply = (status: number) => new Response(null, { status, headers })
  if (request.method !== 'POST') return reply(405)
  if (request.headers.get('origin') !== new URL(request.url).origin) return reply(403)
  if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json')
    return reply(415)
  if (Number(request.headers.get('content-length') ?? 0) > 512) return reply(413)
  if (!request.body) return reply(400)
  const reader = request.body.getReader(),
    chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > 512) {
      await reader.cancel()
      return reply(413)
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  try {
    const input = JSON.parse(new TextDecoder().decode(bytes))
    if (input && typeof input === 'object' && 'language' in input) {
      const lang = language(input.language)
      if (!lang) return reply(400)
      analytics.language = lang
      delete input.language
    }
    const point = clientPoint(input)
    if (!point) return reply(400)
    analytics.track(point.event, point.page, point.placement, point.reason)
    return reply(204)
  } catch {
    return reply(400)
  }
}
