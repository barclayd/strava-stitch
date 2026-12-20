import type { Analytics } from './analytics.ts'
import type { AthleteRepository } from './athlete-repository.ts'
import type { Account, JobMetadata } from './store.ts'
import { setUploadedBike, StravaError, uploadedActivity } from './strava.ts'

// The normal status check supplies the new activity ID. If the athlete has closed
// the page, check the upload independently for a short time. Never resubmit it.
export async function applyBike(
  repository: AthleteRepository,
  job: JobMetadata,
  credentials: () => Promise<Account | undefined>,
  analytics?: Analytics,
) {
  const { id, owner, uploadId, pendingBike: bike } = job
  if (!bike) return
  let retry = false
  let outcome: 'bike_assigned' | 'bike_skipped' | 'bike_failed' = 'bike_skipped'
  try {
    if (!job.removalConfirmed || (job.state !== 'processing' && job.state !== 'complete')) return
    const auth = await credentials()
    if (!auth || auth.id !== owner || !auth.scope.includes('activity:write')) return
    let activityId = job.activityId
    if (job.state === 'processing' && uploadId) {
      const result = await uploadedActivity(auth, uploadId)
      if (result.error || Number(result.id_str ?? result.id) !== uploadId) return
      activityId = result.activity_id ?? undefined
      if (!activityId) {
        retry = true
        return
      }
    }
    if (!activityId || bike.sourceIds.includes(activityId)) return
    // The athlete may have disconnected or started another attempt while we polled.
    const current = repository.metadata(id)
    if (
      !current?.pendingBike ||
      current.uploadId !== uploadId ||
      (current.activityId && current.activityId !== activityId) ||
      !repository.account()?.scope.includes('activity:write')
    )
      return
    await setUploadedBike(auth, activityId, bike.id)
    outcome = 'bike_assigned'
  } catch (error) {
    outcome = 'bike_failed'
    retry = !(error instanceof StravaError) || error.status >= 500
    if (!retry || bike.attempts >= 3) console.warn('upload_bike_update_failed')
  } finally {
    const current = repository.metadata(id)
    if (current?.pendingBike && current.uploadId === uploadId) {
      const pendingBike =
        retry && bike.attempts < 3
          ? {
              ...bike,
              checkAt: Date.now() + 15000 * 2 ** bike.attempts,
              attempts: bike.attempts + 1,
            }
          : undefined
      const saved = repository.patchJob(id, owner, { pendingBike })
      if (!pendingBike && saved?.metrics)
        analytics?.track(
          retry ? 'bike_failed' : outcome,
          'preview',
          saved.assistant ? 'assistant' : undefined,
          undefined,
          saved.metrics,
        )
    }
  }
}
