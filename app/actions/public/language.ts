import { language, type Language } from '../../i18n/languages.ts'
import { track } from './interactions.ts'

function remember(code: Language) {
  try {
    const suffix = '; Path=/; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : '')
    document.cookie = 'stitch_language=' + code + suffix
    document.cookie = 'stitch_preference=' + code + '; Max-Age=31536000' + suffix
  } catch {
    /* Localised URLs work without cookies. */
  }
}

const openPicker = () => document.querySelector<HTMLDetailsElement>('.language-picker[open]')
document.addEventListener('keydown', (event) => {
  const picker = openPicker()
  if (event.key === 'Escape' && picker) {
    picker.open = false
    picker.querySelector('summary')?.focus()
  }
})
document.addEventListener('click', (event) => {
  const target = event.target
  if (!(target instanceof Element)) return
  const picker = openPicker()
  if (picker && (!picker.contains(target) || picker === target)) picker.open = false
  if (event.ctrlKey || event.shiftKey || event.metaKey || event.altKey || event.defaultPrevented)
    return
  const unit = target.closest<HTMLElement>('button[data-unit]')?.dataset.unit
  if (unit === 'mi' || unit === 'km') {
    if (target.closest('[aria-pressed=true]')) {
      if (picker) picker.open = false
      return
    }
    try {
      document.cookie =
        'stitch_units=' +
        unit +
        '; Path=/; Max-Age=31536000; SameSite=Lax' +
        (location.protocol === 'https:' ? '; Secure' : '')
    } catch {
      return
    }
    if (picker) picker.open = false
    document
      .querySelectorAll<HTMLElement>('.unit-choice button')
      .forEach((button) =>
        button.setAttribute('aria-pressed', String(button.dataset.unit === unit)),
      )
    if (unit === 'mi') document.documentElement.dataset.units = 'mi'
    else delete document.documentElement.dataset.units
    window.dispatchEvent(new Event('stitch-units-change'))
    return
  }
  const suggestion = target.closest<HTMLElement>('.language-suggestion')
  if (suggestion && target.closest('[data-keep-english]')) {
    remember('en')
    suggestion.remove()
    track(
      'language_dismissed',
      'header',
      undefined,
      language(suggestion.querySelector<HTMLElement>('[data-language]')?.dataset.language),
    )
    return
  }
  const anchor = target.closest<HTMLAnchorElement>('a[data-language]')
  const code = language(anchor?.dataset.language)
  if (!anchor || !code) return
  if (picker) picker.open = false
  if (anchor.getAttribute('aria-current')) {
    document.querySelector('.language-suggestion')?.remove()
    event.preventDefault()
    remember(code)
    picker?.querySelector('summary')?.focus()
    return
  }
  remember(code)
  track(suggestion ? 'language_accepted' : 'language_changed', 'header', undefined, code)
  anchor.hash = location.hash
  window.dispatchEvent(new Event('stitch-language-change'))
  if (anchor.pathname === location.pathname) {
    event.preventDefault()
    location.reload()
  }
})
