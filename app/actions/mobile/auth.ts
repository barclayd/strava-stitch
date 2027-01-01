import { createController } from 'remix/router'
import { Session } from 'remix/session'
import { timingSafeEqual } from 'node:crypto'
import { routes } from '../../routes.ts'
import { nativePlatform, placement, type AnalyticsPlacement } from '../../analytics.ts'
import { runtime } from '../../data/runtime.ts'
import { issueCode, nonce, takeBikeTicket, validNonce, type AppRequest } from '../../data/mobile.ts'
import { track } from '../../data/analytics.ts'
import { requestAccess, connectAccount, type BikeAccess } from '../auth/connect.ts'
import { connectionFailureReason, type ConnectionStage } from '../auth/connection-failure.ts'

type Pending = AppRequest & {
  bikes?: BikeAccess & { preview: string }
  csrf: string
  expires: number
  source: AnalyticsPlacement
}
function appAnalytics(pending: AppRequest) {
  const analytics = runtime().analytics
  if (!pending.analytics) analytics.enabled = false
  analytics.attribution = { platform: pending.platform }
}
function finish(state: string, result: { code: string } | { error: string }) {
  const target = new URL('com.barksoft.stitch://auth/callback')
  target.search = new URLSearchParams({ state, ...result }).toString()
  return new Response(null, { status: 303, headers: { Location: target.href } })
}
export default createController(routes.appAuth, {
  actions: {
    async authorize({ request, url, get }) {
      const params = url.searchParams,
        platform = nativePlatform(params.get('platform')),
        state = params.get('state'),
        challenge = params.get('challenge')
      if (
        request.method !== 'GET' ||
        !platform ||
        !validNonce(state) ||
        !validNonce(challenge) ||
        [...params.keys()].some(
          (k) =>
            !['platform', 'state', 'challenge', 'analytics', 'source', 'bikes'].includes(k) ||
            params.getAll(k).length !== 1,
        )
      )
        return new Response('Open Stitch and start the connection again.', { status: 400 })
      const pending: Pending = {
        platform,
        source: placement(params.get('source')),
        state,
        challenge,
        analytics: params.get('analytics') === '1' && runtime().analytics.enabled,
        csrf: nonce(),
        expires: Date.now() + 600000,
      }
      if (params.has('bikes')) {
        pending.bikes = await takeBikeTicket(params.get('bikes')!, pending)
        if (!pending.bikes) return finish(state, { error: 'expired' })
      }
      appAnalytics(pending)
      get(Session).set('mobileOAuth', pending)
      if (!pending.bikes) track('strava_connect_started', 'home', pending.source)
      return requestAccess(
        pending.csrf,
        routes.appAuth.callback.href(),
        pending.source,
        pending.bikes,
      )
    },
    async callback({ request, url, get }) {
      if (request.method !== 'GET') return new Response(null, { status: 405 })
      const session = get(Session),
        pending = session.get('mobileOAuth') as Pending | undefined
      const state = url.searchParams.get('state')
      if (!pending)
        return new Response('The connection expired. Start again in Stitch.', { status: 400 })
      appAnalytics(pending)
      if (!validNonce(state) || !timingSafeEqual(Buffer.from(pending.csrf), Buffer.from(state))) {
        track('oauth_invalid_state', 'home')
        return new Response('This connection did not match. Start again in Stitch.', {
          status: 400,
        })
      }
      session.unset('mobileOAuth')
      session.regenerateId(true)
      if (pending.expires <= Date.now()) {
        track('oauth_expired', 'home')
        return finish(pending.state, { error: 'expired' })
      }
      if (url.searchParams.has('error')) {
        if (!pending.bikes) track('strava_connect_cancelled', 'home', pending.source)
        return finish(pending.state, { error: 'cancelled' })
      }
      const code = url.searchParams.get('code')
      if (!code) {
        if (!pending.bikes) track('strava_connect_failed', 'home', pending.source, 'missing_code')
        return finish(pending.state, { error: 'missing_code' })
      }
      let stage: ConnectionStage = 'token_exchange_failed'
      try {
        const { athleteId, connectionId, scope } = await connectAccount(
          code,
          url,
          (step) => {
            stage = step
          },
          pending.bikes,
        )
        const handoff = await issueCode(athleteId, connectionId, pending, pending.bikes?.preview)
        if (pending.bikes) return finish(pending.state, { code: handoff })
        track('strava_connected', 'workspace', pending.source)
        if (!scope.includes('activity:write'))
          track('strava_write_missing', 'workspace', pending.source)
        return finish(pending.state, { code: handoff })
      } catch (error) {
        if (!pending.bikes)
          track(
            'strava_connect_failed',
            'home',
            pending.source,
            connectionFailureReason(error, stage),
          )
        return finish(pending.state, { error: 'connection_failed' })
      }
    },
  },
})
