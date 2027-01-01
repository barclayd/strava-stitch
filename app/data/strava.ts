import { getConfig, type AppConfig } from './config.ts'
import { runtime } from './runtime.ts'
import { type Account } from './store.ts'
import type { Activity, Streams } from '../actions/stitches/merge.ts'
import type { UploadFile } from '../actions/stitches/export.ts'

export class StravaError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}
export const bikeScope = 'profile:read_all'
export const SCOPES = ['read', 'activity:read', 'activity:read_all', 'activity:write']
type TokenResponse = {
  access_token: string
  refresh_token: string
  expires_at: number
  scope?: string
  athlete?: { id: number; firstname?: string }
}
async function readJson<T>(response: Response, maxBytes = 8_000_000): Promise<T> {
  if (!response.body) throw new Error('Strava returned an empty response.')
  const reader = response.body.getReader(),
    decoder = new TextDecoder()
  let size = 0,
    body = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > maxBytes) {
      await reader.cancel()
      throw new Error('This activity is too large for this version of Stitch.')
    }
    body += decoder.decode(value, { stream: true })
  }
  return JSON.parse(body + decoder.decode()) as T
}
const API = 'https://www.strava.com/api/v3'
export async function exchangeWithConfig(config: AppConfig, params: Record<string, string>) {
  const response = await fetch('https://www.strava.com/oauth/token', {
    method: 'POST',
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      ...params,
    }),
    signal: AbortSignal.timeout(20000),
    redirect: 'manual',
  })
  if (!response.ok)
    throw new StravaError(
      response.status,
      'Strava could not complete the connection. Please connect again.',
    )
  const data = await readJson<TokenResponse>(response)
  if (
    typeof data.access_token !== 'string' ||
    typeof data.refresh_token !== 'string' ||
    !Number.isFinite(data.expires_at)
  )
    throw new Error('Strava returned an incomplete connection.')
  return data
}
export const exchange = (params: Record<string, string>) => exchangeWithConfig(getConfig(), params)
async function credentials(id: number): Promise<Account> {
  const value = await runtime().store.credentials(id)
  if (!value) throw new StravaError(401, 'Connect Strava to continue.')
  return value
}
export function permittedGet(path: string) {
  return (
    /^\/athlete\/activities\?per_page=30&page=[1-9]\d{0,3}(?:&after=\d{1,10}&before=\d{1,10})?$/.test(
      path,
    ) ||
    /^\/activities\/[1-9]\d{0,15}\/streams\?keys=latlng&key_by_type=true$/.test(path) ||
    /^\/activities\/\d+(?:\/streams\?keys=time,latlng,altitude,distance,heartrate,cadence,temp&key_by_type=true)?$/.test(
      path,
    ) ||
    /^\/segments\/[1-9]\d{0,15}(?:\/streams\?keys=latlng,distance,altitude&key_by_type=true)?$/.test(
      path,
    ) ||
    /^\/uploads\/\d+$/.test(path) ||
    /^\/activities\/\d+\/photos\?size=2048&photo_sources=true&per_page=30&page=[1-3]$/.test(path)
  )
}
export async function get<T>(id: number, path: string): Promise<T> {
  if (!permittedGet(path)) throw new Error('Unsupported Strava read operation.')
  const auth = await credentials(id)
  const response = await fetch(API + path, {
    headers: { Authorization: 'Bearer ' + auth.access_token },
    signal: AbortSignal.timeout(30000),
    redirect: 'manual',
  })
  if (!response.ok) {
    if (response.status === 401) await runtime().store.invalidateAccount(id, auth.access_token)
    throw new StravaError(
      response.status,
      response.status === 429
        ? 'Strava’s request limit has been reached. Please try again later.'
        : response.status === 404
          ? 'This activity is no longer available on Strava.'
          : response.status === 401
            ? 'Your Strava connection has expired. Please reconnect.'
            : 'Strava could not load this activity. Please try again.',
    )
  }
  // Only full recording streams need more room for long, sensor-rich activities.
  return readJson<T>(response, path.includes('/streams?keys=time,') ? 16_000_000 : undefined)
}
// Never expose a detailed profile to the app or the general-purpose read helper.
// An optional gear lookup must not invalidate a working activity session.
export async function athleteBikes(owner: number) {
  const auth = await credentials(owner)
  if (auth.id !== owner || !auth.scope.includes(bikeScope)) return
  const response = await fetch(API + '/athlete', {
    headers: { Authorization: 'Bearer ' + auth.access_token },
    signal: AbortSignal.timeout(2500),
    redirect: 'manual',
  })
  if (!response.ok) {
    await response.body?.cancel()
    return
  }
  const profile = await readJson<{
    id: number
    bikes?: { id: string; name: string; retired?: boolean }[]
  }>(response, 512_000)
  if (profile.id !== owner || !Array.isArray(profile.bikes)) return
  const bikes = new Map<string, string>()
  for (const bike of profile.bikes) {
    if (
      bike &&
      !bike.retired &&
      typeof bike.id === 'string' &&
      /^b[1-9]\d{0,24}$/.test(bike.id) &&
      typeof bike.name === 'string' &&
      bike.name.trim()
    )
      bikes.set(bike.id, bike.name.trim().slice(0, 160))
  }
  return bikes
}
export const listActivities = (id: number, page: number, date?: string | null) => {
  const midnight = date ? Date.parse(date + 'T00:00:00Z') : NaN
  if (
    date &&
    (!/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(midnight) ||
      midnight < 86400000 ||
      midnight > Date.now() + 86400000 ||
      new Date(midnight).toISOString().slice(0, 10) !== date)
  )
    throw new RangeError('Invalid date.')
  // Strava filters by UTC. Include every possible local offset and filter by the recording's local date.
  const range = date
    ? '&after=' + (midnight / 1000 - 50401) + '&before=' + (midnight / 1000 + 129600)
    : ''
  return get<Activity[]>(id, `/athlete/activities?per_page=30&page=${page}` + range)
}
export const activity = (id: number, activityId: number) =>
  get<Activity>(id, `/activities/${activityId}`)
