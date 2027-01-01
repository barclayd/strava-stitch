import { webLanguage } from './app/i18n/request.ts'
import { serveMobile } from './app/actions/mobile/api.ts'
import { nativePlatform } from './app/analytics.ts'
import { packMerge, unpackMerge } from './app/data/preview-storage.ts'
import { recentStitch, recordCompletion } from './app/data/recent-stitch.ts'
import { isService, serveAgent } from './app/actions/agents/http.ts'
import { links } from './app/actions/agents/discovery.ts'
import { router } from './app/router.ts'
import { readConfig } from './app/data/config.ts'
import { withRuntime, type Runtime } from './app/data/runtime.ts'
import { persistentSessions } from './app/data/sessions.ts'
import { isPublicPath, noIndex, publicOrigin, robots, sitemap } from './app/seo.ts'
import { routes } from './app/routes.ts'
import { createAnalytics, receiveAnalytics } from './app/data/analytics.ts'
import { basemapPath } from './app/maps.ts'
import { serveBasemap } from './app/data/maps.ts'
import { rideOnCallback } from './app/data/ride-on.ts'
import { OAuthProvider, getOAuthApi } from '@cloudflare/workers-oauth-provider'
import { isGrantProps, isProviderPath, oauthOptions } from './app/data/oauth.ts'
import { serveMcp } from './app/actions/mcp/server.ts'
export { RideOnStrava } from './app/cloudflare/ride-on.ts'
export { OwnerStrava } from './app/cloudflare/owner.ts'
export { AthleteData, BrowserSession } from './app/cloudflare/durable-objects.ts'

export function createRuntime(env: Env, request?: Request, ctx?: ExecutionContext): Runtime {
  const athlete = (owner: number) => env.ATHLETES.getByName(String(owner))
  const config = readConfig(env)
  const analytics = createAnalytics(env, request)
  return {
    config,
    oauth: () => getOAuthApi(oauthOptions(config.origin), env),
    onUploadComplete: ctx
      ? () =>
          ctx.waitUntil(
            recordCompletion(env.RECENT_STITCHES).catch(() =>
              console.warn('recent_stitch_write_failed'),
            ),
          )
      : undefined,
    analytics,
    publishRideOnEvent:
      String(env.RIDEON_IMPORT_ENABLED) === 'true'
        ? async (event) => {
            await env.RIDEON_EVENTS.send(event)
          }
        : undefined,
    store: {
      account: (owner) => athlete(owner).account(),
      saveAccount: (value, expected) => athlete(value.id).saveAccount(value, expected),
      forgetAccount: (owner) => athlete(owner).forgetAccount(),
      invalidateAccount: (owner, token) => athlete(owner).invalidateAccount(token),
      verifyDeauthorization: (owner) => athlete(owner).verifyDeauthorization(),
      newJob: (owner, merge, assistant, metrics) =>
        athlete(owner).newJob(
          owner,
          packMerge(merge),
          assistant,
          analytics.enabled ? metrics : undefined,
        ),
      job: async (id, owner) => {
        const stored = await athlete(owner).job(
          id,
          owner,
          !analytics.enabled && request?.method !== 'HEAD',
        )
        return stored && { ...stored, merge: unpackMerge(stored.merge) }
      },
      jobs: (owner) => athlete(owner).jobs(owner),
      patchJob: (id, owner, patch, expectedState) =>
        athlete(owner).patchJob(id, owner, patch, expectedState),
      claimUpload: (id, owner, title, description) =>
        athlete(owner).claimUpload(id, owner, title, description),
      credentials: (owner) => athlete(owner).credentials(),
    },
    mobile: (key) => env.SESSIONS.getByName(key),
    sessions: persistentSessions({
      read: (id) => env.SESSIONS.getByName(id).read(),
      save: (id, data) => env.SESSIONS.getByName(id).save(data),
      renew: (id) => env.SESSIONS.getByName(id).renew(),
      revoke: (id) => env.SESSIONS.getByName(id).revoke(),
    }),
  }
}

// Assistants reach Stitch through MCP. The provider checks each bearer token before this runs.
const mcpApi = {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const { props, auth } = ctx as ExecutionContext & { props?: unknown; auth?: { token?: string } }
    if (!isGrantProps(props)) return new Response('Unauthorized', { status: 401 })
    return withRuntime(createRuntime(env, request, ctx), () =>
      serveMcp(request, props, auth?.token),
    )
  },
}
// Configuration only: one provider per origin, holding no athlete data.
const providers = new Map<string, OAuthProvider<Env>>()
function oauthProvider(origin: string) {
  let provider = providers.get(origin)
  if (!provider) providers.set(origin, (provider = new OAuthProvider(oauthOptions(origin, mcpApi))))
  return provider
}

async function boundedRequest(request: Request): Promise<Request | undefined> {
  // Strava verification can supply an empty GET body; never reconstruct it as a body-bearing GET.
  if (['GET', 'HEAD'].includes(request.method) || !request.body) return request
  if (Number(request.headers.get('content-length') ?? 0) > 65536) return undefined
  const reader = request.body.getReader(),
    chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > 65536) {
      await reader.cancel()
      return undefined
    }
    chunks.push(value)
  }
  const body = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    body.set(chunk, offset)
    offset += chunk.byteLength
  }
  return new Request(request, { body })
}

