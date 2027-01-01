import { isCyclingSport, isSport, unavailableReason } from '../../data/sports.ts'
import type { RecordingFailureReason } from '../../analytics.ts'

export class RecordingValidationError extends Error {
  constructor(
    public readonly reason: RecordingFailureReason,
    message: string,
  ) {
    super(message)
    this.name = 'RecordingValidationError'
  }
}

export type Activity = {
  id: number
  name: string
  description?: string | null
  start_date: string
  start_date_local?: string
  distance: number
  moving_time: number
  elapsed_time: number
  total_elevation_gain: number
  sport_type: string
  manual?: boolean
  trainer?: boolean
  athlete?: { id: number }
  map?: { summary_polyline?: string }
  gear_id?: string | null
  timezone?: string
  total_photo_count?: number
  photos?: { count?: number }
}
export type Streams = Record<string, { data: unknown[]; original_size?: number }>
export type Point = {
  time: number
  lat?: number
  lon?: number
  altitude?: number
  distance?: number
  temp?: number
  heartrate?: number
  cadence?: number
}
export type Recording = { activity: Activity; points: Point[]; combinedSamples?: number }
export type Join = { seconds: number; metres: number | null; after: number; before: number }
export type Merge = {
  records: Recording[]
  joins: Join[]
  distance: number
  moving: number
  elapsed: number
  elevation: number
  pointCount: number
  start: string
  fields: string[]
}
// Keep headroom for the Worker's 128 MB memory and encrypted preview storage.
// See scripts/benchmark-stitches.ts and docs/large-recordings.md before raising this.
export const maxPoints = 200_000
// A bounded amount of redundant input is safe only when it collapses losslessly.
export const maxInputSamples = 250_000
export const sampleLimit = maxPoints.toLocaleString('en-GB')
export const sampleLimitMessage = `Choose activities with up to ${sampleLimit} recorded samples in total. No samples have been removed.`
type ActivityList = { records: { activity: Activity }[] }
export function mergedBikeId({ records }: ActivityList): string | undefined {
  const first = records[0]?.activity
  const bike = first?.gear_id
  if (
    !first ||
    !isCyclingSport(first.sport_type) ||
    typeof bike !== 'string' ||
    !/^b[1-9]\d*$/.test(bike)
  )
    return
  if (
    records.every(
      ({ activity }) => activity.sport_type === first.sport_type && activity.gear_id === bike,
    )
  )
    return bike
}

export function mergedTitle(merge: ActivityList): string {
  const combined =
    merge.records
      .map(({ activity }) => activity.name.trim())
      .filter(Boolean)
      .join(' + ') || 'My activity — stitched'
  let title = ''
  // Keep the existing title limit without splitting an emoji or other surrogate pair.
  for (const character of combined) {
    if (title.length + character.length > 100) break
    title += character
  }
  return title.trimEnd()
}
export const mergedDescription = (merge: ActivityList) =>
  merge.records
    .map(({ activity }) => activity.description?.trim() ?? '')
    .filter(Boolean)
    .join('\n')
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const maxDateMs = 8_640_000_000_000_000
export const hasPosition = (p: Point): p is Point & { lat: number; lon: number } =>
  finite(p.lat) && finite(p.lon)
export const fileFormat = (records: Recording[]) =>
  records.every((r) => r.points.every(hasPosition)) ? ('gpx' as const) : ('fit' as const)
const escape = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]!,
  )
export const timestamp = (n: number) =>
  new Date(Math.round(n * 1000)).toISOString().replace('.000Z', 'Z')

export function separation(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const rad = Math.PI / 180
  const q =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2
  return 6371008.8 * 2 * Math.asin(Math.min(1, Math.sqrt(q)))
}

export function validateRecordingActivity(activity: Activity) {
  const unavailable = unavailableReason(activity)
  if (unavailable)
    throw new RecordingValidationError(
      activity.manual ? 'manual_activity' : 'unsupported_sport',
      unavailable,
    )
}

