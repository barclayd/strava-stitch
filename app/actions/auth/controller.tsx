import { t, link } from '../../i18n/translate.ts'
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { getCsrfToken } from 'remix/middleware/csrf'
import { Document } from '../document.tsx'
import { Brand } from '../../ui/shell.tsx'
import { StravaConnect } from '../../ui/strava.tsx'
import { createController } from 'remix/router'
import { Session } from 'remix/session'
import { redirect } from 'remix/response/redirect'
import { routes } from '../../routes.ts'
import { prepareBikeAccess } from '../stitches/bikes.ts'
import { connectAccount, requestAccess, type BikeAccess } from './connect.ts'
import { account, forgetAccount, job } from '../../data/store.ts'
import { placement, type AnalyticsPlacement } from '../../analytics.ts'
import { track } from '../../data/analytics.ts'
import { signInLimit } from '../../data/session-lifetime.ts'
import { runtime } from '../../data/runtime.ts'
import { connectionFailureReason, type ConnectionStage } from './connection-failure.ts'
import { revokeAssistantGrants } from '../../data/oauth.ts'
import { safeReturn, takeReturn } from './return-to.ts'

export default createController(routes.auth, {
  actions: {
    async connect({ get }) {
      const session = get(Session),
        state = Buffer.from(randomBytes(32)).toString('hex'),
        form = get(FormData),
        source = placement(form.get('source'))
      const preview = form.get('bikePreview')
      if (preview !== null) {
        const id = session.get('athleteId')
        const auth = typeof id === 'number' && (await account(id))
        if (!auth || typeof preview !== 'string' || !/^[a-f0-9-]{36}$/.test(preview))
          return new Response('Preview unavailable.', { status: 404 })
        const j = await job(preview, auth.id)
        if (!j) return new Response('Preview unavailable.', { status: 404 })
        const returnTo = routes.stitches.show.href({ id: preview })
        const bikes = await prepareBikeAccess(j, auth, form.get('title'), form.get('description'))
        if (!bikes) return redirect(returnTo + '#activity-bike', 303)
        session.set('oauth', { state, expires: Date.now() + 600000, bikes, returnTo })
        return requestAccess(state, routes.auth.callback.href(), source, bikes)
      }
      session.set('oauth', {
        state,
        expires: Date.now() + 600000,
        source,
        ...(runtime().analytics.enabled && form.get('videoPlayed') === '1'
          ? { videoPlayed: true }
          : {}),
        returnTo: takeReturn(session),
      })
      track('strava_connect_started', 'home', source)
      return requestAccess(state, routes.auth.callback.href(), source)
    },
    async callback(context) {
      const { get, url, request } = context
      const session = get(Session)
      const pending = session.get('oauth') as
        | {
            state: string
            expires: number
            bikes?: BikeAccess
            source?: AnalyticsPlacement
            returnTo?: string
            videoPlayed?: boolean
          }
        | undefined
      const signedIn = typeof session.get('athleteId') === 'number'
      function recover(message: string, retry = true) {
        return context.render(
          <Document title={t('Reconnect to Strava — Stitch')}>
            <header class="site-header">
              <Brand />
              <a class="inline-link" href={link(routes.home.href())}>
                {t('Return to Stitch')}
              </a>
            </header>
            <main class="prose-page consent-page">
              <h1>{t('Let’s get you back to Stitch.')}</h1>
              <p class="lead">{t(message)}</p>
              {signedIn ? (
                <div class="consent-actions">
                  <a class="button button-dark" href={link(routes.home.href())}>
                    {t('Your Activities →')}
                  </a>
                </div>
              ) : retry ? (
                <form data-rmx-document method="post" action={routes.auth.connect.href()}>
                  <input type="hidden" name="_csrf" value={getCsrfToken(context)} />
                  <StravaConnect source="reconnect" />
                </form>
              ) : null}
            </main>
          </Document>,
          { status: 400 },
        )
      }
      const state = url.searchParams.get('state') ?? ''
      const validState =
        /^[a-f0-9]{64}$/.test(state) && url.searchParams.getAll('state').length === 1
      if (!pending) {
        const reason =
          !validState || !(url.searchParams.has('code') || url.searchParams.has('error'))
            ? 'malformed_callback'
            : signedIn
              ? 'already_connected'
              : /(?:^|;\s*)stitch_session=./.test(request.headers.get('cookie') ?? '')
                ? 'no_pending_request'
                : 'no_cookie'
        track('oauth_missing_session', 'home', 'unknown', reason)
        return recover(
          signedIn
            ? 'You’re already signed in. This link can’t be used again.'
            : 'We couldn’t find your connection request in this browser. Try again here and finish in the same browser with cookies enabled.',
        )
      }
      if (pending.expires <= Date.now() && !pending.bikes) {
        session.unset('oauth')
        track('oauth_expired', 'home')
        return recover(
          'Your connection request expired. Start again and return to this browser within 10 minutes.',
        )
      }
      // A late return from another tab must never consume the current request.
      if (
        !validState ||
        state.length !== pending.state.length ||
        !timingSafeEqual(Buffer.from(state), Buffer.from(pending.state))
      ) {
        track('oauth_invalid_state', 'home')
        return recover(
          'This link doesn’t match your latest request. Finish connecting in your most recent Strava tab, or return to Stitch to start again.',
          false,
        )
      }
      session.unset('oauth')
      if (pending.bikes) {
        const target = safeReturn(pending.returnTo)
        if (!target || pending.bikes.athleteId !== session.get('athleteId'))
          return redirect(routes.home.href(), 303)
        const code = url.searchParams.get('code')
        if (code && !url.searchParams.has('error') && pending.expires > Date.now()) {
          try {
            await connectAccount(code, url, () => {}, pending.bikes)
            session.regenerateId(true)
            session.flash('bikeReturn', target)
          } catch {
            session.flash(
              'error',
              'Couldn’t connect your bike list. You can still upload with the automatic selection.',
            )
          }
        }
        return redirect(target + '#activity-bike', 303)
      }
      if (url.searchParams.has('error')) {
        track('strava_connect_cancelled', 'home', pending.source)
        session.flash('error', 'Connection cancelled. You can still explore the example.')
        return redirect(routes.home.href(), 303)
      }
      const code = url.searchParams.get('code')
      if (!code) {
        track('strava_connect_failed', 'home', pending.source, 'missing_code')
        return recover(
          'Strava didn’t send a connection code. Try connecting again in this browser.',
        )
      }
      let stage: ConnectionStage = 'token_exchange_failed'
      try {
        const { athleteId, connectionId, scope } = await connectAccount(code, url, (step) => {
          stage = step
        })
        session.regenerateId(true)
        // An already-open picker must never fetch a different athlete’s next page.
        if (session.get('athleteId') !== athleteId) session.unset('_csrf')
        session.set('athleteId', athleteId)
        session.set('connectionId', connectionId)
        session.set('absoluteExpires', signInLimit())
        track('strava_connected', 'workspace', pending.source)
        if (pending.videoPlayed) track('strava_connected_after_video', 'workspace', pending.source)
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
      session.unset('absoluteExpires')
      session.unset('connectionId')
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
