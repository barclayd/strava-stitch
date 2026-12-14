import { SaxesParser } from 'saxes'
import {
  gpxChunks,
  merge,
  maxPoints,
  sampleLimitMessage,
  separation,
  timestamp,
  type Point,
  type Recording,
} from '../stitches/merge.ts'

export const maxBytes = 24 * 1024 * 1024
const activities = [
  'Ride',
  'Run',
  'Walk',
  'Hike',
  'Swim',
  'TrailRun',
  'MountainBikeRide',
  'GravelRide',
  'Workout',
] as const
export type ActivityType = (typeof activities)[number]
export const activityTypes: readonly ActivityType[] = activities
const aliases = new Map([
  ['cycling', 'Ride'],
  ['biking', 'Ride'],
  ['running', 'Run'],
  ['walking', 'Walk'],
  ['hiking', 'Hike'],
  ['swimming', 'Swim'],
])
const bad = (message: string): never => {
  throw new Error(message)
}
function number(text: string | undefined, bound: number) {
  const value = Number(text)
  if (
    !text ||
    !/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(text.trim()) ||
    !Number.isFinite(value) ||
    Math.abs(value) > bound
  )
    bad('Check the coordinates and elevation values in each GPX.')
  return value
}
function time(text: string) {
  const iso = text.trim()
  const ms = Date.parse(iso)
  if (
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?(?:Z|[+-]\d\d:\d\d)$/.test(iso) ||
    !Number.isFinite(ms) ||
    new Date(iso.slice(0, 10) + 'T00:00:00Z').toISOString().slice(0, 10) !== iso.slice(0, 10) ||
    Number(iso.slice(11, 13)) > 23
  )
    bad('Every point needs a valid time with a time zone and at most millisecond precision.')
  return ms / 1000
}
type Location = Point & { lat: number; lon: number }
// Only read GPX track geometry, elevation, type and time. Never copy arbitrary XML into the result.
function parse(text: string, id: number, sport: ActivityType, remaining: number) {
  const xml = new SaxesParser({ xmlns: true })
  const stack: string[] = [],
    points: Location[] = [],
    starts: number[] = []
  let current: Location | undefined,
    value = '',
    tracks = 0,
    distance = 0,
    namespace = ''
  xml.on('doctype', () => bad('GPX files with document type declarations are unsupported.'))
  xml.on('error', () => bad('This file is not well-formed GPX.'))
  xml.on('opentag', (tag) => {
    if (stack.length === 0) {
      if (
        tag.local !== 'gpx' ||
        !['', 'http://www.topografix.com/GPX/1/1', 'http://www.topografix.com/GPX/1/0'].includes(
          tag.uri,
        )
      )
        bad('Choose GPX tracks exported by your device.')
      namespace = tag.uri
    }
    if (stack.length > 32) bad('This GPX file is too deeply nested.')
    stack.push(tag.uri === namespace ? tag.local : '-')
    const path = stack.join('/')
    value = ''
    if (path === 'gpx/trk' && ++tracks > 1) bad('Choose files with one track per file.')
    if (path === 'gpx/trk/trkseg') starts.push(points.length)
    if (path === 'gpx/trk/trkseg/trkpt') {
      if (points.length >= remaining) bad(sampleLimitMessage)
      current = {
        lat: number(tag.attributes.lat?.value, 90),
        lon: number(tag.attributes.lon?.value, 180),
        time: NaN,
      }
    }
  })
  const append = (part: string) => {
    const path = stack.join('/')
    if (
      path === 'gpx/trk/type' ||
      path === 'gpx/trk/trkseg/trkpt/time' ||
      path === 'gpx/trk/trkseg/trkpt/ele'
    ) {
      if (value.length + part.length > 128) bad('Check GPX track types, timestamps and elevations.')
      value += part
    }
  }
  xml.on('text', append)
  xml.on('cdata', append)
  xml.on('closetag', () => {
    const path = stack.join('/')
    if (path === 'gpx/trk/type') {
      const label = value.trim().toLowerCase().replace(/[ _-]/g, '')
      const known = aliases.get(label) ?? activities.find((item) => item.toLowerCase() === label)
      if (known && known !== sport)
        bad('A track is marked ' + known + '. Choose matching files and the correct sport.')
    }
    if (current) {
      if (path === 'gpx/trk/trkseg/trkpt/time') {
        if (Number.isFinite(current.time)) bad('Each point needs just one timestamp.')
        current.time = time(value)
      }
      if (path === 'gpx/trk/trkseg/trkpt/ele') current.altitude = number(value, 100000)
      if (path === 'gpx/trk/trkseg/trkpt') {
        if (!Number.isFinite(current.time))
          bad('Choose recordings with a timestamp on every point.')
        const previous = points.at(-1)
        if (previous && previous.time >= current.time)
          bad('Times within a file must increase at every point.')
        if (previous && starts.at(-1) !== points.length) distance += separation(previous, current)
        points.push(current)
        current = undefined
      }
    }
    if (path === 'gpx/trk/trkseg' && points.length - starts.at(-1)! < 2)
      bad('Each track segment needs at least two points.')
    stack.pop()
    value = ''
  })
  xml.write(text).close()
  if (!points.length) bad('Choose GPX recordings with track points, not a planned route.')
  const record: Recording = {
    points,
    activity: {
      id,
      name: 'Part ' + id,
      start_date: timestamp(points[0].time),
      distance,
      elapsed_time: points.at(-1)!.time - points[0].time,
      moving_time: 0,
      total_elevation_gain: 0,
      sport_type: sport,
    },
  }
  return { record, starts }
}

export async function combineFiles(files: readonly Blob[], sport: ActivityType) {
  if (files.length < 2 || files.length > 8) bad('Choose two to eight GPX files together.')
  if (files.reduce((sum, file) => sum + file.size, 0) > maxBytes)
    bad('Select files totalling 24 MB or less.')
  if (!activities.includes(sport)) bad('Choose a supported sport.')
  let remaining = maxPoints
  const parts: ReturnType<typeof parse>[] = []
  for (const file of files) {
    const part = parse(await file.text(), parts.length + 1, sport, remaining)
    parts.push(part)
    remaining -= part.record.points.length
  }
  const merged = merge(parts.map((part) => part.record))
  const segments = merged.records.flatMap((record) => {
    const starts = parts[record.activity.id - 1].starts
    return starts.map((start, i) => ({
      activity: record.activity,
      points: record.points.slice(start, starts[i + 1]),
    }))
  })
  const data = new Blob([...gpxChunks(segments, 'Merged ' + sport)], {
    type: 'application/gpx+xml',
  })
  return {
    data,
    points: merged.pointCount,
    segments: segments.length,
    distanceMetres: Math.round(merged.distance),
    gaps: merged.joins.map((join) => ({
      seconds: Math.round(join.seconds * 1000) / 1000,
      metres: Math.round(join.metres!),
    })),
  }
}
