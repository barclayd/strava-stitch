import { strToU8 } from 'fflate'
import { runtime } from '../../data/runtime.ts'
import {
  patchJob,
  claimUpload,
  type Job,
  type Account,
  type JobMetadata,
} from '../../data/store.ts'
import * as strava from '../../data/strava.ts'
import { resolveBike } from './bikes.ts'
import { mergedDescription } from './merge.ts'
import { downloadFile, uploadFile, type UploadFile } from './export.ts'
import { BackupArchive } from './backup.ts'
import { track } from '../../data/analytics.ts'
import { collectPhotos, readPhoto } from '../../data/photos.ts'
import { refreshUpload, trackUploadOutcome, updateStatus } from './preview.ts'
import type { Preparation, UploadResult } from './public/upload.ts'

export const problem = (error: unknown) =>
  error instanceof Error ? error.message : 'Something went wrong. Please try again.'

export function uploadResult(
  j: JobMetadata,
  error = j.error,
  preparation?: Preparation,
): UploadResult {
  return {
    state: j.state,
    activityId: j.activityId,
    title: j.state === 'complete' ? j.title : undefined,
    removalConfirmed: j.state === 'duplicate' ? false : j.removalConfirmed,
    error,
    preparation,
  }
}

// Both browser and app callers have already checked the account and loaded its own preview.
export async function serveDownload(j: Job, request: Request) {
  const file = downloadFile(j.merge.records, j.title)
  track(
    'activity_downloaded',
    'preview',
    j.assistant ? 'assistant' : undefined,
    undefined,
    j.metrics,
  )
  if (request.method !== 'HEAD' && j.metrics && !j.downloaded && runtime().analytics.enabled) {
    await patchJob(j.id, j.owner, { downloaded: true }).catch(() => undefined)
  }
  return new Response(file.data, {
    headers: {
      'Content-Type': file.contentType,
      'Content-Disposition': `attachment; filename="stitched-activity.${file.format}"`,
    },
  })
}
export async function listPhotos(j: Job) {
  const photos = j.photos?.complete
    ? j.photos
    : await collectPhotos(
        j.owner,
        j.merge.records.map((r) => r.activity),
      )
  if (j.photos && !photos.complete) {
    photos.items = [
      ...new Map([...j.photos.items, ...photos.items].map((p) => [p.key, p])).values(),
    ].slice(0, 80)
    if (j.photos.expected !== null)
      photos.expected = Math.max(photos.expected ?? 0, j.photos.expected)
  }
  await patchJob(j.id, j.owner, { photos })
  return Response.json({
    ...photos,
    items: photos.items.map(({ key, source }) => ({ key, source })),
  })
}
export async function servePhoto(j: Job, key: string) {
  const photo = j.photos?.items.find((p) => p.key === key)
  if (!photo) return new Response('Not found', { status: 404 })
  return readPhoto(photo.url)
}
export function serveBackup(j: Job) {
  track('backup_started', 'preview')
  try {
    const archive = new BackupArchive()
    const stitched = archive.addActivity('stitched-activity', j.merge.records, j.title)
    const files: Record<string, Uint8Array> = {
      'activities.json': strToU8(
        JSON.stringify(
          {
            title: j.title,
            description: j.description ?? mergedDescription(j.merge),
            sport_type: stitched.sport,
            sources: j.merge.records.map((r) => ({
              id: r.activity.id,
              name: r.activity.name,
              description: r.activity.description ?? '',
              sport_type: r.activity.sport_type,
            })),
          },
          null,
          2,
        ),
      ),
      'README.txt': strToU8(
        'Stitch backup\n\nThese files were reconstructed from Strava streams, not original device files. GPS recordings use GPX; recordings without GPS use FIT. Original timestamps and available GPS, elevation, temperature, heart rate and cadence are included, at the precision supported by each format. Recorded distance is included when complete across all selected activities; FIT also includes summary distances. FIT laps mark source boundaries, not original laps. Photos, kudos, comments, original laps, pool lengths, workout sets, measured power and device metadata are not included. FIT timer pauses mark gaps between recordings; original within-activity pause events are unavailable.\n\nactivities.json records the exact Strava sport. Stitch sets it automatically for direct uploads. Check the sport when importing downloaded files yourself, because file-based sport detection varies. Download original files from Strava separately if you need a complete device recording.\n',
      ),
    }
    for (const [name, data] of Object.entries(files)) archive.addBytes(name, data)
    for (const r of j.merge.records)
      archive.addActivity(`original-${r.activity.id}`, [r], r.activity.name)
    const zip = archive.finish()
    track('backup_downloaded', 'preview')
    return new Response(zip, {
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': 'attachment; filename="stitch-backup.zip"',
      },
    })
  } catch (error) {
    track('backup_failed', 'preview')
    throw error
  }
}
export async function submitUpload(
  auth: Account,
  j: Job,
  form: FormData,
  respond: (current: JobMetadata, message?: string, preparation?: Preparation) => Response,
  changed: () => Promise<Response>,
) {
  const title = form.get('title'),
    description = form.get('description') ?? j.description ?? mergedDescription(j.merge)
  if (!auth.scope.includes('activity:write'))
    return respond(j, 'Allow uploads in your Strava connection first.')
  if (
    form.get('confirm') !== 'upload' ||
    form.get('gaps') !== 'reviewed' ||
    typeof title !== 'string' ||
    !title.trim() ||
    title.length > 100 ||
    typeof description !== 'string'
  )
    return respond(j, 'Review the joins and confirm the upload before continuing.')
  const bikeChoice = resolveBike(j, auth, form.get('bike'))
  if (bikeChoice === undefined || form.getAll('bike').length > 1)
    return respond(j, 'Choose a bike from this preview or use the automatic selection.')
  if (['ready', 'failed', 'duplicate'].includes(j.state) && !j.removalConfirmed) {
    try {
      // Save edits before checking the originals, without claiming or starting an upload.
      const saved = await patchJob(
        j.id,
        j.owner,
        { title: title.trim(), description, bikeChoice },
        j.state,
      )
      if (!saved) return changed()
      const confirmRemoval = form.get('removal') === 'removed'
      let presentPart = 0
      for (const [index, r] of j.merge.records.entries()) {
        try {
          await strava.activity(auth.id, r.activity.id)
          presentPart = index + 1
          break
        } catch (error) {
          if (!(error instanceof strava.StravaError && error.status === 404)) throw error
        }
      }
      track(presentPart ? 'originals_present' : 'originals_removed', 'preview')
      if (confirmRemoval && presentPart) track('upload_blocked_originals', 'preview')
      if (!confirmRemoval || presentPart)
        return respond(
          saved,
          confirmRemoval
            ? `Part ${presentPart} is still on Strava. No upload was started. If you just deleted it, give Strava a moment to update before trying again.`
            : '',
          presentPart ? 'present' : 'removed',
        )
      const verified = await patchJob(j.id, j.owner, { removalConfirmed: true }, j.state)
      if (!verified) return changed()
    } catch (error) {
      track('originals_check_failed', 'preview')
      return respond(
        j,
        problem(error) + ' No upload was started.',
        form.get('removal') === 'removed' ? 'unverified' : undefined,
      )
    }
  }
  const claimed = await claimUpload(j.id, auth.id, title.trim(), description)
  if (!claimed) return changed()
  const placement = claimed.assistant ? 'assistant' : undefined
  track('upload_confirmed', 'preview', placement, undefined, claimed.metrics)
  // A local encoding failure is safe to retry. Once we contact Strava,
  // a lost response must still leave the upload in the unknown state.
  let file: UploadFile
  try {
    file = await uploadFile(j.merge.records, claimed.title)
  } catch {
    const saved = await patchJob(
      claimed.id,
      claimed.owner,
      {
        state: 'failed',
        error: 'Stitch could not prepare the file. No upload was sent. Please try again.',
      },
      'submitting',
    )
    if (saved) {
      track('upload_prepare_failed', 'preview', placement, undefined, saved.metrics)
      trackUploadOutcome(saved)
    }
    return saved ? respond(saved) : changed()
  }
  track('upload_started', 'preview', placement, undefined, claimed.metrics)
  try {
    const result = await strava.upload(
      auth.id,
      file,
      claimed.title,
      `stitch-${claimed.id}.${file.format}`,
      claimed.description ?? mergedDescription(j.merge),
    )
    await updateStatus(claimed, result, j.merge, bikeChoice)
  } catch (error) {
    // Do not retry a request that might already have reached Strava.
    claimed.state =
      error instanceof strava.StravaError && error.status < 500
        ? /duplicate/i.test(error.message)
          ? 'duplicate'
          : 'failed'
        : 'unknown'
    claimed.error =
      claimed.state === 'unknown'
        ? 'The connection ended before Strava confirmed the result. Check your Strava activities before starting another upload.'
        : problem(error)
    const saved = await patchJob(
      claimed.id,
      claimed.owner,
      {
        state: claimed.state,
        error: claimed.error,
        ...(claimed.state === 'duplicate' ? { removalConfirmed: false } : {}),
      },
      'submitting',
    )
    if (saved) trackUploadOutcome(saved)
    return saved ? respond(saved) : changed()
  }
  return respond(claimed)
}
export async function uploadStatus(j: Job) {
  try {
    await refreshUpload(j)
  } catch (error) {
    return Response.json({ state: j.state, error: problem(error) }, { status: 503 })
  }
  return Response.json(uploadResult(j))
}
