import { language, preferredLanguage, type Language } from './languages.ts'
import { resolvePage, pageLink } from './routes.ts'

export type LanguageContext = {
  language: Language
  imperial?: boolean
  suggestion?: Language
  path: string
  query: string
}
function cookie(request: Request, name: string) {
  const item = request.headers
    .get('cookie')
    ?.split(';')
    .map((x) => x.trim())
    .find((x) => x.startsWith(name + '='))
  return language(item?.slice(name.length + 1))
}
export function imperialUnits(request: Request) {
  const preference = request.headers
    .get('cookie')
    ?.match(/(?:^|;\s*)stitch_units=(mi|km)(?:;|$)/)?.[1]
  if (preference) return preference === 'mi'
  return /^[a-z]{2,3}-(US|LR|MM)\b/i.test(request.headers.get('Accept-Language') ?? '')
}
export function webLanguage(request: Request) {
  const url = new URL(request.url)
  const read = request.method === 'GET' || request.method === 'HEAD'
  const page = read ? resolvePage(url.pathname) : undefined
  const saved = cookie(request, 'stitch_preference')
  const current = cookie(request, 'stitch_language')
  const lang = page?.language ?? current ?? saved ?? 'en'
  const suggestion =
    read && url.pathname === '/' && !saved
      ? preferredLanguage(request.headers.get('Accept-Language'))
      : undefined
  const path = page?.path ?? url.pathname
  const query = new URLSearchParams()
  const sport = url.searchParams.get('sport'),
    number = url.searchParams.get('page')
  if (path === '/example' && sport && /^[a-z]{1,12}$/.test(sport)) query.set('sport', sport)
  if (path === '/' && number && /^\d{1,4}$/.test(number)) query.set('page', number)
  const context: LanguageContext = {
    language: lang,
    imperial: imperialUnits(request),
    path,
    query: query.size ? '?' + query : '',
    suggestion: suggestion !== 'en' ? suggestion : undefined,
  }
  const redirect =
    read && url.pathname === '/' && !url.search && saved && saved !== 'en' && current !== 'en'
  if (redirect)
    return new Response(null, {
      status: 302,
      headers: {
        Location: pageLink('/', saved),
        'Cache-Control': 'private, no-store',
        Vary: 'Cookie',
      },
    })
  url.pathname = path
  return {
    context,
    request: page && lang !== 'en' ? new Request(url.href, request) : request,
    finish(response: Response) {
      // A session cookie carries the page language across the native Strava round trip.
      if (
        page &&
        request.method === 'GET' &&
        lang !== (current ?? 'en') &&
        response.ok &&
        !request.headers.get('sec-purpose')?.includes('prefetch')
      )
        response.headers.append(
          'Set-Cookie',
          `stitch_language=${lang}; Path=/; SameSite=Lax${url.protocol === 'https:' ? '; Secure' : ''}`,
        )
      const location = response.headers.get('Location')
      if (location?.startsWith('/') && lang !== 'en')
        response.headers.set('Location', pageLink(location, lang))
      if (response.headers.get('content-type')?.includes('text/html'))
        response.headers.set('Content-Language', lang)
    },
  }
}