export async function streams(id: number, activityId: number): Promise<Streams> {
  try {
    return await get<Streams>(
      id,
      `/activities/${activityId}/streams?keys=time,latlng,altitude,distance,heartrate,cadence,temp&key_by_type=true`,
    )
  } catch (error) {
    if (error instanceof StravaError && error.status === 404)
      throw new Error(
        'Strava has no recorded timeline available for this activity. Try another recorded activity.',
      )
    throw error
  }
}
export type Upload = {
  id?: number
  id_str?: string
  activity_id?: number | null
  error?: string
  status?: string
}

/** Only ever change the bike on the activity created by a confirmed upload. */
export async function setUploadedBike(auth: Account, activityId: number, bikeId: string) {
  if (
    !auth.scope.includes('activity:write') ||
    !Number.isSafeInteger(activityId) ||
    activityId <= 0
  )
    return
  const response = await fetch(API + '/activities/' + activityId, {
    method: 'PUT',
    headers: { Authorization: 'Bearer ' + auth.access_token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ gear_id: bikeId }),
    signal: AbortSignal.timeout(5000),
    redirect: 'manual',
  })
  await response.body?.cancel()
  if (!response.ok) throw new StravaError(response.status, 'Strava could not set the bike.')
}

export async function uploadedActivity(auth: Account, uploadId: number) {
  const response = await fetch(API + '/uploads/' + uploadId, {
    headers: { Authorization: 'Bearer ' + auth.access_token },
    signal: AbortSignal.timeout(5000),
    redirect: 'manual',
  })
  if (!response.ok) {
    await response.body?.cancel()
    throw new StravaError(response.status, 'Strava could not check the upload.')
  }
  return readJson<Upload>(response)
}

export async function upload(
  id: number,
  file: UploadFile,
  name: string,
  externalId: string,
  description: string,
): Promise<Upload> {
  const auth = await credentials(id)
  if (!auth.scope.includes('activity:write'))
    throw new StravaError(403, 'Allow uploads in your Strava connection to continue.')
  const body = new FormData()
  body.set('file', file.data, `stitched.${file.format}`)
  body.set('name', name)
  body.set('data_type', file.format)
  body.set('sport_type', file.sport)
  if (file.trainer) body.set('trainer', '1')
  body.set('external_id', externalId)
  body.set('description', description)
  const response = await fetch(API + '/uploads', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + auth.access_token },
    body,
    signal: AbortSignal.timeout(40000),
    redirect: 'manual',
  })
  const result = await readJson<Upload>(response)
  if (!response.ok)
    throw new StravaError(
      response.status,
      result?.error?.toLowerCase?.().includes('duplicate')
        ? 'Strava identified a duplicate activity.'
        : 'Strava did not accept the upload. Please check your connection and try again.',
    )
  return result
}
