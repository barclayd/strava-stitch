import { t, localeTag } from '../../i18n/translate.ts'
import { clientEntry, on, ref, type Handle } from 'remix/component'

const seenKey = 'stitch-recent-shown'

function elapsed(minutes: number) {
  if (minutes === 0) return t('Just now')
  const rtf = new Intl.RelativeTimeFormat(localeTag())
  return minutes < 60
    ? rtf.format(-minutes, 'minute')
    : rtf.format(-Math.floor(minutes / 60), 'hour')
}

export const RecentStitch = clientEntry(
  '/client/recent-stitch.js#RecentStitch',
  function RecentStitch(handle: Handle<{ source: string }>) {
    let phase: 'waiting' | 'open' | 'leaving' | 'done' = 'waiting'
    let age = '',
      prior: HTMLElement | null = null,
      card: HTMLElement,
      timer = 0
    function arm() {
      window.clearTimeout(timer)
      if (phase === 'open' && !document.hidden && !card.matches(':hover, :focus-within'))
        timer = window.setTimeout(dismiss, 6500)
    }
    async function dismiss() {
      if (phase !== 'open') return
      if (card.contains(document.activeElement) && prior?.isConnected)
        prior.focus({ preventScroll: true })
      window.clearTimeout(timer)
      phase = 'leaving'
      await handle.update()
      await Promise.allSettled(card.getAnimations().map((animation) => animation.finished))
      if (handle.signal.aborted) return
      card.hidePopover?.()
      phase = 'done'
      handle.update()
    }
    async function show(signal: AbortSignal) {
      if (document.hidden || phase !== 'waiting') return
      try {
        const response = await fetch(handle.props.source, {
          signal,
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
        })
        if (!response.ok) return
        const minutes = (await response.json<{ minutesAgo?: number } | null>())?.minutesAgo
        if (
          typeof minutes !== 'number' ||
          !Number.isInteger(minutes) ||
          minutes < 0 ||
          minutes >= 1440 ||
          signal.aborted ||
          phase !== 'waiting' ||
          document.hidden ||
          document.fullscreenElement ||
          document.querySelector('dialog[open]')
        )
          return
        const minute = unseenCompletionMinute(response.headers.get('Date'), minutes, lastSeen())
        if (minute === null) return
        age = elapsed(minutes)
        phase = 'open'
        await handle.update()
        if (signal.aborted) return
        card.showPopover?.()
        try {
          sessionStorage.setItem(seenKey, String(minute))
        } catch {
          /* Storage is optional. */
        }
        arm()
      } catch {
        /* A missing notice never interrupts the homepage. */
      }
    }
    function mount(_node: Element, signal: AbortSignal) {
      const schedule = () => {
        if (phase !== 'waiting') return arm()
        window.clearTimeout(timer)
        if (!document.hidden) timer = window.setTimeout(() => void show(signal), 5000)
      }
      const start = () => {
        document.addEventListener('visibilitychange', schedule, { signal })
        schedule()
      }
      if (document.readyState === 'complete') start()
      else window.addEventListener('load', start, { once: true, signal })
      signal.addEventListener('abort', () => window.clearTimeout(timer), { once: true })
    }
    return () => (
      <div mix={ref(mount)} data-nosnippet>
        <span class="toast-announcement" role="status" aria-atomic="true">
          {phase === 'open' ? t('Someone stitched a route. {0}.', age) : ''}
        </span>
        <aside
          id="stitch-toast"
          popover="manual"
          aria-label={t('Recent stitch')}
          hidden={phase === 'waiting' || phase === 'done'}
          data-phase={phase}
          mix={[
            ref((node) => {
              card = node
            }),
            on('pointerenter', () => window.clearTimeout(timer)),
            on('pointerleave', arm),
            on('focusin', (e) => {
              if (e.relatedTarget instanceof HTMLElement && !card.contains(e.relatedTarget))
                prior = e.relatedTarget
              window.clearTimeout(timer)
            }),
            on('focusout', () => queueMicrotask(arm)),
          ]}
        >
          <span class="toast-patch" aria-hidden="true">
            <svg width="30" height="30" viewBox="0 0 36 36" fill="none">
              <path
                d="M7 24c7 0 4-13 11-13s2 12 10 6"
                stroke="#faf9e8"
                stroke-width="2.4"
                stroke-linecap="round"
                stroke-dasharray="2 4"
              />
              <circle cx="7" cy="24" r="3" fill="#d3e8ac" />
              <circle cx="28" cy="17" r="3" fill="#f9c38e" />
            </svg>
          </span>
          <div class="toast-copy">
            <strong>{t('Someone stitched a route')}</strong>
            <span class="toast-time">{age}</span>
          </div>
          <button
            id="toast-dismiss"
            type="button"
            aria-label={t('Dismiss notification')}
            mix={on('click', dismiss)}
          >
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
              <path
                d="m4 4 6 6m0-6-6 6"
                stroke="currentColor"
                stroke-width="1.5"
                stroke-linecap="round"
              />
            </svg>
          </button>
        </aside>
      </div>
    )
  },
)

// Use the response time so a cached age still identifies the same completion minute.
export function unseenCompletionMinute(
  date: string | null,
  minutesAgo: number,
  seen: string | null,
) {
  const time = Date.parse(date ?? '')
  const minute = Math.floor((Number.isFinite(time) ? time : Date.now()) / 60000) - minutesAgo
  return Number(seen) >= minute ? null : minute
}

function lastSeen() {
  try {
    return sessionStorage.getItem(seenKey)
  } catch {
    return null
  }
}
