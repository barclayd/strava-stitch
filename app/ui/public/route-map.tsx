import { t } from '../../i18n/translate.ts'
import { clientEntry, on, ref, unsafeHTML, type Handle } from 'remix/component'
import { colours, type Track } from '../../actions/public/format.ts'
import { mapFullscreen } from './map-fullscreen.ts'
import type { Basemap } from './basemap.ts'

export const RouteMap = clientEntry(
  '/client/route-map.js#RouteMap',
  function RouteMap(handle: Handle<{ tracks: Track[]; compact?: boolean }>) {
    let view = [0, 0, 900, 600],
      drag: { x: number; y: number; v: number[] } | undefined
    let basemap: Basemap | undefined,
      visible = false,
      loading = false,
      ready = false,
      unavailable = false
    let container: HTMLElement | undefined
    let previous: Track[] = []
    let expanded = false
    let toggleFullscreen: () => Promise<void>
    function setExpanded(next: boolean) {
      expanded = next
      basemap?.setFullscreen(next)
      handle.update()
    }
    function sync() {
      if (handle.signal.aborted) return
      const next = handle.props.tracks
      if (
        basemap &&
        (next.length !== previous.length ||
          next.some((track, i) => track.coordinates !== previous[i]?.coordinates))
      ) {
        basemap.update(next)
        previous = [...next]
      }
      if (
        !visible ||
        loading ||
        basemap ||
        unavailable ||
        !container ||
        !next.some((t) => t.coordinates.length > 1)
      )
        return
      loading = true
      import('./basemap.ts')
        .then(({ createBasemap }) => {
          if (handle.signal.aborted || !container) return
          if (!visible || !handle.props.tracks.some((track) => track.coordinates.length > 1)) {
            loading = false
            return
          }
          basemap = createBasemap(
            container,
            handle.props.tracks,
            () => {
              ready = true
              handle.update()
            },
            () => {
              ready = false
              unavailable = true
              handle.update()
            },
          )
          if (expanded) basemap.setFullscreen(true)
          previous = [...handle.props.tracks]
        })
        .catch(() => {
          if (handle.signal.aborted) return
          unavailable = true
          handle.update()
        })
    }
    function zoom(k: number) {
      if (ready) {
        basemap?.zoom(k < 1 ? 1 : -1)
        return
      }
      const w = view[2] * k,
        h = view[3] * k
      if (w < 80 || w > 3600) return
      view = [view[0] + (view[2] - w) / 2, view[1] + (view[3] - h) / 2, w, h]
      handle.update()
    }
    return () => {
      handle.queueTask(sync)
      const tracks = handle.props.tracks
        .map((t, i) => ({ ...t, colour: colours[i % colours.length] }))
        .filter((t) => t.coordinates.length > 1)
      const points = tracks.flatMap((t) => t.coordinates)
      const mercator = ([lat, lon]: [number, number]) => [
        (lon * Math.PI) / 180,
        Math.log(Math.tan(Math.PI / 4 + (Math.max(-85, Math.min(85, lat)) * Math.PI) / 360)),
      ]
      const coords = points.map(mercator)
      const minX = Math.min(...coords.map((c) => c[0])),
        maxX = Math.max(...coords.map((c) => c[0])),
        minY = Math.min(...coords.map((c) => c[1])),
        maxY = Math.max(...coords.map((c) => c[1]))
      const scale = Math.min(650 / Math.max(maxX - minX, 1e-9), 430 / Math.max(maxY - minY, 1e-9))
      const xy = (p: [number, number]) => {
        const [x, y] = mercator(p)
        return [
          (900 - (maxX - minX) * scale) / 2 + (x - minX) * scale,
          (600 - (maxY - minY) * scale) / 2 + (maxY - y) * scale,
        ]
      }
      const fullscreenLabel = expanded ? t('Exit fullscreen') : t('View map fullscreen')
      const viewport = (
        <div class={'map-viewport' + (ready && points.length > 1 ? ' has-basemap' : '')}>
          <div
            class="map-canvas"
            aria-hidden={!ready || points.length < 2}
            inert={!ready || points.length < 2}
            mix={ref((node, signal) => {
              container = node.querySelector<HTMLElement>('.map-surface') ?? undefined
              const observer = new IntersectionObserver((entries) => {
                visible = entries.some((entry) => entry.isIntersecting)
                if (visible) {
                  basemap?.resize()
                  sync()
                }
              })
              observer.observe(node)
              const resize = new ResizeObserver(() => {
                if (node.clientWidth && node.clientHeight) basemap?.resize()
              })
              resize.observe(node)
              signal.addEventListener(
                'abort',
                () => {
                  observer.disconnect()
                  resize.disconnect()
                  basemap?.destroy()
                  container = undefined
                },
                { once: true },
              )
            })}
          >
            {/* A fixed empty innerHTML gives the map library ownership of these children. */}
            <div class="map-surface" data-rmx-preserve-dom innerHTML={unsafeHTML('')} />
          </div>
          <div class="map-label">
            <span class="live-dot"></span> {t('Route preview')}
          </div>
          <div class="north" aria-hidden="true">
            N<span>↑</span>
          </div>
          {points.length > 1 ? (
            <svg
              viewBox={view.join(' ')}
              role="img"
              aria-label={t(
                'Selected route activities; each colour is a separate activity. Gaps are not connected.',
              )}
              mix={[
                on('pointerdown', (e) => {
                  if (drag || !e.isPrimary) return
                  drag = { x: e.clientX, y: e.clientY, v: [...view] }
                  e.currentTarget.setPointerCapture(e.pointerId)
                }),
                on('pointermove', (e) => {
                  if (!drag) return
                  const r = e.currentTarget.getBoundingClientRect(),
                    s = Math.max(drag.v[2] / r.width, drag.v[3] / r.height)
                  view = [
                    drag.v[0] - (e.clientX - drag.x) * s,
                    drag.v[1] - (e.clientY - drag.y) * s,
                    drag.v[2],
                    drag.v[3],
                  ]
                  handle.update()
                }),
                on('pointerup', () => {
                  drag = undefined
                }),
                on('pointercancel', () => {
                  drag = undefined
                }),
              ]}
            >
              {tracks.map((t) => (
                <g key={t.id}>
                  <polyline
                    points={t.coordinates.map((p) => xy(p).join(',')).join(' ')}
                    fill="none"
                    stroke="white"
                    stroke-width="9"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    vector-effect="non-scaling-stroke"
                  />
                  <polyline
                    points={t.coordinates.map((p) => xy(p).join(',')).join(' ')}
                    fill="none"
                    stroke={t.colour}
                    stroke-width="4"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    vector-effect="non-scaling-stroke"
                  />
                  <circle
                    cx={xy(t.coordinates[0])[0]}
                    cy={xy(t.coordinates[0])[1]}
                    r="8"
                    fill={t.colour}
                    stroke="white"
                    stroke-width="3"
                  />
                  <circle
                    cx={xy(t.coordinates.at(-1)!)[0]}
                    cy={xy(t.coordinates.at(-1)!)[1]}
                    r="6"
                    fill="white"
                    stroke={t.colour}
                    stroke-width="3"
                  />
                </g>
              ))}
            </svg>
          ) : (
            <div class="map-empty">
              <span class="empty-mark">↗</span>
              <h3>
                {handle.props.tracks.length
                  ? t('No GPS route to preview.')
                  : t('Every part takes shape here.')}
              </h3>
              <p>
                {handle.props.tracks.length
                  ? t(
                      'Indoor activities can still be stitched when Strava has recorded timestamps.',
                    )
                  : t('Select activities to see their routes together.')}
              </p>
            </div>
          )}
          {points.length > 1 && (unavailable || tracks.length < handle.props.tracks.length) && (
            <span class="map-caption">
              {unavailable
                ? t('Street map unavailable. Your routes are still shown.')
                : t('Some selected activities have no route to preview.')}
            </span>
          )}
          {points.length > 1 && (
            <div class="map-tools" role="group" aria-label={t('Map controls')}>
              <button type="button" aria-label={t('Zoom in')} mix={on('click', () => zoom(0.75))}>
                <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
                  <path d="M4 10h12M10 4v12" />
                </svg>
              </button>
              <button
                type="button"
                aria-label={t('Zoom out')}
                mix={on('click', () => zoom(1 / 0.75))}
              >
                <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
                  <path d="M4 10h12" />
                </svg>
              </button>
              <button
                type="button"
                aria-label={t('Reset map')}
                mix={on('click', () => {
                  if (ready) {
                    basemap?.reset()
                    return
                  }
                  view = [0, 0, 900, 600]
                  handle.update()
                })}
              >
                <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
                  <path d="M6.5 4H11a6.5 6.5 0 1 1-6.5 6.5M9 1.5 6 4l3 3" />
                </svg>
              </button>
              <button
                class="map-fullscreen"
                type="button"
                aria-label={fullscreenLabel}
                title={fullscreenLabel}
                mix={on('click', () => toggleFullscreen())}
              >
                <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
                  <path
                    d={
                      expanded
                        ? 'M7 2v5H2m11-5v5h5M2 13h5v5m6 0v-5h5'
                        : 'M3 8V4a1 1 0 0 1 1-1h4m4 0h4a1 1 0 0 1 1 1v4m0 4v4a1 1 0 0 1-1 1h-4m-4 0H4a1 1 0 0 1-1-1v-4'
                    }
                  />
                </svg>
              </button>
            </div>
          )}
          {ready && points.length > 1 && (
            <div class="map-attribution">
              ©{' '}
              <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
                {t('OpenStreetMap contributors')}
              </a>{' '}
              ·{' '}
              <a href="https://protomaps.com" target="_blank" rel="noreferrer">
                {t('Protomaps')}
              </a>
            </div>
          )}
        </div>
      )
      return (
        <div
          class={'route-map' + (handle.props.compact ? ' compact' : '')}
          mix={ref((node, signal) => {
            toggleFullscreen = mapFullscreen(
              node.querySelector<HTMLElement>('.map-viewport')!,
              node.querySelector<HTMLDialogElement>('.map-dialog')!,
              signal,
              setExpanded,
            )
          })}
        >
          {viewport}
          <dialog class="map-dialog" aria-label={t('Route preview')} />
        </div>
      )
    }
  },
)
