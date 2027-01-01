import type { Language } from './i18n/languages.ts'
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
export const missingSessionReasons = [
  'no_cookie',
  'no_pending_request',
  'already_connected',
  'malformed_callback',
] as const
export const photoZipFailures = ['snapshot', 'archive', 'save'] as const
export type PhotoZipFailure = (typeof photoZipFailures)[number]
export type AnalyticsFailureReason =
  | PreviewFailureReason
  | ConnectionFailureReason
  | (typeof missingSessionReasons)[number]
  | PhotoZipFailure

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
  'appPrivacy',
  'support',
  'terms',
] as const
export type AnalyticsPage = (typeof analyticsPages)[number]
export const channels = ['direct', 'google', 'youtube', 'ai', 'assistant', 'other'] as const
export const timings = ['under_2s', '2_5s', '5_10s', '10_30s', '30_60s', '60s_plus'] as const
export type NativePlatform = 'ios' | 'android'
export const nativePlatform = (value: unknown): NativePlatform | undefined =>
  value === 'ios' || value === 'android' ? value : undefined
export type Attribution = {
  language?: Language
  platform?: NativePlatform
  channel?: (typeof channels)[number]
  guide?: AnalyticsPage
}
export type PreviewMetrics = Attribution & { format: 'fit' | 'gpx' }
export type Metrics = Partial<PreviewMetrics> & { timing?: (typeof timings)[number] }
export const isGuide = (key: AnalyticsPage) => key === 'guide' || key.endsWith('Guide')
export const assistantSources = [
  'chatgpt',
  'gemini',
  'claude',
  'perplexity',
  'copilot',
  'codex',
  'grok',
] as const
export const analyticsPlacements = [
  ...assistantSources,
  'header',
  'reconnect',
  'home',
  'example',
  'preview',
  'guide',
  'guide_intro',
  'video',
  'inline_video',
  'agents',
  'footer',
  'assistant',
  'unknown',
] as const
export type AnalyticsPlacement = (typeof analyticsPlacements)[number]
export const clientEvents = [
  'language_shown',
  'vital_lcp_good',
  'vital_lcp_needs_improvement',
  'vital_lcp_poor',
  'vital_cls_good',
  'vital_cls_needs_improvement',
  'vital_cls_poor',
  'vital_inp_good',
  'vital_inp_needs_improvement',
  'vital_inp_poor',
  'language_changed',
  'language_accepted',
  'language_dismissed',
  'page_view',
  'connect_click',
  'stitch_click',
  'example_click',
  'example_choose_click',
  'example_review_click',
  'example_finish_click',
  'guide_click',
  'video_click',
  'video_play',
  'video_complete',
  'preview_click',
  'upload_click', // Cached pages before separate confirmation steps.
  'selection_first',
  'selection_pair',
  'selection_overlap',
  'selection_sport',
  'selection_empty_search',
  'upload_continue_click',
  'upload_confirm_click',
  'upload_retry_click',
  'upload_dialog_open',
  'upload_dialog_dismiss',
  'upload_request_failed',
  'upload_poll_interrupted',
  'upload_poll_slow',
  'upload_request_slow',
  'backup_click',
  'backup_download_failed',
  'photo_capture_started',
  'photo_capture_failed',
  'photo_download_failed',
  'photo_zip_started',
  'photo_zip_prepared',
  'photo_zip_failed',
  'backup_storage_failed',
  'view_on_strava_click',
] as const
export type ClientEvent = (typeof clientEvents)[number]
export type ServerEvent =
  | 'arrival'
  | 'oauth_missing_session'
  | 'oauth_expired'
  | 'oauth_invalid_state'
  | 'strava_write_missing'
  | 'activity_list_failed'
  | 'originals_present'
  | 'originals_removed'
  | 'originals_check_failed'
  | 'upload_blocked_originals'
  | 'upload_confirmed'
  | 'upload_prepare_failed'
  | 'upload_poll_failed'
  | 'backup_started'
  | 'backup_failed'
  | 'bike_assigned'
  | 'bike_failed'
  | 'bike_skipped'
  | 'outcome_download_only'
  | 'outcome_expired'
  | 'outcome_uploaded'
  | 'outcome_failed'
  | 'outcome_duplicate'
  | 'outcome_unresolved'
  | 'mcp_plan'
  | 'mcp_sample'
  | 'api_plan'
  | 'api_sample'
  | 'api_check'
  | 'mcp_check'
  | 'strava_connect_started'
  | 'strava_connected'
  | 'strava_connected_after_video'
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
export type ClientPoint = {
  event: ClientEvent
  page: AnalyticsPage
  placement: AnalyticsPlacement
  reason?: PhotoZipFailure
}

export const placement = (value: unknown): AnalyticsPlacement =>
  analyticsPlacements.find((item) => item === value) ?? 'unknown'

export function clientPoint(value: unknown): ClientPoint | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return
  if (Object.keys(value).some((key) => !['event', 'page', 'placement', 'reason'].includes(key)))
    return
  const point = value as Record<string, unknown>
  const event = clientEvents.find((item) => item === point.event),
    page = analyticsPages.find((item) => item === point.page),
    source = analyticsPlacements.find((item) => item === point.placement)
  if (!event || !page || !source) return
  if (!('reason' in point)) return { event, page, placement: source }
  const reason = photoZipFailures.find((value) => value === point.reason)
  if (event === 'photo_zip_failed' && reason) return { event, page, placement: source, reason }
}