export function recording(activity: Activity, streams: Streams, remaining = maxPoints): Recording {
  validateRecordingActivity(activity)
  const times = streams.time?.data,
    gps = streams.latlng?.data
  if (!Array.isArray(times) || times.length < 2)
    throw new RecordingValidationError(
      'missing_timeline',
      'This activity has no recorded timeline to stitch. At least two timestamped samples are needed.',
    )
  if (
    times.length > maxInputSamples ||
    (times.length > remaining && !times.some((t, i) => i > 0 && t === times[i - 1]))
  )
    throw new RecordingValidationError('sample_limit', sampleLimitMessage)
  for (const stream of Object.values(streams)) {
    if (
      !Array.isArray(stream.data) ||
      stream.data.length !== times.length ||
      (stream.original_size !== undefined && stream.original_size !== times.length)
    )
      throw new RecordingValidationError(
        'misaligned_streams',
        'Strava returned incomplete or misaligned samples. Nothing was stitched.',
      )
  }
  const startMs = Date.parse(activity.start_date)
  if (
    !Number.isFinite(startMs) ||
    !/(Z|[+-]\d\d:\d\d)$/.test(activity.start_date) ||
    /T00:00:01Z?$/.test(activity.start_date_local ?? '')
  )
    throw new RecordingValidationError(
      'missing_start_time',
      'The original start time is unavailable. Stitch will not invent one.',
    )
  for (const key of ['distance', 'moving_time', 'total_elevation_gain'] as const)
    if (!finite(activity[key]) || activity[key] < 0)
      throw new RecordingValidationError(
        'incomplete_summary',
        'The activity summary is incomplete.',
      )
  let lastTime = -1,
    lastDistance = -1
  const points: Point[] = []
  for (const [i, time] of times.entries()) {
    if (!finite(time) || time < 0 || startMs + time * 1000 > maxDateMs)
      throw new RecordingValidationError(
        'invalid_timestamp',
        'Strava returned an invalid sample time. Check the original recording before trying again.',
      )
    if (time < lastTime)
      throw new RecordingValidationError(
        'timestamp_backwards',
        'Time runs backwards in one recording. Check the original file or choose another activity.',
      )
    const previous = points.at(-1)
    // Keep the source precision for FIT. GPX timestamps use milliseconds.
    const p: Point = { time: (startMs + time * 1000) / 1000 }
    if (
      previous &&
      time > lastTime &&
      Math.round(p.time * 1000) <= Math.round(previous.time * 1000)
    )
      throw new RecordingValidationError(
        'timestamp_precision',
        'Two samples are too close together to distinguish at millisecond precision.',
      )
    if (gps !== undefined) {
      const ll = gps[i]
      if (
        !Array.isArray(ll) ||
        ll.length !== 2 ||
        !ll.every(finite) ||
        Math.abs(ll[0]) > 90 ||
        Math.abs(ll[1]) > 180
      )
        throw new RecordingValidationError(
          'invalid_gps',
          'An activity contains an invalid GPS point.',
        )
      p.lat = ll[0]
      p.lon = ll[1]
    }
    for (const key of ['altitude', 'distance', 'temp', 'heartrate', 'cadence'] as const) {
      const value = streams[key]?.data[i]
      if (value !== undefined && value !== null) {
        if (!finite(value))
          throw new RecordingValidationError(
            'invalid_sensor',
            'An activity contains an invalid sensor sample.',
          )
        if (key === 'distance') {
          if (value < 0 || value < lastDistance)
            throw new RecordingValidationError(
              'distance_backwards',
              'Recorded distance moves backwards.',
            )
          lastDistance = value
        }
        p[key] = value
      }
    }
    // Only coalesce equal source offsets within one activity. Keep every
    // measurement and never guess which of two different readings is right.
    if (previous && time === lastTime) {
      for (const field of Object.keys(p) as (keyof Point)[]) {
        if (previous[field] !== undefined && previous[field] !== p[field])
          throw new RecordingValidationError(
            'timestamp_conflict',
            'Two samples at the same time have different readings. Check the original file or choose another activity.',
          )
      }
      Object.assign(previous, p)
    } else {
      if (points.length >= remaining)
        throw new RecordingValidationError('sample_limit', sampleLimitMessage)
      points.push(p)
    }
    lastTime = time
  }
  if (points.length < 2)
    throw new RecordingValidationError(
      'invalid_timestamp',
      'This recording needs at least two distinct sample times.',
    )
  const combinedSamples = times.length - points.length
  return { activity, points, ...(combinedSamples ? { combinedSamples } : {}) }
}

