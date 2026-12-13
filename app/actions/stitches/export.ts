import {
  Encoder,
  Profile,
  type FileIdMesg,
  type SportMesg,
  type RecordMesg,
  type EventMesg,
  type LapMesg,
  type SessionMesg,
  type ActivityMesg,
  type Encodable,
  type Mesg,
} from '@garmin/fitsdk'
import { isSport, sports, type Sport } from '../../data/sports.ts'
import type { ExportFailureReason } from '../../analytics.ts'
import { fileFormat, hasPosition, gpxChunks, type Recording } from './merge.ts'

type ActivityFileInfo = {
  format: 'gpx' | 'fit'
  contentType: string
  sport: Sport
  trainer: boolean
}

function sportOf(records: Recording[]): Sport {
  const sport = records[0]?.activity.sport_type
  if (!isSport(sport) || records.some((r) => r.activity.sport_type !== sport))
    throw new Error('Choose activities with the same supported sport type.')
  return sport
}

export class ExportError extends Error {
  constructor(
    public readonly reason: ExportFailureReason,
    message: string,
  ) {
    super(message)
    this.name = 'ExportError'
  }
}

// Check the source before quantising. Never turn an out-of-range measurement
// into a plausible one or encode a reserved FIT missing-value sentinel.
function bounded(
  value: number,
  min: number,
  max: number,
  field: string,
  reason: ExportFailureReason = 'fit_sensor',
) {
  if (!Number.isFinite(value) || value < min || value > max)
    throw new ExportError(
      reason,
      `A recorded ${field} cannot be represented in FIT. Nothing was stitched.`,
    )
  return value
}
function fitTime(seconds: number) {
  const ticks = Math.round(
    bounded(seconds, 631065600, 631065600 + 0xfffffffe, 'timestamp', 'fit_timestamp') * 128,
  )
  return ticks / 128
}
const fitDate = (seconds: number) => new Date(Math.floor(fitTime(seconds)) * 1000)

export function toFit(records: Recording[]): Uint8Array<ArrayBuffer> {
  const type = sportOf(records),
    [, sport, subSport] = sports[type],
    start = records[0].points[0].time,
    end = records.at(-1)!.points.at(-1)!.time,
    encoder = new Encoder()
  const write = <T extends Mesg>(message: Encodable<T>) => encoder.writeMesg(message)
  write<FileIdMesg>({
    mesgNum: Profile.MesgNum.FILE_ID,
    type: 'activity',
    manufacturer: 'development',
    product: 1,
    timeCreated: fitDate(start),
  })
  write<SportMesg>({ mesgNum: Profile.MesgNum.SPORT, sport, subSport, name: type })
  let offset = 0,
    timer = 0,
    lastTimestamp = -Infinity
  const useDistance = records.every((r) => r.points.every((p) => p.distance !== undefined))
  for (const [index, r] of records.entries()) {
    const first = r.points[0],
      last = r.points.at(-1)!,
      elapsed = last.time - first.time
    write<EventMesg>({
      mesgNum: Profile.MesgNum.EVENT,
      timestamp: fitDate(first.time),
      event: 'timer',
      eventType: 'start',
    })
    for (const p of r.points) {
      // FIT stores whole seconds plus the optional 1/128-second record field.
      const time = fitTime(p.time)
      if (time <= lastTimestamp)
        throw new ExportError(
          'fit_timestamp',
          'These samples are too close together to distinguish in FIT. Nothing was stitched.',
        )
      lastTimestamp = time
      const record: Encodable<RecordMesg> = {
        mesgNum: Profile.MesgNum.RECORD,
        timestamp: new Date(Math.floor(time) * 1000),
      }
      if (time % 1) record.time128 = time % 1
      if (hasPosition(p)) {
        record.positionLat = Math.round((p.lat * 2 ** 31) / 180)
        // +180 and -180 represent the same meridian; +180 overflows a signed FIT coordinate.
        const longitude = Math.round((p.lon * 2 ** 31) / 180)
        record.positionLong = longitude >= 0x7fffffff ? -0x80000000 : longitude
      }
      if (p.altitude !== undefined)
        record.enhancedAltitude = bounded(p.altitude, -500, 858992958.8, 'elevation')
      if (p.heartrate !== undefined)
        record.heartRate = Math.round(bounded(p.heartrate, 0, 254, 'heart rate'))
      if (p.cadence !== undefined) {
        const cadence = Math.round(bounded(p.cadence, 0, 254 + 127 / 128, 'cadence') * 128) / 128
        record.cadence = Math.floor(cadence)
        if (cadence % 1) record.fractionalCadence = cadence % 1
      }
      if (p.temp !== undefined)
        record.temperature = Math.round(bounded(p.temp, -128, 126, 'temperature'))
      if (useDistance)
        record.distance = bounded(
          offset + p.distance! - first.distance!,
          0,
          42949672.94,
          'distance',
          'fit_distance',
        )
      write<RecordMesg>(record)
    }
    write<EventMesg>({
      mesgNum: Profile.MesgNum.EVENT,
      timestamp: fitDate(last.time),
      event: 'timer',
      eventType: 'stopAll',
    })
    const distance = useDistance ? last.distance! - first.distance! : r.activity.distance
    write<LapMesg>({
      mesgNum: Profile.MesgNum.LAP,
      messageIndex: index,
      timestamp: fitDate(last.time),
      startTime: fitDate(first.time),
      event: 'lap',
      eventType: 'stop',
      sport,
      subSport,
      totalElapsedTime: bounded(elapsed, 0, 4294967.294, 'duration', 'fit_duration'),
      totalTimerTime: elapsed,
      totalDistance: bounded(distance, 0, 42949672.94, 'distance', 'fit_distance'),
    })
    offset += distance
    timer += elapsed
  }
  // Only the gap between source recordings is known to be paused. Do not invent
  // within-activity timer events from Strava's aggregate moving_time.
  write<SessionMesg>({
    mesgNum: Profile.MesgNum.SESSION,
    messageIndex: 0,
    timestamp: fitDate(end),
    startTime: fitDate(start),
    event: 'session',
    eventType: 'stop',
    sport,
    subSport,
    totalElapsedTime: bounded(end - start, 0, 4294967.294, 'duration', 'fit_duration'),
    totalTimerTime: timer,
    totalDistance: bounded(offset, 0, 42949672.94, 'distance', 'fit_distance'),
    firstLapIndex: 0,
    numLaps: records.length,
  })
  write<ActivityMesg>({
    mesgNum: Profile.MesgNum.ACTIVITY,
    timestamp: fitDate(end),
    totalTimerTime: timer,
    numSessions: 1,
    type: 'manual',
    event: 'activity',
    eventType: 'stop',
  })
  return new Uint8Array(encoder.close())
}

