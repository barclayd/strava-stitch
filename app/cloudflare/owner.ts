import { WorkerEntrypoint } from 'cloudflare:workers'
import { createRuntime } from '../../worker.ts'
import { withRuntime } from '../data/runtime.ts'
import { ownerActivities, ownerActivity, ownerSegment } from '../data/owner.ts'

type OwnerEnv = Env & { OWNER_ATHLETE_ID?: string }

/**
 * Private service binding for the owner's own tools. Reads only the athlete in the
 * OWNER_ATHLETE_ID secret, and public segments through that athlete's connection,
 * never writes, and Strava tokens never leave the Stitch backend.
 */
export class OwnerStrava extends WorkerEntrypoint<OwnerEnv> {
  activities(after: number, page: number) {
    return withRuntime(createRuntime(this.env), () =>
      ownerActivities(this.env.OWNER_ATHLETE_ID, after, page),
    )
  }
  activity(activityId: number) {
    return withRuntime(createRuntime(this.env), () =>
      ownerActivity(this.env.OWNER_ATHLETE_ID, activityId),
    )
  }
  segment(segmentId: number, options?: { streams?: boolean }) {
    return withRuntime(createRuntime(this.env), () =>
      ownerSegment(this.env.OWNER_ATHLETE_ID, segmentId, options),
    )
  }
}
