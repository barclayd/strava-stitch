import { createCookie } from 'remix/cookie'
import type { session } from 'remix/middleware/session'
import { Session } from 'remix/session'
import { runtime } from '../data/runtime.ts'
import { sessionExpiry, visitorLifetime } from '../data/session-lifetime.ts'
import { account } from '../data/store.ts'

// Keep Remix's signed, expiring cookie format. Its stock middleware fixes one
// Max-Age before the request, but our lifetime depends on the result of login.
function readSessionCookie(value: string | null): { id: string; expires: number } | null {
  if (!value) return null
  try {
    const data = JSON.parse(value)
    if (
      typeof data?.value === 'string' &&
      Number.isSafeInteger(data.expires) &&
      data.expires > Date.now()
    )
      return { id: data.value, expires: data.expires }
  } catch {
    // Invalid cookies start a fresh session.
  }
  return null
}

export const sessionMiddleware: ReturnType<typeof session> = async (context, next) => {
  const { config, sessions } = runtime()
  const cookie = createCookie('stitch_session', {
    secrets: [config.sessionSecret],
    httpOnly: true,
    sameSite: 'Lax',
    secure: config.origin.startsWith('https:'),
    path: '/',
  })
  if (context.has(Session)) throw new Error('Session already initialised.')
  const previous = readSessionCookie(await cookie.parse(context.headers.get('Cookie')))
  const current = await sessions.read(previous?.id ?? null)
  const owner = current.get('athleteId')
  if (typeof owner === 'number') {
    const auth = await account(owner)
    const connection = current.get('connectionId')
    // Older cookies didn't identify the grant. Only honour those against an
    // account that already existed at rollout, never a subsequent reconnection.
    if (!auth || (connection ? auth.connectionId !== connection : auth.requiresConnectionId)) {
      current.regenerateId(true)
      current.unset('athleteId')
      current.unset('connectionId')
      current.unset('absoluteExpires')
      current.unset('oauth')
      current.unset('mobileOAuth')
    } else if (previous && !current.has('absoluteExpires')) {
      // Honour the original deadline of a pre-upgrade cookie. Only a fresh
      // Strava sign-in can establish a new annual limit.
      current.set('absoluteExpires', previous.expires)
      if (auth.connectionId) current.set('connectionId', auth.connectionId)
    }
  }
  context.set(Session, current, { property: 'session' })
  const response = await next()
  if (current !== context.get(Session)) throw new Error('Session was replaced.')
  const limit = current.get('absoluteExpires')
  const signedIn = typeof limit === 'number' && typeof current.get('athleteId') === 'number'
  const renew = signedIn && response.status < 400 && !context.url.pathname.endsWith('/status')
  // Speculative requests must not consume flash data or extend a session.
  if (
    !current.deleteId &&
    !current.destroyed &&
    (context.request.method === 'HEAD' ||
      (context.request.method === 'GET' &&
        context.headers.get('sec-purpose')?.includes('prefetch')))
  )
    return response
  const now = Date.now()
  const expires = signedIn ? sessionExpiry(limit, now) : now + visitorLifetime
  const value = await sessions.save(current, renew)
  if (value === null) return response
  const result = new Response(response.body, response)
  result.headers.append(
    'Set-Cookie',
    await cookie.serialize(value ? JSON.stringify({ value, expires }) : '', {
      maxAge: value ? Math.max(0, Math.floor((expires - now) / 1000)) : 0,
    }),
  )
  return result
}