export function activityFileInfo(records: Recording[]): ActivityFileInfo {
  const sport = sportOf(records),
    format = fileFormat(records)
  return {
    sport,
    trainer: records.every((r) => r.activity.trainer === true),
    format,
    contentType: format === 'gpx' ? 'application/gpx+xml' : 'application/vnd.ant.fit',
  }
}

// Preflight still exercises both encoders before a preview can be saved.
// Consume the XML a chunk at a time, without building a throwaway file.
export function checkExport(records: Recording[]) {
  const { format } = activityFileInfo(records)
  try {
    if (format === 'fit') {
      toFit(records)
      return
    }
    // Iterating validates every timestamp, including the final segment.
    const chunks = gpxChunks(records, 'Stitched activity')
    while (!chunks.next().done) {
      // Discard each chunk as soon as it has been generated.
    }
  } catch (error) {
    if (error instanceof ExportError) throw error
    throw new ExportError(
      format === 'fit' ? 'fit_encoding' : 'gpx_encoding',
      `Stitch could not prepare the ${format.toUpperCase()} file. No activities were changed.`,
    )
  }
}

function gpxStream(records: Recording[], name: string) {
  const chunks = gpxChunks(records, name)
  const encoder = new TextEncoder()
  return new ReadableStream<Uint8Array<ArrayBuffer>>({
    pull(controller) {
      const chunk = chunks.next()
      if (chunk.done) controller.close()
      else controller.enqueue(encoder.encode(chunk.value))
    },
    cancel() {
      chunks.return(undefined)
    },
  })
}

export function downloadFile(records: Recording[], name: string) {
  const info = activityFileInfo(records)
  return {
    ...info,
    data: info.format === 'gpx' ? gpxStream(records, name) : toFit(records),
  }
}

export type UploadFile = Pick<ActivityFileInfo, 'sport' | 'trainer'> & {
  format: ActivityFileInfo['format'] | 'gpx.gz'
  data: Blob
}

export async function uploadFile(records: Recording[], name: string): Promise<UploadFile> {
  const { data, format, sport, trainer, contentType } = downloadFile(records, name)
  // Strava accepts gpx.gz. Compress large GPX streams before building multipart
  // data so neither FormData nor Blob has to hold a full uncompressed export.
  const compress =
    data instanceof ReadableStream && records.reduce((n, r) => n + r.points.length, 0) > 30_000
  const response = new Response(compress ? data.pipeThrough(new CompressionStream('gzip')) : data, {
    headers: { 'Content-Type': compress ? 'application/gzip' : contentType },
  })
  return { format: compress ? 'gpx.gz' : format, sport, trainer, data: await response.blob() }
}
