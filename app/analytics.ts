// Only these fixed labels may leave the application. Never add activity or account data here.
export const analyticsDevices = ['mobile', 'desktop', 'tablet', 'unknown'] as const
export type AnalyticsDevice = (typeof analyticsDevices)[number]

export const analyticsOptOutCookie = 'stitch_analytics_opt_out'
// A shared boolean preference, never a browser identifier. Read on each request/click.
export const analyticsOptedOut = (cookies?: string | null): boolean =>
  cookies?.split(';').some((cookie) => cookie.trim() === `${analyticsOptOutCookie}=1`) ?? false

export const recordingFailureReasons = [
  'manual_activity',
  'unsupported_sport',
  'missing_timeline',
  'sample_limit',
  'misaligned_streams',
  'missing_start_time',
  'incomplete_summary',
  'invalid_timestamp',
  'timestamp_backwards',
  'timestamp_conflict',
  'timestamp_precision',
  'invalid_gps',
  'invalid_sensor',
  'distance_backwards',
] as const
export type RecordingFailureReason = (typeof recordingFailureReasons)[number]

export const exportFailureReasons = [
  'fit_timestamp',
  'fit_duration',
  'fit_distance',
  'fit_sensor',
  'fit_encoding',
  'gpx_encoding',
] as const
export type ExportFailureReason = (typeof exportFailureReasons)[number]

export const previewFailureReasons = [
  'activity_load',
  'streams_load',
  'recording_validation',
  ...recordingFailureReasons,
  'merge_validation',
  'overlapping_activities',
  'different_sports',
  'export_failed',
  ...exportFailureReasons,
  'save_failed',
  'strava_rate_limit',
  'strava_connection',
  'strava_unavailable',
] as const
export type PreviewFailureReason = (typeof previewFailureReasons)[number]

export const connectionFailureReasons = [
  'missing_code',
  'token_exchange_failed',
  'token_exchange_timeout',
  'token_exchange_rejected',
  'strava_rate_limit',
  'strava_unavailable',
  'invalid_athlete',
  'missing_activity_permission',
  'save_failed',
  'session_failed',
] as const
export type ConnectionFailureReason = (typeof connectionFailureReasons)[number]
export type AnalyticsFailureReason = PreviewFailureReason | ConnectionFailureReason

export const analyticsPages = [
  'home',
  'workspace',
  'example',
  'preview',
  'guide',
  'video',
  'agents',
  'files',
  'duplicateGuide',
  'indoorGuide',
  'runGuide',
  'rideGuide',
  'garminGuide',
  'batteryGuide',
  'appleGuide',
  'heartGuide',
  'fitGuide',
  'stopGuide',
  'compareGuide',
  'privacy',
  'terms',
] as const
export type AnalyticsPage = (typeof analyticsPages)[number]
export const analyticsPlacements = [
  'header',
  'home',
  'example',
  'preview',
  'guide',
  'guide_intro',
  'video',
  'agents',
  'footer',
  'assistant',
  'unknown',
] as const
export type AnalyticsPlacement = (typeof analyticsPlacements)[number]
export const clientEvents = [
  'page_view',
  'connect_click',
  'stitch_click',
  'example_click',
  'example_choose_click',
  'example_review_click',
  'example_finish_click',
  'guide_click',
  'video_click',
  'preview_click',
  'upload_click',
  'view_on_strava_click',
] as const
export type ClientEvent = (typeof clientEvents)[number]
export type ServerEvent =
  | 'mcp_plan'
  | 'mcp_sample'
  | 'api_plan'
  | 'api_sample'
  | 'api_check'
  | 'mcp_check'
  | 'strava_connect_started'
  | 'strava_connected'
  | 'strava_connect_cancelled'
  | 'strava_connect_failed'
  | 'preview_created'
  | 'preview_failed'
  | 'example_downloaded'
  | 'activity_downloaded'
  | 'backup_downloaded'
  | 'upload_started'
  | 'upload_accepted'
  | 'upload_completed'
  | 'upload_duplicate'
  | 'upload_failed'
  | 'upload_unknown'
export type AnalyticsEvent = ClientEvent | ServerEvent
export type ClientPoint = { event: ClientEvent; page: AnalyticsPage; placement: AnalyticsPlacement }

export const placement = (value: unknown): AnalyticsPlacement =>
  analyticsPlacements.find((item) => item === value) ?? 'unknown'

export function clientPoint(value: unknown): ClientPoint | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return
  if (Object.keys(value).some((key) => !['event', 'page', 'placement'].includes(key))) return
  const point = value as Record<string, unknown>
  const event = clientEvents.find((item) => item === point.event),
    page = analyticsPages.find((item) => item === point.page),
    source = analyticsPlacements.find((item) => item === point.placement)
  if (event && page && source) return { event, page, placement: source }
}