export default {
  async fetch(request, env, ctx): Promise<Response> {
    try {
      const url = new URL(request.url),
        runtime = createRuntime(env, request, ctx)
      if (url.origin !== runtime.config.origin) return unindexedError('Unrecognized host.', 403)
      if (url.pathname === routes.services.plugin.href()) {
        if (!['GET', 'HEAD'].includes(request.method))
          return unindexedError('Method not allowed.', 405)
        const file = await env.ASSETS.fetch(
          new Request(url.origin + url.pathname, { method: request.method }),
        )
        const headers = new Headers(file.headers)
        headers.set('X-Robots-Tag', noIndex)
        headers.set('Content-Disposition', 'attachment; filename="stitch-plugin.zip"')
        headers.set('Content-Type', 'application/zip')
        headers.set('Access-Control-Allow-Origin', '*')
        return new Response(file.body, { status: file.status, headers })
      }
      if (isService(url.pathname)) {
        const bounded = await boundedRequest(request)
        if (!bounded) return unindexedError('Request too large.', 413)
        return await serveAgent(bounded, runtime.analytics, async () => {
          const asset = await env.ASSETS.fetch(new Request(url.origin + '/client/ride-card.js'))
          if (!asset.ok) throw Error('Missing sample viewer')
          return asset.text()
        })
      }
      if (isProviderPath(url.pathname)) {
        const bounded = await boundedRequest(request)
        if (!bounded) return unindexedError('Request too large.', 413)
        const response = await oauthProvider(url.origin).fetch(bounded, env, ctx)
        const headers = new Headers(response.headers)
        headers.set('X-Robots-Tag', noIndex)
        return new Response(response.body, { status: response.status, headers })
      }
      if (url.pathname === routes.community.recent.href()) {
        const headers = {
          'X-Robots-Tag': noIndex,
          'Cache-Control': 'public, max-age=30',
          'X-Content-Type-Options': 'nosniff',
        }
        if (request.method !== 'GET')
          return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET' } })
        const latest = await recentStitch(env.RECENT_STITCHES)
        return Response.json(latest, { headers })
      }
      if (url.pathname === '/auth/ride-on/callback') return rideOnCallback(request)
      if (url.pathname === basemapPath) return serveBasemap(request, env.MAPS)
      if (url.pathname === routes.analytics.receive.href())
        return receiveAnalytics(request, runtime.analytics)
      if (['GET', 'HEAD'].includes(request.method)) {
        // Public crawl resources do not need a session, CSRF cookie, or Durable Object lookup.
        const isRobots = url.pathname === routes.crawl.robots.href()
        if (isRobots || url.pathname === routes.crawl.sitemap.href())
          return new Response(
            request.method === 'HEAD' ? null : isRobots ? robots(url.origin) : sitemap(url.origin),
            {
              headers: {
                'Content-Type': isRobots
                  ? 'text/plain; charset=utf-8'
                  : 'application/xml; charset=utf-8',
                'Cache-Control': 'public, max-age=3600',
                'X-Content-Type-Options': 'nosniff',
                'X-Robots-Tag': noIndex,
              },
            },
          )
        const normalized = url.pathname.replace(/\/+$/, '')
        if (normalized && normalized !== url.pathname && isPublicPath(normalized)) {
          url.pathname = normalized
          return new Response(null, {
            status: 308,
            headers: {
              Location: url.href,
              ...(url.origin === publicOrigin ? {} : { 'X-Robots-Tag': noIndex }),
            },
          })
        }
      }
      if (
        ['GET', 'HEAD'].includes(request.method) &&
        (url.pathname.startsWith('/client/') ||
          url.pathname.startsWith('/fonts/') ||
          url.pathname.startsWith('/images/') ||
          [
            '/styles.css',
            '/maps/maplibre.css',
            '/favicon.svg',
            '/favicon-96.png',
            '/apple-touch-icon.png',
            '/strava-connect.svg',
            '/strava-powered-by.svg',
          ].includes(url.pathname))
      ) {
        const asset = await env.ASSETS.fetch(request)
        const response = new Response(asset.body, asset)
        if (url.origin !== publicOrigin || response.status >= 400)
          response.headers.set('X-Robots-Tag', noIndex)
        return response
      }
      const bounded = await boundedRequest(request)
      if (!bounded) return unindexedError('Request too large.', 413)
      if (
        url.pathname.startsWith('/mobile/') &&
        url.pathname !== routes.appAuth.authorize.href() &&
        url.pathname !== routes.appAuth.callback.href()
      )
        return withRuntime(runtime, () => serveMobile(bounded))
      if (
        url.pathname === routes.demoDownload.href() &&
        nativePlatform(request.headers.get('X-Stitch-Platform'))
      )
        runtime.analytics.attribution = {
          platform: nativePlatform(request.headers.get('X-Stitch-Platform')),
        }
      const web = webLanguage(bounded)
      if (web instanceof Response) return web
      runtime.web = web.context
      if (!runtime.analytics.attribution?.platform)
        runtime.analytics.language = web.context.language
      const response = await withRuntime(runtime, () => router.fetch(web.request))
      web.finish(response)
      if (response.headers.get('X-Robots-Tag')?.startsWith('index,'))
        response.headers.set('Link', links)
      if (!response.headers.has('X-Robots-Tag')) response.headers.set('X-Robots-Tag', noIndex)
      return response
    } catch (error) {
      console.error(
        JSON.stringify({
          event: 'request_failed',
          type: error instanceof Error ? error.name : 'UnknownError',
        }),
      )
      return unindexedError('Something went wrong. Please refresh and try again.', 500)
    }
  },
} satisfies ExportedHandler<Env>

function unindexedError(message: string, status: number): Response {
  return new Response(message, {
    status,
    headers: { 'X-Robots-Tag': noIndex, 'Cache-Control': 'private, no-store' },
  })
}
