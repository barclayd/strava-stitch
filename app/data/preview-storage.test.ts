import { test } from 'node:test'
import assert from 'node:assert/strict'
import { merge, recording } from '../actions/stitches/merge.ts'
import { packMerge, unpackMerge } from './preview-storage.ts'

test('packed previews preserve gaps, Unicode, full precision and absent fields across chunk boundaries', () => {
  const data = Array.from({ length: 4101 }, (_, i) => i)
  const source = merge(
    [0, 1].map((id) =>
      recording(
        {
          id: id + 1,
          name: 'Indoor ☕',
          description: 'Test\nルート',
          sport_type: 'Ride',
          start_date: new Date((1790812800 + id * 6000) * 1000).toISOString(),
          distance: 5000,
          moving_time: 4100,
          elapsed_time: 4100,
          total_elevation_gain: 15,
        },
        {
          time: { data },
          ...(id ? { latlng: { data: data.map((i) => [10 + i / 100000, -30.12345678]) } } : {}),
          distance: { data: data.map((i) => i * 1.123456789) },
          heartrate: { data: data.map((i) => (i % 5 === 0 ? null : 111.5)) },
        },
      ),
    ),
  )
  const packed = packMerge(source)
  assert.ok(packed.records.every((r) => r.chunks.length > 1))
  assert.deepEqual(unpackMerge(JSON.parse(JSON.stringify(packed))), source)
  assert.deepEqual(unpackMerge(source), source)
})
