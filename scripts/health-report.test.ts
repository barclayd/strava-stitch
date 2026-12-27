import { test } from 'node:test'
import assert from 'node:assert/strict'
import { completedWeeks, healthReport } from './health-report.ts'
import type { AnalyticsRow } from './analytics-summary.ts'

test('weeks end on Monday at midnight in London, including both clock changes', () => {
  const spring = completedWeeks(new Date('2026-03-29T23:30:00Z'))
  assert.equal(spring.start.toISOString(), '2026-03-23T00:00:00.000Z')
  assert.equal(spring.end.toISOString(), '2026-03-29T23:00:00.000Z')
  assert.match(spring.label, /2026-03-23 to 2026-03-29/)
  const autumn = completedWeeks(new Date('2026-10-26T08:30:00Z'))
  assert.equal(autumn.start.toISOString(), '2026-10-18T23:00:00.000Z')
  assert.equal(autumn.end.toISOString(), '2026-10-26T00:00:00.000Z')
  const sunday = completedWeeks(new Date('2026-12-20T23:59:59Z'))
  assert.equal(sunday.end.toISOString(), '2026-12-14T00:00:00.000Z')
  assert.equal(sunday.previous.toISOString(), '2026-11-30T00:00:00.000Z')
})

function row(event: string, total: number, values: Partial<AnalyticsRow> = {}): AnalyticsRow {
  return {
    event,
    total: String(total),
    page: 'preview',
    placement: 'unknown',
    device: 'mobile',
    ...values,
  }
}

test('health compares rates, slow results and failure counts without mixing client clicks and server events', () => {
  const report = healthReport(
    [
      row('preview_created', 3, { encoding: 'fit', timing: '2_5s' }),
      row('preview_failed', 1, { encoding: 'fit', timing: '10_30s', reason: 'fit_encoding' }),
      row('preview_created', 1, { device: 'desktop' }),
      row('upload_click', 77),
      row('upload_dialog_open', 50),
      row('upload_started', 2),
      row('upload_accepted', 1, { timing: '60s_plus' }),
      row('upload_completed', 1, { timing: '30_60s', guide: 'rideGuide', channel: 'google' }),
      row('outcome_uploaded', 12),
      row('arrival', 4, { channel: 'google' }),
      row('bike_failed', 2),
      row('bike_assigned', 4),
      row('bike_skipped', 1),
    ],
    [
      row('preview_created', 5),
      row('preview_failed', 5),
      row('upload_started', 1),
      row('upload_completed', 1),
    ],
    'weekly',
  )
  assert.match(report, /Preview success \| 4\/5 \(80.0%\) \| 5\/10 \(50.0%\) \| \+30.0 pp/)
  assert.match(report, /mobile · Preview success \| 3\/4/)
  assert.match(report, /desktop · Preview success \| 1\/1/)
  assert.match(report, /FIT export check and save \| 3\/4/)
  assert.match(report, /Preview ≥10s \| 1\/4/)
  assert.match(report, /Upload outcome ≥30s \| 1\/1/)
  assert.match(report, /Uploads completed \/ started \| 1\/2/)
  assert.match(report, /fit_encoding · 1 vs 0/)
  assert.match(report, /google \| 4 \| 0 \| 0 \| 1/)
  assert.match(report, /rideGuide \| 0 \| 0 \| 0 \| 1/)
  assert.match(report, /Bike assigned \/ attempted \| 4\/6/)
  assert.doesNotMatch(report, /NaN|Infinity/)
})
test('empty periods and pre-instrumentation history are not treated as perfect reliability', () => {
  assert.match(healthReport([], [], 'week'), /No events recorded/)
  const report = healthReport([row('preview_created', 5)], [], 'week')
  assert.match(report, /No prior events/)
  assert.match(report, /lack a comparable baseline/)
  assert.match(report, /Preview ≥10s \| —/)
  assert.doesNotMatch(report, /NaN|Infinity/)
})

test('weekly client comparisons separate apps, mobile web and assistants', () => {
  const report = healthReport(
    [
      row('preview_created', 3, { platform: 'ios' }),
      row('preview_failed', 1, { platform: 'ios' }),
      row('preview_created', 2, { platform: 'android' }),
      row('preview_failed', 1, { platform: 'android', timing: '10_30s' }),
      row('preview_created', 7, { platform: '' }),
      row('preview_failed', 4, { placement: 'assistant' }),
    ],
    [row('preview_created', 5, { platform: 'ios' })],
    'weekly',
  )
  assert.match(report, /iOS · Preview success \| 3\/4 \(75.0%\) \| 5\/5 \(100.0%\) \| -25.0 pp/)
  assert.match(report, /Android · Preview success \| 2\/3/)
  assert.match(report, /Android · preview ≥10s \| 1\/1/)
  assert.ok(report.includes('| Android | 0 | 0 | 2 | 1 | 0 | 0 | 0 | 0 | 0 |'))
  assert.ok(report.includes('Assistant · Preview success | 0/4'))
  assert.match(report, /Web · Preview success \| 7\/7/)
  assert.match(report, /mobile · Preview success \| 12\/18/)
})

test('recovery signals distinguish blocked attempts, return reasons and browser ZIP preparation', () => {
  const report = healthReport(
    [
      row('upload_blocked_originals', 2),
      row('originals_present', 9),
      row('upload_confirmed', 3),
      row('photo_zip_prepared', 5),
      row('photo_zip_failed', 1, { reason: 'archive' }),
      row('oauth_missing_session', 4, { reason: 'no_cookie' }),
      row('oauth_missing_session', 1, { reason: 'already_connected' }),
    ],
    [],
    'weekly',
  )
  assert.match(report, /upload blocked originals 2 vs/)
  assert.match(report, /originals present 9 vs/)
  assert.match(report, /upload confirmed 3 vs/)
  assert.match(report, /photo zip prepared 5 vs/)
  assert.match(report, /photo_zip_failed \/ archive · 1/)
  assert.match(report, /oauth_missing_session \/ no_cookie · 4/)
  assert.match(report, /oauth_missing_session \/ already_connected · 1/)
})
