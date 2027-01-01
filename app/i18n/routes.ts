import { publicPages, type PublicPage } from '../seo.ts'
import { languages, type Language } from './languages.ts'
import { localizedPath } from './paths.ts'

const byPath = new Map<string, { language: Language; path: string }>()
const byEnglish = new Map<string, Record<Language, string>>()
for (const [name, { path }] of Object.entries({ ...publicPages, example: { path: '/example' } })) {
  const variants = {} as Record<Language, string>
  for (const language of languages) {
    const localized = localizedPath(name as PublicPage | 'example', path, language)
    variants[language] = localized
    byPath.set(localized, { language, path })
  }
  byEnglish.set(path, variants)
}
export const resolvePage = (pathname: string) => byPath.get(pathname)
export function pageLink(url: string, lang: Language) {
  const path = url.split(/[?#]/, 1)[0]
  return (byEnglish.get(path)?.[lang] ?? path) + url.slice(path.length)
}
