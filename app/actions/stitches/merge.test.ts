import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  merge,
  mergedBikeId,
  mergedTitle,
  mergedDescription,
  recording,
  toGpx,
  type Activity,
  type Streams,
} from './merge.ts'

const detail = (id: number, start: string): Activity => ({
  id,
  name: 'Ride & <test>',
  start_date: start,
  sport_type: 'Ride',
  distance: 20,
  moving_time: 10,
  elapsed_time: 10,
  total_elevation_gain: 2,
})
const streams: Streams = {
  time: { data: [0, 5, 10], original_size: 3 },
  latlng: {
    data: [
      [51, -1],
      [51.001, -1],
      [51.002, -1],
    ],
  },
  distance: { data: [2.9, 12.9, 22.9] },
  temp: { data: [15, 16, 17] },
  altitude: { data: [10, 11, 12] },
}
export function fixture() {
  return [
    recording(detail(101, '2026-09-06T08:15:00Z'), streams),
    recording(detail(102, '2026-09-06T08:18:18Z'), streams),
  ]
}

test('preserves samples, chronological order, stop, extensions, and normalized cumulative distance', () => {
  const records = fixture(),
    m = merge(records.reverse()),
    gpx = toGpx(m.records, 'A & B <ride>')
  assert.deepEqual(
    m.records.map((r) => r.activity.id),
    [101, 102],
  )
  assert.equal(m.joins[0].seconds, 188)
  assert.equal(m.pointCount, 6)
  assert.equal((gpx.match(/<trkseg>/g) ?? []).length, 2)
  assert.deepEqual(
    [...gpx.matchAll(/<gpxdata:distance>(.*?)<\/gpxdata:distance>/g)].map((r) => Number(r[1])),
    [0, 10, 20, 20, 30, 40],
  )
  assert.match(gpx, /A &amp; B &lt;ride&gt;/)
  assert.match(gpx, /<gpxtpx:atemp>17<\/gpxtpx:atemp>/)
  assert.deepEqual(
    [...gpx.matchAll(/<time>(.*?)<\/time>/g)].map((r) => Date.parse(r[1]) / 1000),
    m.records.flatMap((r) => r.points.map((p) => p.time)),
  )
})
test('keeps a bike only when every part of a cycling activity has the same bike', () => {
  const bike = (sport_type: string, ...ids: Activity['gear_id'][]) =>
    mergedBikeId({
      records: ids.map((gear_id, i) => ({
        activity: { ...detail(i + 1, '2026-09-06T08:15:00Z'), sport_type, gear_id },
      })),
    })
  for (const sport of [
    'Ride',
    'MountainBikeRide',
    'GravelRide',
    'EBikeRide',
    'EMountainBikeRide',
    'VirtualRide',
  ])
    assert.equal(bike(sport, 'b123', 'b123', 'b123'), 'b123')
  assert.equal(bike('Ride', 'b123', 'b456', 'b123'), undefined)
  assert.equal(bike('Run', 'b123', 'b123'), undefined)
  assert.equal(bike('Run', 'g123', 'g123'), undefined)
  for (const missing of [undefined, null, '', ' ', 'none', 'g123', 'b0', 'b1/2']) {
    assert.equal(bike('Ride', missing, missing), undefined)
    assert.equal(bike('Ride', 'b123', missing), undefined)
  }
})

test('combines source titles in order within the editable limit without cutting emoji', () => {
  const records = fixture()
  records[0].activity.name = '  Into the hills  '
  records[1].activity.name = 'Home again ☕'
  assert.equal(mergedTitle(merge([...records].reverse())), 'Into the hills + Home again ☕')
  assert.equal(records[0].activity.name, '  Into the hills  ')
  records[0].activity.name = 'A'.repeat(99) + '🚴'
  assert.equal(mergedTitle(merge(records)), 'A'.repeat(99))
  records[0].activity.name = ''
  assert.equal(mergedTitle(merge(records)), 'Home again ☕')
  records[1].activity.name = '  '
  assert.equal(mergedTitle(merge(records)), 'My activity — stitched')
})

