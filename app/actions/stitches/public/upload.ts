import type { Job } from '../../../data/store.ts'
import { routes } from '../../../routes.ts'

export type Preparation = 'present' | 'removed' | 'unverified'
export type UploadResult = Pick<Job, 'state' | 'activityId' | 'removalConfirmed' | 'error'> & {
  preparation?: Preparation
  title?: string
}

export class PreviewUnavailable extends Error {}

// Keep long-running uploads moving without polling Strava every few seconds for hours.
export function uploadPollDelay(checks: number) {
  if (checks < 20) return 6_000
  if (checks < 40) return 15_000
  if (checks < 60) return 60_000
  return 300_000
}

// Never submit the form a second time to recover a lost response.
export async function requestUpload(id: string, signal: AbortSignal, form?: FormData) {
  const route = form ? routes.stitches.upload : routes.stitches.status
  const response = await fetch(route.href({ id }), {
    method: form ? 'POST' : 'GET',
    headers: { Accept: 'application/json' },
    body: form,
    redirect: 'error',
    signal: AbortSignal.any
      ? AbortSignal.any([signal, AbortSignal.timeout(form ? 5 * 60_000 : 45_000)])
      : signal,
  })
  if ([401, 403, 404].includes(response.status)) throw new PreviewUnavailable()
  if (!response.ok) throw new Error('Could not confirm upload status.')
  const result: UploadResult = await response.json()
  if (!result.state || (result.state === 'complete' && !result.activityId))
    throw new Error('Missing upload status.')
  return result
}
