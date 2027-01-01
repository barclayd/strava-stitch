import { t, link } from '../../i18n/translate.ts'
import { clientEntry, on, ref, type Handle } from 'remix/component'
import { mergeVideo, videoHost } from '../../merge-video.ts'
import { routes } from '../../routes.ts'
import { track, trackedPage } from './interactions.ts'

export const InlineVideo = clientEntry(
  '/client/inline-video.js#InlineVideo',
  function InlineVideo(handle: Handle) {
    let src = ''
    function play(event: MouseEvent) {
      if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
      event.preventDefault()
      const url = new URL(mergeVideo.embed)
      // Only create the player in response to an explicit play request.
      url.searchParams.set('autoplay', '1')
      url.searchParams.set('playsinline', '1')
      if (trackedPage()) {
        url.searchParams.set('enablejsapi', '1')
        url.searchParams.set('origin', location.origin)
      }
      src = url.href
      handle.update()
    }

    return () => (
      <div class="inline-video">
        <div class="video-stage">
          {src ? (
            <iframe
              title={t(mergeVideo.title)}
              src={src}
              allow="autoplay; encrypted-media; picture-in-picture"
              allowFullScreen
              referrerpolicy="strict-origin-when-cross-origin"
              mix={ref((frame, signal) => {
                frame.focus({ preventScroll: true })
                if (trackedPage()) observePlayback(frame, signal)
              })}
            />
          ) : (
            <a
              data-rmx-document
              class="video-poster"
              href={link(routes.video.href())}
              aria-label={t('Play video about merging two Strava rides, 1 minute 2 seconds')}
              data-funnel="video_click"
              data-funnel-placement="inline_video"
              mix={on('click', (event) => play(event))}
            >
              <img src="/images/merge-video.webp" width="1280" height="720" alt="" loading="lazy" />
              <span>
                <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                  <path d="M3 2.7a1 1 0 0 1 1.5-.87l9.2 5.3a1 1 0 0 1 0 1.74l-9.2 5.3A1 1 0 0 1 3 13.3Z" />
                </svg>
                {t('Play video')}
                <time dateTime={mergeVideo.duration}>1:02</time>
              </span>
            </a>
          )}
        </div>
        <div class="video-links">
          <a data-rmx-document class="inline-link" href={link(routes.video.href())}>
            {t('Video and transcript')}
          </a>
          {src && (
            <a class="inline-link" href={mergeVideo.url} aria-label={t('Watch on YouTube')}>
              YouTube <span aria-hidden="true">↗</span>
            </a>
          )}
        </div>
      </div>
    )
  },
)

// Listen to the embedded player without running third-party scripts in the Stitch document.
function observePlayback(frame: HTMLIFrameElement, signal: AbortSignal) {
  let started = false
  let completed = false
  frame.addEventListener(
    'load',
    () => {
      const send = (message: object) =>
        frame.contentWindow?.postMessage(JSON.stringify(message), videoHost)
      send({ event: 'listening', id: 1, channel: 'widget' })
      send({ event: 'command', func: 'addEventListener', args: ['onStateChange'] })
    },
    { signal },
  )

  window.addEventListener(
    'message',
    (message) => {
      if (
        message.origin !== videoHost ||
        message.source !== frame.contentWindow ||
        typeof message.data !== 'string' ||
        completed ||
        !message.data.includes('onStateChange')
      )
        return
      let payload
      try {
        payload = JSON.parse(message.data)
      } catch {
        return
      }
      if (payload?.event !== 'onStateChange') return
      if (payload.info === 1 && !started) {
        started = true
        track('video_play', 'inline_video')
        if (trackedPage() === 'home') flagConnections(signal)
      } else if (payload.info === 0 && started) {
        completed = true
        track('video_complete', 'inline_video')
      }
    },
    { signal },
  )
}

// Only accompany a native Strava connection while this player is still on the homepage.
function flagConnections(signal: AbortSignal) {
  const connect = new URL(routes.auth.connect.href(), location.origin).href
  document.addEventListener(
    'formdata',
    (event) => {
      if (
        event.target instanceof HTMLFormElement &&
        event.target.action === connect &&
        event.target.method === 'post' &&
        trackedPage() === 'home'
      ) {
        event.formData.set('videoPlayed', '1')
      }
    },
    { signal, capture: true },
  )
}
