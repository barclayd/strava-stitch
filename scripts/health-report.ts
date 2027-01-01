import { timings } from '../app/analytics.ts'
import {
  clients,
  clientFor,
  clientCounts,
  languageCounts,
  type AnalyticsRow,
} from './analytics-summary.ts'

const zone = 'Europe/London'
const day = 86400000
const dateInLondon = new Intl.DateTimeFormat('sv-SE', {
  timeZone: zone,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})
const hourInLondon = new Intl.DateTimeFormat('en-GB', {
  timeZone: zone,
  hour: '2-digit',
  hourCycle: 'h23',
})

// Calculate each Monday separately. Clock changes make some weeks 167 or 169 hours long.
export function completedWeeks(now = new Date()) {
  const today = new Date(dateInLondon.format(now) + 'T00:00:00Z')
  const monday = today.getTime() - ((today.getUTCDay() + 6) % 7) * day
  function boundary(weeks: number) {
    const utc = monday - weeks * 7 * day
    return new Date(utc - Number(hourInLondon.format(utc)) * 3600000)
  }
  const previous = boundary(2),
    start = boundary(1),
    end = boundary(0)
  const period = (a: Date, b: Date) =>
    dateInLondon.format(a) + ' to ' + dateInLondon.format(b.getTime() - 1)
  return {
    previous,
    start,
    end,
    label: period(start, end) + ' compared with ' + period(previous, start) + ' (UK time)',
  }
}

type Rows = AnalyticsRow[]
const count = (rows: Rows, ...events: string[]) =>
  rows.reduce((n, r) => n + (!events.length || events.includes(r.event) ? Number(r.total) : 0), 0)
type Ratio = (rows: Rows) => [number, number]
const rate =
  (event: string, ...denominator: string[]): Ratio =>
  (rows) => [count(rows, event), count(rows, ...denominator)]
function unaccounted(rows: Rows) {
  // Only state-validated callbacks are reliable. Replays and unsolicited requests are separate signals.
  return (
    count(rows, 'strava_connect_started') -
    count(rows, 'strava_connected', 'strava_connect_failed', 'strava_connect_cancelled')
  )
}
const rates: Record<string, Ratio> = {
  'Connected / started': rate('strava_connected', 'strava_connect_started'),
  'Eligible pair / first selection': rate('selection_pair', 'selection_first'),
  'Preview success': rate('preview_created', 'preview_created', 'preview_failed'),
  'Uploads started / previews': rate('upload_started', 'preview_created'),
  'Uploads completed / started': rate('upload_completed', 'upload_started'),
}
function slow(kind: 'preview' | 'upload'): Ratio {
  const events =
    kind === 'preview'
      ? ['preview_created', 'preview_failed']
      : ['upload_completed', 'upload_duplicate', 'upload_failed', 'upload_unknown']
  return (rows) => {
    const timed = rows.filter((r) => r.timing && events.includes(r.event))
    const bands: readonly string[] = timings.slice(kind === 'preview' ? 3 : 4)
    return [count(timed.filter((r) => bands.includes(r.timing!))), count(timed)]
  }
}

function issues(rows: Rows) {
  const totals = new Map<string, number>()
  for (const r of rows) {
    if (
      !/_failed$|^oauth_|^strava_write_missing$|^upload_(duplicate|unknown|poll_interrupted)$/.test(
        r.event,
      )
    )
      continue
    const key = r.reason ? r.event + ' / ' + r.reason : r.event
    totals.set(key, (totals.get(key) ?? 0) + Number(r.total))
  }
  return totals
}

