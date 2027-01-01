import { language, type Language } from '../../i18n/languages.ts'
import {
  analyticsOptedOut,
  analyticsPages,
  placement,
  type ClientEvent,
  type PhotoZipFailure,
} from '../../analytics.ts'

// Shared by the small reading-page entry and the interactive components.
export function page() {
  const context = document.querySelector<HTMLMetaElement>('meta[name="stitch-analytics"]')
  return { context, name: analyticsPages.find((name) => name === context?.content) }
}
export function trackedPage() {
  if (typeof document === 'undefined') return
  try {
    const { name } = page()
    if (
      !name ||
      analyticsOptedOut(document.cookie) ||
      navigator.doNotTrack === '1' ||
      ('globalPrivacyControl' in navigator && navigator.globalPrivacyControl === true)
    )
      return
    return name
  } catch {
    /* Cookie access can be disabled. */
  }
}
export function track(
  event: ClientEvent,
  source: unknown = 'unknown',
  reason?: PhotoZipFailure,
  displayLanguage?: Language,
) {
  const name = trackedPage()
  if (!name) return
  try {
    // No URL, referrer, cookies, persistent identifiers, or form values accompany the event.
    void fetch('/analytics', {
      method: 'POST',
      credentials: 'omit',
      keepalive: true,
      referrerPolicy: 'no-referrer',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event,
        page: name,
        placement: placement(source),
        reason,
        language: displayLanguage ?? language(document.documentElement?.lang?.split('-')[0]),
      }),
    }).catch(() => {})
  } catch {
    /* Never interrupt an interaction. */
  }
}
