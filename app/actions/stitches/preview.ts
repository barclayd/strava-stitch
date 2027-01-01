import { runtime } from '../../data/runtime.ts'
import { job, newJob, patchJob, type Job, type JobMetadata } from '../../data/store.ts'
import * as strava from '../../data/strava.ts'
import { track, timing } from '../../data/analytics.ts'
import type { AnalyticsPlacement, ServerEvent, Metrics } from '../../analytics.ts'
import {
  merge,
  mergedBikeId,
  recording,
  maxInputSamples,
  maxPoints,
  sampleLimitMessage,
  validateRecordingActivity,
  RecordingValidationError,
  type Merge,
} from './merge.ts'
import { checkExport, activityFileInfo } from './export.ts'
import { previewFailureReason, type PreviewStage } from './preview-failure.ts'

export const selectionMessage = 'Choose between two and eight different activities.'

export class ActivityOwnershipError extends Error {
  constructor() {
    super('Every activity must belong to your connected Strava account.')
    this.name = 'ActivityOwnershipError'
  }
}

/** Two to eight unique Strava activity IDs, as the web form and the MCP tool both accept them. */
export function activityIds(values: readonly unknown[]): number[] | undefined {
  if (values.length < 2 || values.length > 8) return
  const ids = values.map((value) =>
    typeof value === 'string' && /^[1-9]\d{0,15}$/.test(value) ? Number(value) : NaN,
  )
  if (ids.some((id) => !Number.isSafeInteger(id)) || new Set(ids).size !== ids.length) return
  return ids
}

/**
 * Load each activity through the athlete's own Stitch connection, check it belongs to them,
 * and save a private 24-hour preview. Nothing on Strava changes.
 */
export async function createPreview(
  owner: number,
  ids: number[],
  source?: AnalyticsPlacement,
): Promise<{ job: JobMetadata; merge: Merge }> {
  const started = Date.now()
  const analytics = runtime().analytics
  const metrics: Metrics =
    source === 'assistant'
      ? { channel: 'assistant' }
      : {
          ...analytics.attribution,
          ...(analytics.language ? { language: analytics.language } : {}),
        }
  let stage: PreviewStage = 'activity_load'
  try {
    const records = []
    let points = 0,
      raw = 0
    for (const id of ids) {
      stage = 'activity_load'
      const detail = await strava.activity(owner, id)
      if (detail.id !== id || detail.athlete?.id !== owner) throw new ActivityOwnershipError()
      stage = 'recording_validation'
      validateRecordingActivity(detail)
      stage = 'streams_load'
      const streams = await strava.streams(owner, id)
      stage = 'recording_validation'
      raw += streams.time?.data?.length ?? 0
      if (raw > maxInputSamples)
        throw new RecordingValidationError('sample_limit', sampleLimitMessage)
      try {
        const record = recording(detail, streams, maxPoints - points)
        points += record.points.length
        records.push(record)
      } catch (error) {
        if (
          error instanceof RecordingValidationError &&
          [
            'timestamp_conflict',
            'timestamp_backwards',
            'invalid_timestamp',
            'timestamp_precision',
          ].includes(error.reason)
        )
          throw new RecordingValidationError(
            error.reason,
            'Part ' + (records.length + 1) + ' · ' + error.message,
          )
        throw error
      }
    }
    stage = 'merge_validation'
    const merged = merge(records)
    stage = 'export_failed'
    const info = activityFileInfo(merged.records)
    const { format } = info
    metrics.format = format
    checkExport(merged.records, info)
    stage = 'save_failed'
    const saved = await newJob(
      owner,
      merged,
      source === 'assistant',
      analytics.enabled ? { ...metrics, format } : undefined,
    )
    track('preview_created', 'workspace', source, undefined, {
      ...metrics,
      timing: timing(started),
    })
    return { job: saved, merge: merged }
  } catch (error) {
    if (!(error instanceof ActivityOwnershipError))
      track(
        'preview_failed',
        'workspace',
        source ?? 'unknown',
        previewFailureReason(error, stage),
        { ...metrics, timing: timing(started) },
      )
    throw error
  }
}

export async function updateStatus(
  j: JobMetadata,
  result: strava.Upload,
  submitted?: Merge,
  bikeChoice = 'auto',
) {
  const previous = j.state
  const uploadId = Number(result.id_str ?? result.id)
  if (previous === 'processing' && (result.id_str ?? result.id) != null && uploadId !== j.uploadId)
    throw new Error('Strava returned a different upload. Please check again.')
  if (
    !result.error &&
    result.activity_id &&
    result.activity_id > 0 &&
    Number.isSafeInteger(result.activity_id)
  ) {
    j.state = 'complete'
    j.activityId = result.activity_id
    j.error = undefined
  } else if (result.error) {
    j.state = /duplicate/i.test(result.error) ? 'duplicate' : 'failed'
    j.error = String(result.error).slice(0, 500)
  } else {
    j.state = 'processing'
    if (Number.isSafeInteger(uploadId) && uploadId > 0) j.uploadId = uploadId
    else {
      j.state = 'unknown'
      j.error =
        'Strava did not return an upload identifier. Check your account before trying again.'
    }
  }
  // Only the confirmed upload can request a bike. Status checks cannot choose one.
  const bike =
    submitted &&
    previous === 'submitting' &&
    j.removalConfirmed &&
    bikeChoice !== 'default' &&
    (bikeChoice === 'auto' ? mergedBikeId(submitted) : bikeChoice)
  const saved = await patchJob(
    j.id,
    j.owner,
    {
      state: j.state,
      error: j.error ?? '',
      uploadId: j.uploadId,
      activityId: j.activityId,
      ...(submitted && bike && (j.state === 'processing' || j.state === 'complete')
        ? {
            pendingBike: {
              id: bike,
              sourceIds: submitted.records.map(({ activity }) => activity.id),
              checkAt: Date.now() + 8000,
              attempts: 0,
            },
          }
        : {}),
      ...(j.state === 'duplicate' ? { removalConfirmed: false } : {}),
    },
    previous,
  )
  if (saved && saved.state !== previous) {
    trackUploadOutcome(saved)
    if (saved.state === 'complete' && runtime().analytics.enabled) runtime().onUploadComplete?.()
  }
  if (!saved) {
    const current = await job(j.id, j.owner)
    if (current) Object.assign(j, current)
  }
}

/** Ask Strava how a processing upload is going, so status checks can finish the job. */
export async function refreshUpload(j: JobMetadata) {
  if (j.state !== 'processing' || !j.uploadId) return
  try {
    await updateStatus(j, await strava.get<strava.Upload>(j.owner, `/uploads/${j.uploadId}`))
  } catch (error) {
    track(
      'upload_poll_failed',
      'preview',
      j.assistant ? 'assistant' : undefined,
      undefined,
      j.metrics,
    )
    throw error
  }
}

export function trackUploadOutcome({ state, assistant, metrics, uploadStartedAt }: JobMetadata) {
  const events: Partial<Record<Job['state'], ServerEvent>> = {
    processing: 'upload_accepted',
    complete: 'upload_completed',
    duplicate: 'upload_duplicate',
    failed: 'upload_failed',
    unknown: 'upload_unknown',
  }
  const event = events[state]
  if (event)
    track(event, 'preview', assistant ? 'assistant' : undefined, undefined, {
      ...metrics,
      timing: timing(uploadStartedAt),
    })
}
