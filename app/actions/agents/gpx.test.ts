import { test } from 'node:test'
import assert from 'node:assert/strict'
import { combineFiles, maxBytes } from './gpx.ts'
import { exampleRecords } from '../example.ts'
import { toGpx } from '../stitches/merge.ts'

const [a, b] = exampleRecords.map((record) => toGpx([record], 'Private name'))
const pair = (one = a, two = b) => [one, two].map((file) => new Blob([file]))
test('device GPX merge keeps points, segment boundaries and the gap, never input metadata', async () => {
  const result = await combineFiles(pair(b, a), 'Ride')
  assert.deepEqual(result.gaps, [{ seconds: 188, metres: 123 }])
  assert.equal(result.points, 280)
  assert.equal(result.distanceMetres, 26513)
  const text = await result.data.text()
  assert.equal(text.match(/<trkseg>/g)?.length, 2)
  assert.equal(text.match(/<trkpt /g)?.length, 280)
  assert.doesNotMatch(text, /Private name|<extensions>/)
  assert.deepEqual(
    [...text.matchAll(/<time>(.*?)<\/time>/g)].map((m) => Date.parse(m[1])),
    exampleRecords.flatMap((r) => r.points.map((p) => 1000 * p.time)),
  )
})
test('merging local tracks preserves internal segments and milliseconds', async () => {
  const modified = a
    .replace(/(<\/trkpt>\s*<trkpt [^>]*>.*?<\/trkpt>)/, '$1</trkseg><trkseg>')
    .replace('08:15:00Z', '08:15:00.123Z')
  const result = await combineFiles(pair(modified), 'Ride')
  assert.equal(result.segments, 3)
  const text = await result.data.text()
  assert.match(text, /08:15:00.123Z/)
  assert.equal(text.match(/<trkseg>/g)?.length, 3)
})
test('invalid, oversized, overlapping or mismatched tracks cannot produce a partial file', async () => {
  for (const invalid of [
    b,
    '<gpx/>',
    '<gpx><trk>',
    a.replace(/lat="[^"]+"/, 'lat="91"'),
    a.replace(/<time>.*?<\/time>/, ''),
    a.replace('08:15:00Z', '09:15:00Z'),
    a.replace('2026-09-06', '2026-02-30'),
    a.replace('<gpx ', '<!DOCTYPE gpx><gpx '),
    a.replace('cycling', 'running'),
  ]) {
    await assert.rejects(combineFiles(pair(invalid), 'Ride'))
  }
  await assert.rejects(combineFiles(pair().slice(0, 1), 'Ride'), /two to eight/)
  await assert.rejects(combineFiles(Array(9).fill(new Blob([a])), 'Ride'), /two to eight/)
  await assert.rejects(
    combineFiles([new Blob([a]), new Blob([new Uint8Array(maxBytes)])], 'Ride'),
    /24 MB/,
  )
})
