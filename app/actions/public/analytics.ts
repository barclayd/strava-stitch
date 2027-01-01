import { onCLS, onINP, onLCP, type Metric } from 'web-vitals'
import { language } from '../../i18n/languages.ts'
import { clientEvents } from '../../analytics.ts'
import { page, track, trackedPage } from './interactions.ts'
document.addEventListener(
  'click',
  (event) => {
    if (!event.isTrusted || !(event.target instanceof Element)) return
    const element = event.target.closest<HTMLElement>('a[data-funnel], button[data-funnel]')
    if (
      !element ||
      element.getAttribute('aria-disabled') === 'true' ||
      (element instanceof HTMLButtonElement && element.disabled)
    )
      return
    const name = clientEvents.find((item) => item === element.dataset.funnel)
    if (name && name !== 'page_view') track(name, element.dataset.funnelPlacement)
  },
  { capture: true },
)

// Remix reconciles the document head after successful navigation. The per-render marker
// also distinguishes pagination/back navigation, without ever sending that marker to analytics.
let lastRender = ''
function view() {
  const render = page().context?.dataset.render
  if (!render || render === lastRender) return
  lastRender = render
  track('page_view')
  window.requestAnimationFrame?.(() => {
    if (render !== lastRender) return
    const option = document.querySelector<HTMLElement>('.language-suggestion [data-language]')
    const code = language(option?.dataset.language)
    if (option && code && option.getClientRects().length)
      track('language_shown', 'header', undefined, code)
  })
}
new MutationObserver(view).observe(document.head, {
  subtree: true,
  childList: true,
  attributes: true,
  attributeFilter: ['content', 'data-render'],
})
window.addEventListener('pageshow', (event) => {
  if (event.persisted) {
    lastRender = ''
    view()
  }
})
view()

function report(metric: Metric) {
  const event = clientEvents.find(
    (item) =>
      item === 'vital_' + metric.name.toLowerCase() + '_' + metric.rating.replaceAll('-', '_'),
  )
  if (event) track(event)
}
if (typeof PerformanceObserver !== 'undefined' && trackedPage()) {
  onLCP(report)
  onINP(report)
  onCLS(report)
}
