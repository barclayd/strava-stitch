import { activity, StravaError } from '../../data/strava.ts'
import type { Job } from '../../data/store.ts'

// Advisory status only. The final confirmation always verifies again.
export async function originals(j: Job) {
  const parts: ('present' | 'missing' | 'unknown')[] = j.merge.records.map(() => 'unknown')
  if (!j.removalConfirmed && ['ready', 'failed', 'duplicate'].includes(j.state)) {
    for (const [i, { activity: source }] of j.merge.records.entries()) {
      try {
        const found = await activity(j.owner, source.id)
        if (found.id === source.id && found.athlete?.id === j.owner) parts[i] = 'present'
      } catch (error) {
        if (error instanceof StravaError && error.status === 404) parts[i] = 'missing'
        else break
      }
    }
  } else return new Response(null, { status: 409 })
  return Response.json({ parts }, { headers: { 'Cache-Control': 'private, no-store' } })
}
