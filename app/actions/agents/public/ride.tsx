import { watchUnits, distanceUnit, heightUnit, height, distanceValue } from '../../public/format.ts'
import { t, link, localeTag } from '../../../i18n/translate.ts'
import { on, type Handle } from 'remix/component'
import { exampleMerge } from '../../example.ts'

const choices = [
  { seconds: exampleMerge.joins[0].seconds, label: '3m 08s' },
  { seconds: 600, label: '10 min' },
  { seconds: -60, label: 'Overlap' },
]
const duration = (seconds: number) =>
  [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((v, i) => (i === 0 ? v : String(v).padStart(2, '0')))
    .join(':')
const parts = exampleMerge.records
const heights = parts.flatMap((r) => r.points.map((p) => p.altitude!))
const low = Math.min(...heights),
  span = Math.max(...heights) - low
const seconds = parts.map((r) => r.points.at(-1)!.time - r.points[0].time)
const recorded = seconds[0] + seconds[1]

// Two independent elevation profiles. Only the space between them changes in a simulation.
function profile(part: number, x: number, width: number) {
  const points = parts[part].points
  return points
    .map(
      (point, i) =>
        (i ? 'L' : 'M') +
        (x + (width * i) / (points.length - 1)).toFixed(2) +
        ' ' +
        (75 - (60 * (point.altitude! - low)) / span).toFixed(2),
    )
    .join('')
}
export function Ride(handle: Handle<{ openExample?: () => Promise<boolean> }>) {
  watchUnits(handle)
  let selected = 0,
    linkError = false
  return () => {
    const gap = choices[selected].seconds
    const elapsed = recorded + gap
    const start = (360 * (seconds[0] + gap)) / elapsed
    const end = (360 * seconds[0]) / elapsed
    const overlap = gap <= 0
    return (
      <section class="ride-sample" id="sample-ride" aria-labelledby="ride-title">
        <div class="ride-top">
          <span class="ride-mark">{t('Sample ride')}</span>
          <span>{t('Synthetic data')}</span>
        </div>
        <h2 id="ride-title">
          {overlap
            ? t('These rides overlap')
            : distanceValue(exampleMerge.distance) + ' ' + distanceUnit()}
        </h2>
        <div class="ride-label">
          <span>
            {t('Out ·')} {distanceValue(parts[0].activity.distance)} {distanceUnit()}
          </span>
          <span>
            {t('Home ·')} {distanceValue(parts[1].activity.distance)} {distanceUnit()}
          </span>
        </div>
        <svg
          role="img"
          aria-label={
            overlap
              ? t('Elevation traces overlap by a minute')
              : t('Two elevation traces separated by {0} seconds', gap)
          }
          viewBox="0 0 360 90"
          width="360"
          height="90"
        >
          {[18, 46, 74].map((y) => (
            <path key={y} d={'M0 ' + y + 'H360'} stroke="#cddacb" stroke-dasharray="3 4" />
          ))}
          {[0, 1].map((i) => {
            const x = i === 0 ? 0 : start,
              right = i === 0 ? end : 360
            const line = profile(i, x, right - x)
            return (
              <g key={i}>
                <path
                  d={line + ' L' + right + ' 88 H' + x + ' Z'}
                  fill={i ? '#faab77' : '#71a38d'}
                  opacity=".48"
                />
                <path d={line} fill="none" stroke={i ? '#c24c17' : '#245e4d'} stroke-width="2.5" />
              </g>
            )
          })}
          <rect
            x={Math.min(start, end)}
            y="6"
            width={Math.abs(end - start)}
            height="82"
            fill={overlap ? '#b72c22' : '#687764'}
            opacity=".14"
          />
          {[start, end].map((x, i) => (
            <path
              key={i}
              d={'M' + x + ' 6V88'}
              stroke={overlap ? '#9c2a22' : '#61705a'}
              stroke-dasharray="4 3"
            />
          ))}
        </svg>
        <fieldset>
          <legend>{t('Try a different break')}</legend>
          <div class="ride-options">
            {choices.map((item, i) => (
              <button
                key={item.label}
                type="button"
                aria-pressed={selected === i}
                mix={on('click', () => {
                  selected = i
                  handle.update()
                })}
              >
                {t(item.label)}
              </button>
            ))}
          </div>
        </fieldset>
        <div role="status" aria-live="polite" class="ride-feedback">
          <strong>
            {overlap ? t('One minute recorded twice') : duration(elapsed) + ' ' + t('elapsed')}
          </strong>
          <p>
            {overlap
              ? t('Keep both originals. Stitch needs consecutive recordings.')
              : selected === 0
                ? t(
                    '{0} between points. The missing stretch stays unrecorded.',
                    height(123) + ' ' + heightUnit(),
                  )
                : t('The extra pause changes elapsed time. Distance stays the same.')}
          </p>
        </div>
        {handle.props.openExample ? (
          <button
            type="button"
            class="ride-link"
            mix={on('click', async () => {
              linkError = !(await handle.props.openExample!())
              handle.update()
            })}
          >
            {t('Open original sample ↗')}
          </button>
        ) : (
          <a
            class="ride-link"
            href={link('/example')}
            data-rmx-document
            data-funnel="example_click"
            data-funnel-placement="agents"
          >
            {t('Open original sample →')}
          </a>
        )}
        {linkError && <p role="status">{t('Open stravastitch.com/example in your browser.')}</p>}
      </section>
    )
  }
}
