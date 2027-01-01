import { webContext } from '../data/runtime.ts'
import { languages, names } from '../i18n/languages.ts'
import { pageLink, resolvePage } from '../i18n/routes.ts'
import { t } from '../i18n/translate.ts'

export function LanguagePicker() {
  return () => {
    const page = webContext()
    if (!page || (!resolvePage(page.path) && !/^\/stitches\/[^/]+$/.test(page.path))) return null
    return (
      <details class="language-picker">
        <summary aria-label={t('Language') + ' · ' + names[page.language]} title={t('Language')}>
          <svg
            width="19"
            height="19"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.7"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="9.5" />
            <ellipse cx="12" cy="12" rx="4.4" ry="9.5" />
            <path d="M2.5 12h19" />
          </svg>
          <span>{names[page.language]}</span>
        </summary>
        <div class="language-options">
          {languages.map((code) => (
            <a
              key={code}
              lang={code}
              hrefLang={code}
              data-rmx-document
              data-language={code}
              aria-current={code === page.language ? 'true' : undefined}
              href={pageLink(page.path + page.query, code)}
            >
              {names[code]}
              {code === page.language && <span aria-hidden="true">✓</span>}
            </a>
          ))}
          <div class="unit-choice" role="group" aria-label={t('Distance units')}>
            {(['km', 'mi'] as const).map((unit) => (
              <button
                type="button"
                data-unit={unit}
                aria-pressed={(unit === 'mi') === !!page.imperial}
              >
                {unit} · {unit === 'mi' ? 'ft' : 'm'}
              </button>
            ))}
          </div>
        </div>
      </details>
    )
  }
}
const prompts = {
  de: 'Auf Deutsch weiterlesen',
  es: 'Continuar en español',
  fr: 'Continuer en français',
  it: 'Continua in italiano',
  nl: 'Verder in het Nederlands',
}
export function LanguageSuggestion() {
  return () => {
    const page = webContext(),
      code = page?.suggestion
    if (!code || code === 'en') return null
    return (
      <aside class="language-suggestion">
        <a
          data-rmx-document
          data-language={code}
          href={pageLink('/' + page.query, code)}
          lang={code}
          hrefLang={code}
        >
          {prompts[code]} →
        </a>
        <button type="button" data-keep-english>
          Keep English
        </button>
      </aside>
    )
  }
}
