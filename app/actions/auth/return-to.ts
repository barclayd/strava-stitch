import type { Session } from 'remix/session'
import { oauthPaths } from '../../data/oauth.ts'

const key = 'returnTo'
const lifetime = 30 * 60000
const base = 'https://stitch.invalid'

/** Only same-site pages that need a Strava connection first: assistant consent and review links. */
export function safeReturn(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value.startsWith('/') || value.length > 4096) return
  let url: URL
  try {
    url = new URL(value, base)
  } catch {
    return
  }
  if (url.origin !== base) return
  if (url.pathname === oauthPaths.authorize && url.search) return url.pathname + url.search
  if (/^\/stitches\/[0-9a-f-]{36}$/.test(url.pathname)) return url.pathname
}

export function rememberReturn(session: Session, url: URL) {
  const path = safeReturn(url.pathname + url.search)
  if (path) session.set(key, { path, expires: Date.now() + lifetime })
}

export function takeReturn(session: Session): string | undefined {
  const value = session.get(key) as { path?: unknown; expires?: unknown } | undefined
  session.unset(key)
  return typeof value?.expires === 'number' && value.expires > Date.now()
    ? safeReturn(value.path)
    : undefined
}
