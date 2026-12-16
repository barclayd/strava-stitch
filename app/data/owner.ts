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

/**
 * A public Strava segment: what it is and where it runs, and with `streams` the road
 * itself, point by point, for the owner's tools to draw a route from. Never a private
 * segment, and nothing of anyone's efforts on it.
 */
export type OwnerSegment = {
  id: number
  name: string
  activity_type: string
  /** Metres. */
  distance: number
  average_grade: number
  maximum_grade: number
  elevation_high: number | null
  elevation_low: number | null
  total_elevation_gain: number | null
  /** Strava's: 0 when it isn't a categorised climb, then 1 (category 4) to 5 (HC). */
  climb_category: number
  start_latlng: [number, number] | null
  end_latlng: [number, number] | null
  streams?: OwnerSegmentStreams
}
export type OwnerSegmentStreams = {
  /** Metres from the segment's start. */
  distance: number[]
  altitude: number[]
  latlng: [number, number][]
}

const MAX_POINTS = 50_000
const finite = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value)
const latlng = (value: unknown): [number, number] | null =>
  Array.isArray(value) &&
  value.length === 2 &&
  finite(value[0]) &&
  finite(value[1]) &&
  Math.abs(value[0]) <= 90 &&
  Math.abs(value[1]) <= 180
    ? [value[0], value[1]]
    : null

function projectSegment(s: Record<string, unknown>, id: number): OwnerSegment {
  if (s.id !== id || !finite(s.distance) || s.distance <= 0)
    throw new Error('Invalid segment response')
  return {
    id,
    name: text(s.name) ?? '',
    activity_type: text(s.activity_type) ?? '',
    distance: s.distance,
    average_grade: number(s.average_grade),
    maximum_grade: number(s.maximum_grade),
    elevation_high: maybe(s.elevation_high),
    elevation_low: maybe(s.elevation_low),
    total_elevation_gain: maybe(s.total_elevation_gain),
    climb_category:
      Number.isInteger(s.climb_category) && Number(s.climb_category) >= 0
        ? Math.min(5, Number(s.climb_category))
        : 0,
    start_latlng: latlng(s.start_latlng),
    end_latlng: latlng(s.end_latlng),
  }
}

function projectStreams(value: unknown): OwnerSegmentStreams {
  const s = record(value)
  const data = (key: string) => {
    const d = record(s[key]).data
    if (!Array.isArray(d) || d.length < 2 || d.length > MAX_POINTS)
      throw new Error('Invalid segment streams')
    return d
  }
  const distance = data('distance')
  const altitude = data('altitude')
  const points = data('latlng').map(latlng)
  if (
    altitude.length !== distance.length ||
    points.length !== distance.length ||
    !distance.every(finite) ||
    !altitude.every(finite) ||
    distance.some((d, i) => i > 0 && d < distance[i - 1]) ||
    points.some((p) => p === null)
  )
    throw new Error('Invalid segment streams')
  return { distance, altitude, latlng: points as [number, number][] }
}

/** A public segment, read through the owner's connection, with its streams when asked. */
export function ownerSegment(
  ownerId: string | undefined,
  segmentId: number,
  options?: { streams?: boolean },
) {
  return asOwner<OwnerSegment>(ownerId, async (owner) => {
    if (!Number.isSafeInteger(segmentId) || segmentId <= 0) return fail('BAD_REQUEST')
    const s = record(await get<unknown>(owner, `/segments/${segmentId}`))
    if (s.private !== false) return fail('NOT_FOUND')
    const segment = projectSegment(s, segmentId)
    if (options?.streams !== true) return { ok: true, value: segment }
    const streams = projectStreams(
      await get<unknown>(
        owner,
        `/segments/${segmentId}/streams?keys=latlng,distance,altitude&key_by_type=true`,
      ),
    )
    return { ok: true, value: { ...segment, streams } }
  })
}