test('combines nonblank descriptions in chronological order without losing internal line breaks', () => {
  const records = fixture()
  records[0].activity.description = '  First part\nCoffee stop ☕  '
  records[1].activity.description = 'The ride home'
  assert.equal(
    mergedDescription(merge([...records].reverse())),
    'First part\nCoffee stop ☕\nThe ride home',
  )
  assert.equal(records[0].activity.description, '  First part\nCoffee stop ☕  ')
  for (const description of [undefined, null, '', ' \n ']) {
    records[0].activity.description = description
    assert.equal(mergedDescription(merge(records)), 'The ride home')
    records[1].activity.description = description
    assert.equal(mergedDescription(merge(records)), '')
    records[1].activity.description = 'The ride home'
  }
})
test('GPX retains fractional offsets and compatible same-time readings without moving the join', () => {
  const source: Streams = {
    time: { data: [0, 1.125, 1.125, 1.125, 10], original_size: 5 },
    latlng: {
      data: [
        [51, 0],
        [51.1, 0],
        [51.1, 0],
        [51.1, 0],
        [51.2, 0],
      ],
    },
    distance: { data: [0, 10, 10, 10, 20] },
    heartrate: { data: [100, 110, null, 110, 120] },
    cadence: { data: [70, null, 80, 80, 90] },
  }
  const original = structuredClone(source)
  const first = recording(detail(101, '2026-09-06T08:15:00.250Z'), source)
  assert.equal(first.combinedSamples, 2)
  assert.equal(first.points.length, 3)
  assert.equal(first.points[1].heartrate, 110)
  assert.equal(first.points[1].cadence, 80)
  const gpx = toGpx([first], 'Synthetic')
  assert.deepEqual(
    [...gpx.matchAll(/<time>(.*?)<\/time>/g)].map((match) => match[1]),
    ['2026-09-06T08:15:00.250Z', '2026-09-06T08:15:01.375Z', '2026-09-06T08:15:10.250Z'],
  )
  assert.deepEqual(source, original)
  for (const offset of [0, 0.0001]) {
    const next = recording(detail(102, '2026-09-06T08:15:10.250Z'), { time: { data: [offset, 1] } })
    assert.throws(() => merge([first, next]), /overlap/)
  }
})

test('rejects invalid or conflicting samples even on a repeated timestamp', () => {
  const activity = detail(1, '2026-09-06T08:15:00Z')
  const time = { data: [0, 0, 1] }
  for (const offset of [NaN, Infinity, Number.MAX_VALUE, '1', null, -1]) {
    assert.throws(() => recording(activity, { time: { data: [0, offset] } }), /invalid sample time/)
  }
  for (const stream of [
    {
      latlng: {
        data: [
          [1, 2],
          [1, 3],
          [2, 3],
        ],
      },
    },
    { distance: { data: [0, 1, 2] } },
    { temp: { data: [1, 2, 2] } },
  ] as Streams[])
    assert.throws(() => recording(activity, { time, ...stream }), /different readings/)
  assert.throws(
    () => recording(activity, { time, cadence: { data: [1, NaN, 2] } }),
    /invalid sensor/,
  )
})

test('rejects repeated activities, overlapping times, inconsistent sports, invalid or partial streams', () => {
  const records = fixture()
  assert.throws(() => merge([records[0], records[0]]), /once/)
  const overlap = recording(detail(103, '2026-09-06T08:15:10Z'), streams)
  assert.throws(() => merge([records[0], overlap]), /overlap/)
  assert.throws(
    () =>
      recording(detail(103, '2026-09-06T08:15:10Z'), {
        ...streams,
        time: { data: [0, 5, 10], original_size: 10 },
      }),
    /incomplete/,
  )
  assert.throws(
    () =>
      recording(detail(103, '2026-09-06T08:15:10Z'), { ...streams, time: { data: [0, 0, 10] } }),
    /same time have different readings/,
  )
  assert.throws(
    () =>
      recording(detail(103, '2026-09-06T08:15:10Z'), {
        ...streams,
        latlng: {
          data: [
            [NaN, 0],
            [0, 0],
            [0, 0],
          ],
        },
      }),
    /invalid/,
  )
  assert.throws(
    () =>
      recording(detail(103, '2026-09-06T08:15:10Z'), {
        ...streams,
        distance: { data: [0, 10, 5] },
      }),
    /backwards/,
  )
  const other = { ...records[1], activity: { ...records[1].activity, sport_type: 'EBikeRide' } }
  assert.throws(() => merge([records[0], other]), /same sport/)
})

test('large selections budget distinct points and keep complementary simultaneous readings', () => {
  const record = recording(
    detail(1, '2026-09-06T08:15:00Z'),
    {
      time: { data: [0, 0, 1] },
      heartrate: { data: [120, null, 121] },
      cadence: { data: [null, 91, 92] },
    },
    2,
  )
  assert.equal(record.points[0].heartrate, 120)
  assert.equal(record.points[0].cadence, 91)
  assert.equal(record.combinedSamples, 1)
  assert.throws(
    () => recording(record.activity, { time: { data: [0, 1, 2] } }, 2),
    /recorded samples/,
  )
})
