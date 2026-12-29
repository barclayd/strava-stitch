import { createRouter, type MiddlewareContext } from 'remix/router'
import { render } from 'remix/middleware/render'
import { formData } from 'remix/middleware/form-data'
import { csrf } from 'remix/middleware/csrf'
import { getConfig } from './data/config.ts'
import { recordArrival } from './middleware/arrival.ts'
import { sessionMiddleware } from './middleware/session.ts'
import appAuthController from './actions/mobile/auth.ts'
import authController from './actions/auth/controller.tsx'
import stitchesController from './actions/stitches/controller.tsx'
import webhookController from './actions/webhooks/controller.ts'

import controller from './actions/controller.tsx'
import { videoHost } from './merge-video.ts'
import { routes } from './routes.ts'
import { Session } from 'remix/session'
import { canIndex, indexRobots, noIndex } from './seo.ts'
import { contentSecurityPolicy } from './csp.ts'
import oauthController from './actions/oauth/controller.tsx'

const renderMiddleware = render()
const formMiddleware = formData({ maxFiles: 0, maxParts: 32, maxTotalSize: 65536 })
const csrfMiddleware = csrf({ allowMissingOrigin: false })
type AppContext = MiddlewareContext<
  [typeof sessionMiddleware, typeof formMiddleware, typeof renderMiddleware]
>

declare module 'remix/router' {
  interface RouterTypes {
    context: AppContext
  }
}

export const router = createRouter<AppContext>({
  middleware: [
    async (context, next) => {
      if (context.url.origin !== getConfig().origin)
        return new Response('Unrecognized host.', { status: 403 })
      if (Number(context.request.headers.get('content-length') ?? 0) > 65536)
        return new Response('Request too large.', { status: 413 })
      const response = await next()
      response.headers.set('Cache-Control', 'private, no-store')
      response.headers.set(
        'Referrer-Policy',
        context.url.pathname.startsWith('/mobile/')
          ? 'no-referrer'
          : context.url.pathname === routes.auth.callback.href()
            ? 'strict-origin'
            : 'same-origin',
      )
      response.headers.set('X-Content-Type-Options', 'nosniff')
      // A page that sets its own policy, such as assistant consent, keeps it.
      if (!response.headers.has('Content-Security-Policy'))
        response.headers.set(
          'Content-Security-Policy',
          contentSecurityPolicy({
            frameSrc: [routes.home.href(), routes.video.href()].includes(context.url.pathname)
              ? videoHost
              : undefined,
          }),
        )
      return response
    },
    sessionMiddleware,
    async (context, next) => {
      const session = context.get(Session)
      if (session) recordArrival(session, context.request)
      const personalized =
        typeof session?.get('athleteId') === 'number' ||
        (context.url.pathname === '/' && !!session?.get('error'))
      const response = await next()
      response.headers.set(
        'X-Robots-Tag',
        response.status === 200 &&
          ['GET', 'HEAD'].includes(context.request.method) &&
          canIndex(context.url, personalized)
          ? indexRobots
          : noIndex,
      )
      return response
    },
    formMiddleware,
    async (context, next) =>
      context.url.pathname === routes.webhooks.receive.href()
        ? next()
        : csrfMiddleware(context, next),
    renderMiddleware,
  ],
})

router.map(routes, controller)
router.map(routes.auth, authController)
router.map(routes.appAuth, appAuthController)
router.map(routes.stitches, stitchesController)
router.map(routes.webhooks, webhookController)
router.map(routes.oauth, oauthController)
