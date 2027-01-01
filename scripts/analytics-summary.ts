import { languages } from '../app/i18n/languages.ts'
import { analyticsDevices } from '../app/analytics.ts'

export type AnalyticsRow = {
  event: string
  page: string
  placement: string
  reason?: string
  device?: string
  platform?: string
  language?: string
  channel?: string
  guide?: string
  encoding?: string
  timing?: string
  total: number | string
}

export const clients = ['iOS', 'Android', 'Web', 'Assistant'] as const
export function clientFor(row: AnalyticsRow) {
  if (row.platform === 'ios') return 'iOS'
  if (row.platform === 'android') return 'Android'
  return row.placement === 'assistant' ? 'Assistant' : 'Web'
}

export function clientCounts(rows: AnalyticsRow[]) {
  return clients.flatMap((client) => {
    const subset = rows.filter((row) => clientFor(row) === client)
    if (!subset.length) return []
    const sum = (...events: string[]) =>
      subset
        .filter((row) => events.includes(row.event))
        .reduce((n, row) => n + Number(row.total), 0)
    return [
      {
        client,
        connected: sum('strava_connected'),
        pairs: sum('selection_pair'),
        previews: sum('preview_created'),
        previewFailures: sum('preview_failed'),
        downloads: sum('activity_downloaded'),
        started: sum('upload_started'),
        completed: sum('upload_completed'),
        uploadFailures: sum('upload_failed', 'upload_duplicate', 'upload_unknown'),
        interrupted: sum('upload_poll_interrupted'),
      },
    ]
  })
}

export function analyticsDeviceSummary(rows: AnalyticsRow[]) {
  const deviceFor = (row: AnalyticsRow) =>
    !row.device
      ? 'not_recorded'
      : (analyticsDevices.find((device) => device === row.device) ?? 'unknown')
  const devices: string[] = [...analyticsDevices]
  if (rows.some((row) => deviceFor(row) === 'not_recorded')) devices.push('not_recorded')
  const counts = devices.map((device) => {
    const count = (event: string) =>
      rows
        .filter((row) => deviceFor(row) === device && row.event === event)
        .reduce((total, row) => total + Number(row.total), 0)
    return {
      device,
      pageViews: count('page_view'),
      connectionsStarted: count('strava_connect_started'),
      connectionsCompleted: count('strava_connected'),
      previewsCreated: count('preview_created'),
      previewsFailed: count('preview_failed'),
      uploadsStarted: count('upload_started'),
      uploadsCompleted: count('upload_completed'),
    }
  })
  // Events are not joined journeys: delayed completions and retries can produce ratios above 100%.
  const ratio = (outcomes: number, attempts: number) =>
    attempts === 0 ? null : (100 * outcomes) / attempts
  const rates = counts
    .filter((row) => row.device !== 'not_recorded')
    .map((row) => ({
      device: row.device,
      connectionCompletion: ratio(row.connectionsCompleted, row.connectionsStarted),
      previewSuccess: ratio(row.previewsCreated, row.previewsCreated + row.previewsFailed),
      uploadsPerPreview: ratio(row.uploadsStarted, row.previewsCreated),
      uploadCompletion: ratio(row.uploadsCompleted, row.uploadsStarted),
    }))
  return { counts, rates }
}

export function analyticsSummary(rows: AnalyticsRow[]) {
  const count = (event: string, page?: string, placement?: string) =>
    rows
      .filter(
        (row) =>
          row.event === event &&
          (!page || row.page === page) &&
          (!placement || row.placement === placement),
      )
      .reduce((total, row) => total + Number(row.total), 0)
  return {
    outcomes: [
      { step: 'Real previews created', events: count('preview_created') },
      { step: 'Merged activity files served', events: count('activity_downloaded') },
      { step: 'Real backup bundles served', events: count('backup_downloaded') },
      { step: 'Uploads completed', events: count('upload_completed') },
    ],
    agents: [
      { step: 'Assistant guide views', events: count('page_view', 'agents') },
      { step: 'Stitch clicks from assistant guide', events: count('stitch_click', 'agents') },
      { step: 'Local GPX page views', events: count('page_view', 'files') },
      ...['mcp_plan', 'mcp_sample', 'api_plan', 'api_sample', 'api_check', 'mcp_check'].map(
        (event) => ({
          step: event,
          events: count(event, 'agents'),
        }),
      ),
    ],
    assisted: [
      { step: 'Previews created', events: count('preview_created', 'workspace', 'assistant') },
      { step: 'Uploads started', events: count('upload_started', 'preview', 'assistant') },
      { step: 'Uploads completed', events: count('upload_completed', 'preview', 'assistant') },
    ],
    acquisition: [
      { step: 'Homepage views', events: count('page_view', 'home') },
      { step: 'Connect CTA clicks', events: count('connect_click') },
      { step: 'Strava connections started', events: count('strava_connect_started') },
      {
        step: 'Strava connections completed (including reconnects)',
        events: count('strava_connected'),
      },
      { step: 'Uploads started (including retries)', events: count('upload_started') },
      { step: 'Duplicate uploads', events: count('upload_duplicate') },
    ],
    video: [
      { step: 'Play clicks', events: count('video_click', 'home', 'inline_video') },
      { step: 'Playback started', events: count('video_play', 'home', 'inline_video') },
      { step: 'Reached the end', events: count('video_complete', 'home', 'inline_video') },
      {
        step: 'Connected after playback started',
        events: count('strava_connected_after_video', 'workspace'),
      },
    ],
    demo: [
      { step: 'Standalone example page views', events: count('page_view', 'example') },
      { step: 'Example CTA clicks', events: count('example_click') },
      { step: 'Example choose-step clicks', events: count('example_choose_click') },
      { step: 'Example review-step clicks', events: count('example_review_click') },
      { step: 'Example finish-step clicks', events: count('example_finish_click') },
      { step: 'Sample files served', events: count('example_downloaded') },
    ],
  }
}

export function languageCounts(rows: AnalyticsRow[]) {
  return languages.flatMap((language) => {
    const web = rows.filter((row) => row.language === language && clientFor(row) === 'Web')
    if (!web.length) return []
    const total = (event: string, channel?: string) =>
      web.reduce(
        (count, row) =>
          count +
          (row.event === event && (!channel || row.channel === channel) ? Number(row.total) : 0),
        0,
      )
    return [
      {
        language,
        views: total('page_view'),
        google: total('arrival', 'google'),
        shown: total('language_shown'),
        accepted: total('language_accepted'),
        dismissed: total('language_dismissed'),
        switched: total('language_changed'),
        connected: total('strava_connected'),
        previews: total('preview_created'),
        uploaded: total('upload_completed'),
        failed: total('upload_failed'),
      },
    ]
  })
}
