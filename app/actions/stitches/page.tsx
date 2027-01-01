import { t, link, localeTag } from '../../i18n/translate.ts'
import type { BikePicker } from './bikes.ts'
import { routeCoordinates } from './summary.ts'
import type { Handle } from 'remix/component'
import { Shell } from '../../ui/shell.tsx'
import { RouteMap } from '../../ui/public/route-map.tsx'
import {
  labelColours,
  duration,
  distanceValue,
  distanceUnit,
  height,
  heightUnit,
  day,
  time,
} from '../public/format.ts'
import { routes } from '../../routes.ts'
import type { Job } from '../../data/store.ts'
import { ExampleDetails, ReviewHeading, UploadPanel } from './public/upload-form.tsx'
import { StravaConnect } from '../../ui/strava.tsx'
import { fileFormat, mergedDescription } from './merge.ts'
import { isCyclingSport, sportLabel } from '../../data/sports.ts'
import { PhotoBackup, BackupChecklist } from './public/photo-backup.tsx'
import { photoCount } from '../../data/photos.ts'

// These numbers are server-rendered. Switch only the measurements in place.
function units(value: (miles: boolean) => string) {
  return (
    <>
      <span class="metric-value">{value(false)}</span>
      <span class="imperial-value">{value(true)}</span>
    </>
  )
}
function joinLocation(metres: number | null, miles: boolean) {
  if (metres === null)
    return t('No GPS at this join, so the distance between endpoints is unavailable.')
  return t(
    'Endpoints are {0} apart.',
    metres >= 1000
      ? `${distanceValue(metres, miles)} ${distanceUnit(miles)}`
      : `${height(metres, miles)} ${heightUnit(miles)}`,
  )
}

