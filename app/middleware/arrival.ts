import type { Session } from 'remix/session'
import { isGuide, type Attribution } from '../analytics.ts'
import { runtime } from '../data/runtime.ts'
import { publicPages, type PublicPage } from '../seo.ts'

type Visit = Attribution & { expires: number }
const pages = Object.keys(publicPages) as PublicPage[]

export function channelFor(request: Request): Attribution['channel'] {
  const url = new URL(request.url)
  const tag = url.searchParams.get('utm_source')?.toLowerCase()
  if (tag === 'youtube' || tag === 'google') return tag
  if (
    tag &&
    ['chatgpt', 'chatgpt.com', 'gemini', 'claude', 'perplexity', 'copilot', 'codex'].includes(tag)
  )
    return 'ai'
  const from = request.headers.get('Referer')
  if (!from) return 'direct'
  try {
    const ref = new URL(from)
    if (ref.origin === url.origin) return 'direct'
    const matches = (host: string) => ref.hostname === host || ref.hostname.endsWith('.' + host)
    if (
      [
        'chatgpt.com',
        'chat.openai.com',
        'claude.ai',
        'gemini.google.com',
        'perplexity.ai',
        'copilot.microsoft.com',
        'grok.com',
      ].some(matches)
    )
      return 'ai'
    if (['youtube.com', 'youtu.be'].some(matches)) return 'youtube'
    if (/^(www\.)?google\.(com|[a-z]{2}|co\.[a-z]{2}|com\.[a-z]{2})$/.test(ref.hostname))
      return 'google'
  } catch {
    /* Drop invalid referrers. */
  }
  return 'other'
}

// Classify public landings only. OAuth return URLs must never overwrite the referring source.
export function recordArrival(session: Session, request: Request) {
  const { analytics } = runtime()
  if (request.method === 'HEAD' || analytics.attribution?.platform) return
  let visit = session.get('arrival') as Visit | undefined
  if (visit && (!analytics.enabled || visit.expires <= Date.now())) {
    session.unset('arrival')
    visit = undefined
  }
  if (!analytics.enabled) return
  const path = new URL(request.url).pathname
  const page = request.method === 'GET' && pages.find((key) => publicPages[key].path === path)
  if (page && !request.headers.get('sec-purpose')?.includes('prefetch')) {
    const guide = isGuide(page) ? page : undefined
    if (!visit) {
      visit = { channel: channelFor(request), guide, expires: Date.now() + 30 * 60_000 }
      analytics.track('arrival', page, 'unknown', undefined, visit)
      session.set('arrival', visit)
    } else if (guide && guide !== visit.guide) {
      visit = { ...visit, guide }
      session.set('arrival', visit)
    }
  }
  if (visit) analytics.attribution = { channel: visit.channel, guide: visit.guide }
}
