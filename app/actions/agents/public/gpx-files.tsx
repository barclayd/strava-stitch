import { translatedError } from '../../../i18n/errors.ts'
import { t, localeTag } from '../../../i18n/translate.ts'
import { clientEntry, on, type Handle } from 'remix/component'
import { combineFiles, activityTypes, type ActivityType } from '../gpx.ts'
import { sportLabel } from '../../../data/sports.ts'
import { watchUnits, distanceValue, distanceUnit } from '../../public/format.ts'

export const FileMerger = clientEntry(
  '/client/gpx-files.js#FileMerger',
  function FileMerger(handle: Handle) {
    watchUnits(handle)
    let files: File[] = [],
      sport: ActivityType = 'Ride',
      error = '',
      pending = false,
      url = '',
      result: Awaited<ReturnType<typeof combineFiles>> | undefined
    function reset() {
      if (url) URL.revokeObjectURL(url)
      url = ''
      result = undefined
      error = ''
    }
    handle.signal.addEventListener('abort', reset, { once: true })
    async function preview() {
      reset()
      pending = true
      handle.update()
      try {
        const merged = await combineFiles(files, sport)
        if (handle.signal.aborted) return
        result = merged
        url = URL.createObjectURL(result.data)
      } catch (e) {
        error = e instanceof Error ? e.message : t('Could not read the files.')
      } finally {
        pending = false
        if (!handle.signal.aborted) handle.update()
      }
    }
    return () => (
      <section class="file-picker" aria-labelledby="file-heading">
        <h2 id="file-heading">{t('Choose your recordings')}</h2>
        <label
          mix={on('change', (event) => {
            if (event.target instanceof HTMLSelectElement) {
              reset()
              sport = event.target.value as ActivityType
              handle.update()
            }
          })}
        >
          {t('Sport')}
          <select disabled={pending}>
            {activityTypes.map((item) => (
              <option key={item} value={item}>
                {t(sportLabel(item))}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('GPX files')}
          <input
            type="file"
            accept=".gpx,application/gpx+xml"
            multiple
            disabled={pending}
            mix={on('change', (event) => {
              reset()
              files = Array.from((event.currentTarget as HTMLInputElement).files ?? [])
              handle.update()
            })}
          />
        </label>
        <p>{t('Select all the parts together. Stitch puts them in time order.')}</p>
        <div aria-live="polite">
          {error && <p class="alert">{translatedError(error)}</p>}
          {result && (
            <div class="file-result">
              <h3>
                {distanceValue(result.distanceMetres)} {distanceUnit() + ' ·'} {result.segments}{' '}
                {t('segments')}
              </h3>
              <p>
                {result.points.toLocaleString(localeTag())}{' '}
                {t('points in time order. Check the gaps before saving.')}
              </p>
              {result.gaps.map(({ seconds, metres }, i) => (
                <p key={i}>
                  {t('Parts')} {i + 1} {t('and')} {i + 2} · {seconds} {t('s apart ·')} {metres}{' '}
                  {t('m unrecorded')}
                </p>
              ))}
            </div>
          )}
        </div>
        {result ? (
          <a data-rmx-document class="button button-dark" href={url} download="stitch-merged.gpx">
            {t('Download merged GPX ↓')}
          </a>
        ) : (
          <button
            type="button"
            class="button button-dark"
            disabled={pending || !files.length}
            mix={on('click', preview)}
          >
            {pending ? t('Checking files…') : t('Preview merge →')}
          </button>
        )}
        <noscript>{t('Turn on JavaScript to process GPX files locally.')}</noscript>
      </section>
    )
  },
)
