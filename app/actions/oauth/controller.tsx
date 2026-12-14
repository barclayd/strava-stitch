import { createController } from 'remix/router'
import { Session } from 'remix/session'
import { getCsrfToken } from 'remix/middleware/csrf'
import { AuthorizationError, type AuthRequest } from '@cloudflare/workers-oauth-provider'
import { routes } from '../../routes.ts'
import { runtime } from '../../data/runtime.ts'
import { account, saveAccount, type Account } from '../../data/store.ts'
import { assistantScope, type GrantProps } from '../../data/oauth.ts'
import { contentSecurityPolicy } from '../../csp.ts'
import { rememberReturn } from '../auth/return-to.ts'
import { ConsentError, ConsentPage, type ConsentClient } from './consent-page.tsx'

const helpers = () => runtime().oauth?.()

async function signedIn(session: Session) {
  const id = session.get('athleteId')
  return typeof id === 'number' ? account(id) : undefined
}

/** Grants carry the connection they were approved with. Older accounts get one on first use. */
async function connected(auth: Account): Promise<Account | undefined> {
  if (auth.connectionId) return auth
  await saveAccount(auth)
  return account(auth.id)
}

/** The consent page may only submit back to Stitch, Strava, and the client it names. */
function consentHeaders(redirectUri: string, extra?: Headers) {
  const headers = new Headers(extra)
  headers.set(
    'Content-Security-Policy',
    contentSecurityPolicy({ formAction: [new URL(redirectUri).origin], frameAncestors: "'none'" }),
  )
  headers.set('X-Frame-Options', 'DENY')
  return headers
}

function withHeaders(response: Response, headers: Headers) {
  for (const [name, value] of headers)
    if (name.toLowerCase() === 'set-cookie') response.headers.append(name, value)
    else response.headers.set(name, value)
  return response
}

const refused = (error: unknown) =>
  error instanceof AuthorizationError
    ? error.description || 'The request from your assistant was not valid.'
    : 'The request from your assistant was not valid.'

export default createController(routes.oauth, {
  actions: {
    async authorize(context) {
      const oauth = helpers()
      if (!oauth) return new Response('Not found', { status: 404 })
      const session = context.get(Session),
        csrf = getCsrfToken(context)
      let request: AuthRequest
      try {
        request = await oauth.parseAuthRequest(context.request)
      } catch (error) {
        if (error instanceof AuthorizationError && error.redirectTo)
          return new Response(null, { status: 302, headers: { Location: error.redirectTo } })
        const response = await context.render(<ConsentError csrf={csrf} message={refused(error)} />)
        return new Response(response.body, { status: 400, headers: response.headers })
      }
      const description = await oauth.describeConsent(request)
      const client: ConsentClient = {
        name: description.clientDomain ?? description.clientName ?? 'An unnamed app',
        verified: !!description.clientDomain,
        redirectHost: description.redirectHost,
        loopback: description.redirectIsLoopback,
      }
      const auth = await signedIn(session)
      if (!auth) {
        rememberReturn(session, context.url)
        return withHeaders(
          await context.render(<ConsentPage csrf={csrf} client={client} />),
          consentHeaders(request.redirectUri),
        )
      }
      const consent = await oauth.beginConsent(request)
      return withHeaders(
        await context.render(
          <ConsentPage
            csrf={csrf}
            client={client}
            firstname={auth.firstname}
            handle={consent.handle}
          />,
        ),
        consentHeaders(request.redirectUri, consent.headers),
      )
    },
    async decide(context) {
      const oauth = helpers()
      if (!oauth) return new Response('Not found', { status: 404 })
      const session = context.get(Session),
        form = context.get(FormData),
        handle = form.get('handle'),
        decision = form.get('decision')
      if (typeof handle !== 'string' || (decision !== 'allow' && decision !== 'deny'))
        return new Response('Choose whether to allow the connection.', { status: 400 })
      const render = async (message: string) => {
        const response = await context.render(
          <ConsentError csrf={getCsrfToken(context)} message={message} />,
        )
        return new Response(response.body, { status: 400, headers: response.headers })
      }
      try {
        if (decision === 'deny') {
          const denied = await oauth.denyConsent(context.request, handle)
          return new Response(null, { status: 303, headers: denied.headers })
        }
        const auth = await signedIn(session)
        const current = auth && (await connected(auth))
        if (!current?.connectionId)
          return render('Connect Strava, then start again from your assistant.')
        const approved = await oauth.approveConsent(context.request, handle, {
          scope: [assistantScope],
        })
        const props: GrantProps = { athleteId: current.id, connectionId: current.connectionId }
        const { redirectTo } = await oauth.completeAuthorization({
          request: approved.request,
          userId: String(current.id),
          metadata: { approved: Date.now() },
          scope: [assistantScope],
          props,
        })
        const headers = new Headers(approved.headers)
        headers.set('Location', redirectTo)
        return new Response(null, { status: 303, headers })
      } catch (error) {
        if (error instanceof AuthorizationError && error.redirectTo)
          return new Response(null, { status: 303, headers: { Location: error.redirectTo } })
        return render(
          error instanceof AuthorizationError
            ? refused(error)
            : 'This approval expired or was already used.',
        )
      }
    },
  },
})
