import { get, StravaError } from './strava.ts'
import { runtime } from './runtime.ts'

// Read-only access to one athlete's activities for the owner's own tools, through the
// private OwnerStrava entrypoint. The athlete comes from the OWNER_ATHLETE_ID secret,
// never from the caller, so no other connected athlete can be read through it.

/**
 * The fields the owner's tools read: the activity's summary, with its average heart
 * rate and power. No GPS, streams, photos or athlete details.
 */
export type OwnerActivity = {
  id: number
  name: string
  sport_type: string
  start_date: string
  start_date_local: string | null
  distance: number
  moving_time: number
  total_elevation_gain: number
  average_speed: number | null
  gear_id: string | null
  trainer: boolean
  commute: boolean
  location_city: string | null
  location_state: string | null
  /** Null when the activity has none. */
  average_heartrate: number | null
  max_heartrate: number | null
  /** Strava's estimate unless device_watts. */
  average_watts: number | null
  weighted_average_watts: number | null
  kilojoules: number | null
  /** True when the power came from a power meter. */
  device_watts: boolean
  average_cadence: number | null
  /** Only on a single activity; Strava's list leaves it out. */
  description?: string | null
}
export type OwnerError =
  | 'NOT_CONFIGURED'
  | 'BAD_REQUEST'
  | 'REAUTHORISATION_REQUIRED'
  | 'PERMISSION_REQUIRED'
  | 'NOT_FOUND'
  | 'RATE_LIMITED'
  | 'UNAVAILABLE'
export type OwnerResult<T> = { ok: true; value: T } | { ok: false; error: OwnerError }

const fail = (error: OwnerError) => ({ ok: false, error }) as const
const record = (value: unknown): Record<string, unknown> => {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Invalid activity response')
  return value as Record<string, unknown>
}
const text = (value: unknown) => (typeof value === 'string' ? value : null)
const number = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : 0)
const maybe = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) ? value : null

function project(value: unknown, owner: number, detail: boolean): OwnerActivity {
  const a = record(value)
  if (
    record(a.athlete).id !== owner ||
    typeof a.id !== 'number' ||
    !Number.isSafeInteger(a.id) ||
    a.id <= 0
  )
    throw new Error('Invalid activity owner')
  return {
    id: a.id,
    name: text(a.name) ?? '',
    sport_type: text(a.sport_type) ?? '',
    start_date: text(a.start_date) ?? '',
    start_date_local: text(a.start_date_local),
    distance: number(a.distance),
    moving_time: number(a.moving_time),
    total_elevation_gain: number(a.total_elevation_gain),
    average_speed: typeof a.average_speed === 'number' ? a.average_speed : null,
    gear_id: text(a.gear_id),
    trainer: a.trainer === true,
    commute: a.commute === true,
    location_city: text(a.location_city),
    location_state: text(a.location_state),
    average_heartrate: maybe(a.average_heartrate),
    max_heartrate: maybe(a.max_heartrate),
    average_watts: maybe(a.average_watts),
    weighted_average_watts: maybe(a.weighted_average_watts),
    kilojoules: maybe(a.kilojoules),
    device_watts: a.device_watts === true,
    average_cadence: maybe(a.average_cadence),
    ...(detail ? { description: text(a.description) } : {}),
  }
}

async function asOwner<T>(
  ownerId: string | undefined,
  read: (owner: number) => Promise<OwnerResult<T>>,
): Promise<OwnerResult<T>> {
  if (!ownerId || !/^[1-9]\d{0,15}$/.test(ownerId) || !Number.isSafeInteger(Number(ownerId)))
    return fail('NOT_CONFIGURED')
  const owner = Number(ownerId)
  try {
    const account = await runtime().store.account(owner)
    if (!account) return fail('REAUTHORISATION_REQUIRED')
    if (!account.scope.includes('activity:read') && !account.scope.includes('activity:read_all'))
      return fail('PERMISSION_REQUIRED')
    return await read(owner)
  } catch (error) {
    if (error instanceof StravaError) {
      if ([400, 401].includes(error.status)) return fail('REAUTHORISATION_REQUIRED')
      if (error.status === 403) return fail('PERMISSION_REQUIRED')
      if (error.status === 404) return fail('NOT_FOUND')
      if (error.status === 429) return fail('RATE_LIMITED')
    }
    return fail('UNAVAILABLE')
  }
}

/** A page of the owner's activities that started after `after` (epoch seconds), oldest first. */
export function ownerActivities(ownerId: string | undefined, after: number, page: number) {
  return asOwner<OwnerActivity[]>(ownerId, async (owner) => {
    // A day ahead, so an activity recorded on a fast clock is still listed.
    const before = Math.floor(Date.now() / 1000) + 86400
    if (
      !Number.isSafeInteger(page) ||
      page < 1 ||
      page > 9999 ||
      !Number.isSafeInteger(after) ||
      after < 0 ||
      after >= before
    )
      return fail('BAD_REQUEST')
    const data = await get<unknown>(
      owner,
      `/athlete/activities?per_page=30&page=${page}&after=${after}&before=${before}`,
    )
    if (!Array.isArray(data) || data.length > 30) throw new Error('Invalid activity page')
    return { ok: true, value: data.map((a) => project(a, owner, false)) }
  })
}

/** One of the owner's activities, with its description. */
export function ownerActivity(ownerId: string | undefined, activityId: number) {
  return asOwner<OwnerActivity>(ownerId, async (owner) => {
    if (!Number.isSafeInteger(activityId) || activityId <= 0) return fail('BAD_REQUEST')
    const a = project(await get<unknown>(owner, `/activities/${activityId}`), owner, true)
    if (a.id !== activityId) throw new Error('Invalid activity response')
    return { ok: true, value: a }
  })
}
