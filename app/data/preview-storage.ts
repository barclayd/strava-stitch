import { deflateRawSync, inflateRawSync } from 'node:zlib'
import type { Merge, Point, Recording } from '../actions/stitches/merge.ts'
import type { Job } from './store.ts'

// Compress before RPC and encryption. Keep each temporary JSON string small,
// even for a full day's recording with every sensor present.
const batchSize = 2048
const maxBatchBytes = 1024 * 1024
type PackedMerge = Omit<Merge, 'records'> & {
  records: (Omit<Recording, 'points'> & { chunks: string[] })[]
}

// Older previews keep their original points until their normal expiry.
export type StoredMerge = PackedMerge | Merge
export type StoredJob = Omit<Job, 'merge'> & { merge: StoredMerge }

export function packMerge(merge: Merge): PackedMerge {
  const records = merge.records.map(({ points, ...record }) => {
    const chunks: string[] = []
    for (let i = 0; i < points.length; i += batchSize) {
      const data = Buffer.from(JSON.stringify(points.slice(i, i + batchSize)))
      if (data.length > maxBatchBytes) throw new Error('This recording is too large to preview.')
      chunks.push(Buffer.from(deflateRawSync(data, { level: 3 })).toString('base64'))
    }
    return { ...record, chunks }
  })
  return { ...merge, records }
}

export function unpackMerge(merge: StoredMerge): Merge {
  const records = merge.records.map((record) => {
    if ('points' in record) return record
    const { chunks, ...metadata } = record
    const points: Point[] = []
    for (const chunk of chunks) {
      const data = inflateRawSync(Buffer.from(chunk, 'base64'), { maxOutputLength: maxBatchBytes })
      const batch: Point[] = JSON.parse(Buffer.from(data).toString('utf8'))
      points.push(...batch)
    }
    return { ...metadata, points }
  })
  return { ...merge, records }
}