export function healthReport(current: Rows, prior: Rows, label: string) {
  const lines = ['# Stitch weekly health', label, '']
  if (!current.length)
    return lines
      .concat('No events recorded. Check collection before interpreting changes.')
      .join('\n')
  if (!prior.length) lines.push('No prior events available. Changes are unavailable.')
  const coverage = (rows: Rows) => count(rows.filter((r) => r.timing || r.channel || r.encoding))
  if (!coverage(current) || !coverage(prior))
    lines.push(
      'New metrics lack a comparable baseline. Missing events do not establish zero failures.',
    )
  lines.push(
    'Aggregate events. Retries and delayed results can push ratios above 100%. Treat small samples cautiously.',
    '',
    '| Measure | This week | Previous | Change |',
    '| --- | ---: | ---: | ---: |',
  )
  function compare(name: string, measure: Ratio, now = current, before = prior) {
    const [n, d] = measure(now),
      [pn, pd] = measure(before)
    const format = (a: number, b: number) =>
      b ? `${a}/${b} (${((100 * a) / b).toFixed(1)}%)` : '—'
    const delta = d && pd ? 100 * (n / d - pn / pd) : null
    lines.push(
      `| ${name} | ${format(n, d)} | ${format(pn, pd)} | ${delta === null ? '—' : (delta > 0 ? '+' : '') + delta.toFixed(1) + ' pp'} |`,
    )
  }
  for (const [name, measure] of Object.entries(rates)) compare(name, measure)
  compare('Preview ≥10s', slow('preview'))
  compare('Upload outcome ≥30s', slow('upload'))
  for (const device of ['mobile', 'desktop']) {
    const byDevice = (rows: Rows) => rows.filter((r) => r.device === device)
    for (const [name, measure] of Object.entries(rates))
      compare(device + ' · ' + name, measure, byDevice(current), byDevice(prior))
    compare(device + ' · preview ≥10s', slow('preview'), byDevice(current), byDevice(prior))
    compare(device + ' · upload ≥30s', slow('upload'), byDevice(current), byDevice(prior))
  }
  for (const name of clients) {
    const filter = (rows: Rows) => rows.filter((row) => clientFor(row) === name)
    const now = filter(current),
      before = filter(prior)
    if (!(now.length || before.length)) continue
    for (const [step, measure] of Object.entries(rates))
      compare(name + ' · ' + step, measure, now, before)
    compare(name + ' · preview ≥10s', slow('preview'), now, before)
    compare(name + ' · upload ≥30s', slow('upload'), now, before)
  }
  for (const format of ['fit', 'gpx']) {
    const filtered = (rows: Rows) => rows.filter((r) => r.encoding === format)
    compare(
      format.toUpperCase() + ' export check and save',
      rates['Preview success'],
      filtered(current),
      filtered(prior),
    )
    compare(
      format.toUpperCase() + ' completed / started',
      rates['Uploads completed / started'],
      filtered(current),
      filtered(prior),
    )
  }
  compare('Bike assigned / attempted', rate('bike_assigned', 'bike_assigned', 'bike_failed'))
  lines.push(
    '',
    '## Clients this week',
    '| Client | Connected | Pairs | Previews | Failed previews | Downloads | Started | Completed | Failed, duplicate or unknown | Poll interruptions |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
  )
  for (const row of clientCounts(current)) lines.push('| ' + Object.values(row).join(' | ') + ' |')
  lines.push(
    '',
    'Mobile device totals include mobile web and native apps. Interruptions can overlap final outcomes.',
  )
  lines.push('', '## Failures and interruptions')
  const was = issues(prior),
    now = issues(current)
  const changes = [...new Set([...now.keys(), ...was.keys()])]
    .map((name) => ({ name, n: now.get(name) ?? 0, p: was.get(name) ?? 0 }))
    .sort((a, b) => b.n - b.p - (a.n - a.p) || b.n - a.n)
  if (!changes.length) lines.push('No failure events recorded.')
  for (const { name, n, p } of changes)
    lines.push(
      `- ${name} · ${n}${prior.length ? ` vs ${p}${!p ? ' (first seen this comparison)' : n > p ? ' (up)' : ''}` : ''}`,
    )

  lines.push(
    '',
    '## Strava returns',
    'Starts minus state-validated callbacks · ' +
      unaccounted(current) +
      (prior.length ? ' vs ' + unaccounted(prior) : '') +
      '. This gap includes expired and missing sessions, late returns and abandoned connections.',
  )
  lines.push(
    '',
    '## Journey and reliability',
    'Counts show this week followed by the previous week. A dash means no observations in either period for that step.',
  )
  const groups = {
    Strava: [
      'strava_connect_started',
      'strava_connected',
      'strava_connect_cancelled',
      'strava_connect_failed',
      'oauth_expired',
      'oauth_invalid_state',
      'oauth_missing_session',
      'strava_write_missing',
    ],
    Selection: [
      'selection_first',
      'selection_pair',
      'selection_sport',
      'selection_overlap',
      'selection_empty_search',
      'preview_created',
      'preview_failed',
    ],
    Confirmation: [
      'upload_continue_click',
      'upload_dialog_open',
      'upload_dialog_dismiss',
      'originals_present',
      'originals_removed',
      'originals_check_failed',
      'upload_blocked_originals',
      'upload_confirm_click',
      'upload_retry_click',
      'upload_confirmed',
      'upload_started',
      'upload_completed',
    ],
    'Requests taking at least 10 seconds': ['upload_request_slow', 'upload_poll_slow'],
    Backups: [
      'backup_click',
      'backup_started',
      'backup_downloaded',
      'backup_failed',
      'backup_download_failed',
      'photo_capture_started',
      'photo_capture_failed',
      'photo_download_failed',
      'photo_zip_started',
      'photo_zip_prepared',
      'photo_zip_failed',
      'backup_storage_failed',
    ],
    'Preview outcomes at expiry': [
      'outcome_download_only',
      'outcome_uploaded',
      'outcome_failed',
      'outcome_duplicate',
      'outcome_unresolved',
      'outcome_expired',
    ],
    Bike: ['bike_assigned', 'bike_failed', 'bike_skipped'],
  }
  for (const [group, events] of Object.entries(groups)) {
    const values = events
      .filter((event) => count(current, event) || count(prior, event))
      .map((event) => {
        const n = count(current, event),
          p = count(prior, event)
        return event.replaceAll('_', ' ') + ' ' + n + ' vs ' + (prior.length ? p : '—')
      })
    lines.push('- **' + group + '** · ' + (values.join(' · ') || '—'))
  }
  lines.push(
    '',
    'Missing sessions include repeat links, malformed returns and browsers without a cookie. They don’t count unique people.',
    'Upload blocked originals counts confirmations where Strava still found an original. The initial check also contributes to originals present.',
    'Photo ZIP prepared counts browser download requests. Only the athlete can verify the saved file.',
    '',
    '## Acquisition this week',
    '| Source or last guide | Arrivals | Connected | Previews | Completed uploads |',
    '| --- | ---: | ---: | ---: | ---: |',
  )
  if (!current.some((r) => r.channel || r.guide))
    lines.push('| No attribution recorded | — | — | — | — |')
  for (const key of ['channel', 'guide'] as const) {
    const values = new Set(current.map((r) => r[key]).filter(Boolean))
    for (const value of values) {
      const rows = current.filter((r) => r[key] === value)
      lines.push(
        `| ${value} | ${count(rows, 'arrival')} | ${count(rows, 'strava_connected')} | ${count(rows, 'preview_created')} | ${count(rows, 'upload_completed')} |`,
      )
    }
  }
  lines.push(
    '',
    'Direct includes hidden referrers. Guide totals can overlap source totals. Assistant previews originate in the connector.',
    'Preview outcomes lag by about a day. Upload time runs from confirmation to observed outcome and includes waiting for status checks.',
  )
  const byLanguage = languageCounts(current)
  if (byLanguage.length) {
    lines.push(
      '',
      '## Website by language',
      '| Language | Views | Google arrivals | Shown | Accepted | Dismissed | Switched | Connected | Previews | Uploaded | Failed uploads |',
      '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
    )
    for (const row of byLanguage) lines.push('| ' + Object.values(row).join(' | ') + ' |')
    lines.push(
      '',
      'Event counts by displayed language. Language choices count the suggested or chosen language. Older events without a language are excluded.',
    )
  }
  const vitals = current.filter((r) => r.event.startsWith('vital_'))
  if (vitals.length) {
    lines.push(
      '',
      '## Core Web Vitals',
      '| Device · language | Metric | Good | Needs improvement | Poor |',
      '| --- | --- | ---: | ---: | ---: |',
    )
    for (const key of new Set(
      vitals.map((r) => [r.device, r.language, r.event.split('_')[1]].join('/')),
    )) {
      const [device, language, metric] = key.split('/')
      const totals = ['good', 'needs_improvement', 'poor'].map((level) =>
        count(
          vitals.filter(
            (r) =>
              r.device === device &&
              r.language === language &&
              r.event === 'vital_' + metric + '_' + level,
          ),
        ),
      )
      lines.push(
        '| ' +
          device +
          ' · ' +
          language +
          ' | ' +
          metric.toUpperCase() +
          ' | ' +
          totals.join(' | ') +
          ' |',
      )
    }
  }
  const referrals = current.filter((r) => r.event === 'arrival' && r.channel === 'ai')
  if (referrals.length) {
    lines.push('', '## AI referrals')
    for (const label of new Set(referrals.map((r) => r.placement)))
      lines.push(
        '* ' +
          (label === 'unknown' ? 'Unspecified' : label) +
          ' · ' +
          count(referrals.filter((r) => r.placement === label)),
      )
  }
  return lines.join('\n')
}