export function StitchPage(
  handle: Handle<{
    job: Job
    bikes?: BikePicker
    csrf: string
    firstname?: string
    canUpload: boolean
    error?: string
    demo?: boolean
    uploadPreparation?: 'present' | 'removed' | 'unverified'
  }>,
) {
  return () => {
    const { job: j, csrf, firstname, canUpload, error, demo } = handle.props,
      m = j.merge,
      format = fileFormat(m.records).toUpperCase(),
      sport = t(sportLabel(m.records[0].activity.sport_type))
    const download = demo ? routes.demoDownload.href() : routes.stitches.download.href({ id: j.id })
    const complete = !demo && j.state === 'complete'
    const downloadLink = (
      <a class="download-link" href={download} download>
        {t('Download')} {format} <span aria-hidden="true">↓</span>
      </a>
    )
    const tracks = m.records.map((r) => ({
      id: r.activity.id,
      name: r.activity.name,
      coordinates: routeCoordinates(r),
    }))
    return (
      <Shell
        firstname={firstname}
        csrf={csrf}
        title={j.title + ' — Stitch'}
        clientFeatures="preview"
        analyticsPage={demo ? 'example' : 'preview'}
      >
        <main id="main" class="main-content review-main">
          <a data-rmx-document class="back-link" href={link(routes.home.href())}>
            {t('← Choose activities')}
          </a>
          <ReviewHeading
            key={j.id}
            id={j.id}
            title={j.title}
            activityId={complete ? j.activityId : undefined}
            demo={demo}
            summary={t('{0} · {1} activities · {2}', sport, m.records.length, day(m.start))}
          />
          {m.joins.some((g) => (g.metres ?? 0) > 1000) && (
            <div class="alert">
              {t('The activities end and restart')}{' '}
              {units((mi) => distanceValue(Math.max(...m.joins.map((g) => g.metres ?? 0)), mi))}{' '}
              {units((mi) =>
                t(
                  '{0} apart at one join. Stitch leaves this gap unconnected. Check that these activities belong together.',
                  distanceUnit(mi),
                ),
              )}
            </div>
          )}
          <div class="review-grid">
            <div class="review-visual">
              <RouteMap tracks={tracks} />
              <div class="review-stats">
                <div>
                  <strong>
                    {units((mi) => distanceValue(m.distance, mi))}
                    <small> {units(distanceUnit)}</small>
                  </strong>
                  <span>{t('Combined distance')}</span>
                </div>
                <div>
                  <strong>{duration(m.moving)}</strong>
                  <span>{t('Moving time')}</span>
                </div>
                <div>
                  <strong>{duration(m.elapsed)}</strong>
                  <span>{t('Elapsed time')}</span>
                </div>
                <div>
                  <strong>
                    {units((mi) => String(height(m.elevation, mi)))}
                    <small> {units(heightUnit)}</small>
                  </strong>
                  <span>{t('Climbing')}</span>
                </div>
              </div>
              <div class="stats-footer">
                <p class="fine-print">{t('Strava may recalculate totals after import.')}</p>
                {!complete && downloadLink}
              </div>
              {demo && (
                <ExampleDetails
                  title={j.title}
                  description={j.description ?? mergedDescription(m)}
                />
              )}
              {!demo && (
                <PhotoBackup
                  id={j.id}
                  expires={j.created + 86400000}
                  noPhotos={m.records.every((r) => photoCount(r.activity) === 0)}
                />
              )}
              <section class="timeline-section">
                <h2>{t('Every part, in its place.')}</h2>
                <div class="timeline">
                  {m.records.map((r, i) => (
                    <div class="timeline-part" key={r.activity.id}>
                      <div class="timeline-record">
                        <span class="part-number" style={{ background: labelColours[i] }}>
                          {i + 1}
                        </span>
                        <div>
                          <h3>{r.activity.name}</h3>
                          <p>
                            {time(r.activity.start_date_local ?? r.activity.start_date)} ·{' '}
                            {units(
                              (mi) =>
                                distanceValue(r.activity.distance, mi) + ' ' + distanceUnit(mi),
                            )}{' '}
                            · {duration(r.activity.moving_time)} {t('moving')}
                          </p>
                          {demo && r.activity.description && (
                            <p class="source-description">{r.activity.description}</p>
                          )}
                        </div>
                        {!demo && (
                          <a
                            class="strava-data-link"
                            href={'https://www.strava.com/activities/' + r.activity.id}
                            target="_blank"
                            rel="noreferrer"
                            aria-label={t('View {0} on Strava', r.activity.name)}
                          >
                            {t('View on Strava ↗')}
                          </a>
                        )}
                      </div>
                      {m.joins[i] && (
                        <div class="join-note">
                          <span aria-hidden="true">Ⅱ</span>
                          <div>
                            <strong>
                              {duration(m.joins[i].seconds)} {t('between activities')}
                            </strong>
                            <p>
                              {units((mi) => joinLocation(m.joins[i].metres, mi))}{' '}
                              {t('The gap stays in elapsed time; no connecting points are added.')}
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>
              <details class="preservation">
                <summary>{t('What comes along?')}</summary>
                <p>
                  {m.records.some((r) => r.combinedSamples)
                    ? t(
                        'Stitch combined matching readings at identical times within a recording. The file contains {0} distinct samples with their original timestamps.',
                        m.pointCount.toLocaleString(localeTag()),
                      )
                    : t(
                        'All {0} recorded samples and their original timestamps.',
                        m.pointCount.toLocaleString(localeTag()),
                      )}{' '}
                  {t(
                    'Available GPS, elevation, temperature, heart rate, and cadence are included in',
                  )}{' '}
                  {format}
                  {t(
                    ', at the precision it supports. Recorded distance is included when complete across all selected activities.',
                  )}
                </p>
                <p>
                  {t(
                    'This is reconstructed from Strava data. Photos, kudos, comments, original laps, pool lengths, workout sets, measured power, and device metadata are not transferred.',
                  )}
                </p>
                {format === 'FIT' && (
                  <p>
                    {t(
                      'FIT preserves recordings without adding GPS. Its laps mark the source activities and its timer pauses mark the gaps between them. Original pause events within each activity are unavailable.',
                    )}
                  </p>
                )}
                <p>
                  {t('Direct uploads keep the')} {sport}{' '}
                  {t('sport type. Check the sport when importing a downloaded file yourself.')}
                </p>
              </details>
            </div>
            <aside class="finish-panel">
              {demo ||
              (!canUpload &&
                !['processing', 'submitting', 'complete', 'unknown'].includes(j.state)) ? (
                <>
                  <span class="finish-icon" aria-hidden="true">
                    ↗
                  </span>
                  <h2>{t('Ready when you are.')}</h2>
                  <p>
                    {demo
                      ? t('Connect Strava to stitch your own activities.')
                      : t('Allow uploads to send this activity to Strava.')}
                  </p>
                  <form data-rmx-document action={routes.auth.connect.href()} method="post">
                    <input type="hidden" name="_csrf" value={csrf} />
                    <StravaConnect source={demo ? 'example' : 'preview'} />
                  </form>
                </>
              ) : (
                <UploadPanel
                  key={j.id}
                  id={j.id}
                  bikes={handle.props.bikes}
                  csrf={csrf}
                  title={j.title}
                  description={j.description ?? mergedDescription(j.merge)}
                  sport={sport}
                  ride={isCyclingSport(m.records[0].activity.sport_type)}
                  format={format}
                  initial={{
                    state: j.state,
                    removalConfirmed: j.removalConfirmed,
                    activityId: j.activityId,
                    preparation: handle.props.uploadPreparation,
                    error: error ?? j.error,
                  }}
                  expires={j.created + 86400000}
                  noPhotos={m.records.every(({ activity }) => photoCount(activity) === 0)}
                  sources={m.records.map(({ activity }) => ({
                    id: activity.id,
                    name: activity.name,
                  }))}
                />
              )}
              {!demo && (
                <div class="backup-option">
                  <BackupChecklist id={j.id} expires={j.created + 86400000} />
                </div>
              )}
            </aside>
          </div>
        </main>
      </Shell>
    )
  }
}
