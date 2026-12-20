import { clientEvents } from '../../analytics.ts'
import { page, track } from './interactions.ts'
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