export function merge(input: Recording[]): Merge {
  if (input.length < 2 || input.length > 8)
    throw new Error('Choose between two and eight activities.')
  if (new Set(input.map((r) => r.activity.id)).size !== input.length)
    throw new Error('Choose each activity only once.')
  if (input.some((r) => r.points.length < 2))
    throw new Error('Every activity needs recorded samples.')
  if (input.some((r) => !isSport(r.activity.sport_type) || r.activity.manual))
    throw new Error('Choose supported activities with recorded samples.')
  if (new Set(input.map((r) => r.activity.sport_type)).size !== 1)
    throw new Error(
      'Choose activities with the same sport type. For example, Run and Trail Run are separate sports.',
    )
  if (
    input.reduce((n, r) => n + r.points.length, 0) > maxPoints ||
    input.reduce((n, r) => n + r.points.length + (r.combinedSamples ?? 0), 0) > maxInputSamples
  )
    throw new RecordingValidationError('sample_limit', sampleLimitMessage)
  const records = [...input].sort((a, b) => a.points[0].time - b.points[0].time)
  const joins: Join[] = []
  for (let i = 1; i < records.length; i++) {
    const previous = records[i - 1],
      next = records[i],
      a = previous.points.at(-1)!,
      b = next.points[0]
    if (Math.round(b.time * 1000) <= Math.round(a.time * 1000))
      throw new Error(
        'These activities overlap. Review or trim the originals before stitching; no samples have been removed.',
      )
    joins.push({
      seconds: b.time - a.time,
      metres: hasPosition(a) && hasPosition(b) ? separation(a, b) : null,
      after: previous.activity.id,
      before: next.activity.id,
    })
  }
  return {
    records,
    joins,
    start: timestamp(records[0].points[0].time),
    elapsed: records.at(-1)!.points.at(-1)!.time - records[0].points[0].time,
    distance: records.reduce((n, r) => n + r.activity.distance, 0),
    moving: records.reduce((n, r) => n + r.activity.moving_time, 0),
    elevation: records.reduce((n, r) => n + r.activity.total_elevation_gain, 0),
    pointCount: records.reduce((n, r) => n + r.points.length, 0),
    fields: [
      ...(records.some((r) => r.points.some(hasPosition)) ? ['GPS'] : []),
      'timestamps',
      ...(['altitude', 'distance', 'temp', 'heartrate', 'cadence'] as const).filter((k) =>
        records.some((r) => r.points.some((p) => p[k] !== undefined)),
      ),
    ],
  }
}

function* gpxParts(records: Recording[], name: string): Generator<string> {
  if (fileFormat(records) !== 'gpx')
    throw new Error('Activities without GPS need a FIT file. No coordinates have been invented.')
  let offset = 0
  const useDistance = records.every((r) => r.points.every((p) => p.distance !== undefined))
  const sport = records[0].activity.sport_type
  yield `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Stitch" xmlns="http://www.topografix.com/GPX/1/1" xmlns:gpxtpx="http://www.garmin.com/xmlschemas/TrackPointExtension/v1" xmlns:gpxdata="http://www.cluetrust.com/XML/GPXDATA/1/0"><metadata><name>${escape(name)}</name><desc>Stitched activities. Original timestamps and track boundaries preserved. Strava sport: ${escape(sport)}.</desc></metadata><trk><name>${escape(name)}</name><type>${sport === 'Ride' ? 'cycling' : escape(sport)}</type>`
  for (const [index, r] of records.entries()) {
    yield `${index ? '\n' : ''}<trkseg>\n`
    for (const [i, p] of r.points.entries()) {
      const distance = useDistance
        ? `<gpxdata:distance>${Math.round((offset + p.distance! - r.points[0].distance!) * 1000) / 1000}</gpxdata:distance>`
        : ''
      const sensor = (
        [
          ['temp', 'atemp'],
          ['heartrate', 'hr'],
          ['cadence', 'cad'],
        ] as const
      )
        .map(([k, tag]) => (p[k] === undefined ? '' : `<gpxtpx:${tag}>${p[k]}</gpxtpx:${tag}>`))
        .join('')
      const ext =
        distance +
        (sensor ? `<gpxtpx:TrackPointExtension>${sensor}</gpxtpx:TrackPointExtension>` : '')
      yield `${i ? '\n' : ''}<trkpt lat="${p.lat}" lon="${p.lon}">${p.altitude === undefined ? '' : `<ele>${p.altitude}</ele>`}<time>${timestamp(p.time)}</time>${ext ? `<extensions>${ext}</extensions>` : ''}</trkpt>`
    }
    if (useDistance) offset += r.points.at(-1)!.distance! - r.points[0].distance!
    yield '\n</trkseg>'
  }
  yield '</trk></gpx>'
}

// Small chunks avoid retaining a separate XML string for every sample.
export function* gpxChunks(records: Recording[], name: string): Generator<string> {
  let parts: string[] = [],
    length = 0
  for (const part of gpxParts(records, name)) {
    parts.push(part)
    length += part.length
    if (length >= 65536) {
      yield parts.join('')
      parts = []
      length = 0
    }
  }
  if (parts.length) yield parts.join('')
}

export function toGpx(records: Recording[], name: string): string {
  return [...gpxChunks(records, name)].join('')
}
