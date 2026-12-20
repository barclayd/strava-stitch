import { randomBytes, timingSafeEqual } from 'node:crypto'
import { createController } from 'remix/router'
import { Session } from 'remix/session'
import { redirect } from 'remix/response/redirect'
import { routes } from '../../routes.ts'
import { connectAccount, requestAccess } from './connect.ts'
import { forgetAccount } from '../../data/store.ts'
import { placement, type AnalyticsPlacement } from '../../analytics.ts'
import { track } from '../../data/analytics.ts'
import { connectionFailureReason, type ConnectionStage } from './connection-failure.ts'
import { revokeAssistantGrants } from '../../data/oauth.ts'
import { safeReturn, takeReturn } from './return-to.ts'

export default createController(routes.auth, {
  actions: {
    connect({ get }) {
      const session = get(Session),
        state = Buffer.from(randomBytes(32)).toString('hex'),
        source = placement(get(FormData).get('source'))
      session.set('oauth', {
        state,
        expires: Date.now() + 600000,
        source,
        returnTo: takeReturn(session),
      })
      track('strava_connect_started', 'home', source)
      return requestAccess(state, routes.auth.callback.href())
    },
    async callback({ get, url }) {
      const session = get(Session)
      const pending = session.get('oauth') as
        | { state: string; expires: number; source?: AnalyticsPlacement; returnTo?: string }
        | undefined
      session.unset('oauth')
      const state = url.searchParams.get('state') ?? ''
      if (
        !pending ||
        pending.expires < Date.now() ||
        !/^[a-f0-9]{64}$/.test(state) ||
        state.length !== pending.state.length ||
        !timingSafeEqual(Buffer.from(state), Buffer.from(pending.state))
      ) {
        track(
          !pending
            ? 'oauth_missing_session'
            : pending.expires < Date.now()
              ? 'oauth_expired'
              : 'oauth_invalid_state',
          'home',
        )
        return new Response('This connection request expired. Return to Stitch and try again.', {
          status: 400,
        })
      }
      if (url.searchParams.has('error')) {
        track('strava_connect_cancelled', 'home', pending.source)
        session.flash('error', 'Connection cancelled. You can still explore the example.')
        return redirect(routes.home.href(), 303)
      }
      const code = url.searchParams.get('code')
      if (!code) {
        track('strava_connect_failed', 'home', pending.source, 'missing_code')
        return new Response('Missing authorization code.', { status: 400 })
      }
      let stage: ConnectionStage = 'token_exchange_failed'
      try {
        const { athleteId, scope } = await connectAccount(code, url, (step) => {
          stage = step
        })
        session.regenerateId(true)
        session.set('athleteId', athleteId)
        track('strava_connected', 'workspace', pending.source)
        if (!scope.includes('activity:write'))
          track('strava_write_missing', 'workspace', pending.source)
        return redirect(safeReturn(pending.returnTo) ?? routes.home.href(), 303)
      } catch (error) {
        track(
          'strava_connect_failed',
          'home',
          pending.source,
          connectionFailureReason(error, stage),
        )
        session.flash(
          'error',
          error instanceof Error ? error.message : 'Could not connect to Strava.',
        )
        return redirect(routes.home.href(), 303)
      }
    },
    logout({ get }) {
      get(Session).destroy()
      return redirect(routes.home.href(), 303)
    },
    async disconnect({ get }) {
      const session = get(Session),
        id = session.get('athleteId')
      if (typeof id === 'number') {
        await forgetAccount(id)
        await revokeAssistantGrants(id)
      }
      session.unset('athleteId')
      session.unset('oauth')
      session.regenerateId(true)
      session.flash(
        'error',
        'Your data has been removed from Stitch. You can also revoke access in Strava → Settings → My Apps.',
      )
      return redirect(routes.home.href(), 303)
    },
  },
})
