import type { OAuthProviderOptions } from '@cloudflare/workers-oauth-provider'
import { runtime } from './runtime.ts'

/** The one permission an assistant can hold: create and read the athlete's own Stitch previews. */
export const assistantScope = 'stitches'
export const mcpPath = '/mcp'
export const oauthPaths = {
  authorize: '/oauth/authorize',
  token: '/oauth/token',
  register: '/oauth/register',
} as const

/** Encrypted with each grant. connectionId ties it to one Strava connection, so reconnecting ends it. */
export type GrantProps = { athleteId: number; connectionId: string }

export const isGrantProps = (value: unknown): value is GrantProps =>
  typeof value === 'object' &&
  value !== null &&
  Number.isSafeInteger((value as GrantProps).athleteId) &&
  typeof (value as GrantProps).connectionId === 'string' &&
  (value as GrantProps).connectionId.length > 0

/** Paths the OAuth provider owns. Everything else, including the consent page, stays with the app. */
export const isProviderPath = (pathname: string) =>
  pathname === mcpPath ||
  pathname.startsWith(mcpPath + '/') ||
  pathname === oauthPaths.token ||
  pathname === oauthPaths.register ||
  pathname.startsWith('/.well-known/oauth-')

type ApiHandler = NonNullable<OAuthProviderOptions<Env>['apiHandler']>
const notFound = {
  fetch: async () =>
    new Response('Not found', { status: 404, headers: { 'Cache-Control': 'private, no-store' } }),
}

export function oauthOptions(
  origin: string,
  apiHandler: ApiHandler = notFound,
): OAuthProviderOptions<Env> {
  return {
    apiRoute: mcpPath,
    apiHandler,
    defaultHandler: notFound,
    authorizeEndpoint: origin + oauthPaths.authorize,
    tokenEndpoint: origin + oauthPaths.token,
    clientRegistrationEndpoint: origin + oauthPaths.register,
    scopesSupported: [assistantScope],
    requiredScopes: [assistantScope],
    accessTokenTTL: 3600,
    // A grant ends after two weeks without use, as the privacy page says. Each refresh restarts it.
    refreshTokenTTL: 14 * 86400,
    refreshTokenIdleTTL: 14 * 86400,
    clientRegistrationTTL: 90 * 86400,
    resourceMetadata: {
      resource: origin + mcpPath,
      resource_name: 'Stitch',
      bearer_methods_supported: ['header'],
    },
    onError: ({ code, status }) => {
      if (status >= 500) console.error(JSON.stringify({ event: 'oauth_failed', code }))
    },
  }
}

/** End every assistant grant for an athlete, for example when they remove their Stitch connection. */
export async function revokeAssistantGrants(athleteId: number) {
  const oauth = runtime().oauth?.()
  if (!oauth) return
  const userId = String(athleteId)
  try {
    const grants = []
    let cursor: string | undefined
    do {
      const page = await oauth.listUserGrants(userId, { cursor })
      grants.push(...page.items)
      cursor = page.cursor
    } while (cursor)
    await Promise.all(grants.map((grant) => oauth.revokeGrant(grant.id, userId)))
  } catch {
    console.warn('assistant_grant_revoke_failed')
  }
}
