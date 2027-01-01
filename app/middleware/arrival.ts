import { assistantSources } from '../analytics.ts'
import type { Session } from 'remix/session'
import { isGuide, type Attribution } from '../analytics.ts'
import { runtime } from '../data/runtime.ts'
import { publicPages, type PublicPage } from '../seo.ts'

type Visit = Attribution & { expires: number }
const pages = Object.keys(publicPages) as PublicPage[]

export function assistantSource(request: Request) {
  const url = new URL(request.url)
  const tag = url.searchParams.get('utm_source')?.toLowerCase()
  const source = assistantSources.find(
    (s) => s === tag || (s === 'chatgpt' && tag === 'chatgpt.com'),
  )
  if (source) return source
  try {
    const host = new URL(request.headers.get('Referer') ?? '').hostname
    const domains = {
      chatgpt: ['chatgpt.com', 'chat.openai.com'],
      gemini: ['gemini.google.com'],
      claude: ['claude.ai'],
      perplexity: ['perplexity.ai'],
      copilot: ['copilot.microsoft.com'],
      codex: [],
      grok: ['grok.com'],
    }
    return assistantSources.find((s) =>
      domains[s].some((d) => host === d || host.endsWith('.' + d)),
    )
  } catch {
    return
  }
}
export function channelFor(request: Request): Attribution['channel'] {
  const url = new URL(request.url)
  const tag = url.searchParams.get('utm_source')?.toLowerCase()
  if (tag === 'youtube' || tag === 'google') return tag
  if (assistantSource(request)) return 'ai'
  const from = request.headers.get('Referer')
  if (!from) return 'direct'
  try {
    const ref = new URL(from)
    if (ref.origin === url.origin) return 'direct'
    const matches = (host: string) => ref.hostname === host || ref.hostname.endsWith('.' + host)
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
      analytics.track(
        'arrival',
        page,
        visit.channel === 'ai' ? (assistantSource(request) ?? 'unknown') : 'unknown',
        undefined,
        visit,
      )
      session.set('arrival', visit)
    } else if (guide && guide !== visit.guide) {
      visit = { ...visit, guide }
      session.set('arrival', visit)
    }
  }
  if (visit) analytics.attribution = { channel: visit.channel, guide: visit.guide }
}
