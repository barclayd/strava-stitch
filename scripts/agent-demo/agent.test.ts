import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { call, connect, startDemo } from './client.ts'
import { Preview } from './preview.ts'
import { samples, mergeSamples } from './fixtures.ts'
import { exampleRecords } from '../../app/actions/example.ts'
import { timestamp } from '../../app/actions/stitches/merge.ts'

async function review(url: string) {
  const page = await fetch(url)
  assert.equal(page.status, 200)
  assert.equal(page.headers.get('cache-control'), 'no-store')
  assert.equal(page.headers.get('referrer-policy'), 'same-origin')
  const html = await page.text()
  assert.match(html, /Approve simulated upload/)
  assert.match(html, /3 min 8 sec pause/)
  const token = html.match(/name="csrf" value="([^"]+)"/)![1]
  return (decision: string, csrf = token, origin = new URL(url).origin) =>
    fetch(url, {
      method: 'POST',
      redirect: 'manual',
      headers: { Origin: origin, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ decision, csrf }),
    })
}

test('two stdio MCPs merge the samples, wait for browser approval and deliver one intact GPX', async (t) => {
  const source = await connect('source')
  t.after(() => source.close())
  const stitch = await connect('stitch')
  t.after(() => stitch.close())
  assert.deepEqual((await source.listTools()).tools.map((x) => x.name).sort(), [
    'get_activity_streams',
    'list_activities',
  ])
  assert.deepEqual((await stitch.listTools()).tools.map((x) => x.name).sort(), [
    'merge_status',
    'preview_merge',
    'simulate_upload',
  ])
  await assert.rejects(call(source, 'get_activity_streams', { id: 999 }))
  const preview = await startDemo(source, stitch)
  const { previewId, reviewUrl } = preview
  assert.equal(new URL(reviewUrl).hostname, '127.0.0.1')
  assert.equal(preview.distanceMetres, 26513)
  assert.equal(preview.points, 280)
  assert.equal(preview.gapSeconds, 188)
  assert.equal(preview.gapMetres, 123)
  const upload = () => call(stitch, 'simulate_upload', { previewId })
  const status = () => call(stitch, 'merge_status', { previewId })
  const download = () => fetch(reviewUrl + '/ride.gpx')
  await assert.rejects(call(stitch, 'merge_status', { previewId: randomUUID() }))
  await assert.rejects(upload())
  assert.equal((await download()).status, 403)
  const decide = await review(reviewUrl)
  assert.equal((await decide('approve', 'wrong')).status, 403)
  assert.equal((await decide('approve', undefined, 'https://example.org')).status, 403)
  assert.equal((await decide('other')).status, 403)
  assert.equal((await status()).phase, 'review')
  assert.equal((await decide('approve')).status, 303)
  assert.equal((await decide('cancel')).status, 409)
  assert.equal((await status()).phase, 'approved')
  assert.equal((await download()).status, 403)
  const [a, b] = await Promise.all([upload(), upload()])
  assert.equal(a.phase, 'simulated')
  assert.deepEqual(a, b)
  assert.deepEqual(a, await upload())
  assert.deepEqual(a, await status())
  const response = await download()
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('content-type'), 'application/gpx+xml')
  const data = await response.text()
  assert.equal(a.bytes, Buffer.byteLength(data))
  assert.equal(a.sha256, createHash('sha256').update(data).digest('hex'))
  const segments = [...data.matchAll(/<trkseg>(.*?)<\/trkseg>/gs)]
  assert.equal(segments.length, 2)
  for (const [i, segment] of segments.entries()) {
    const points = [
      ...segment[1].matchAll(
        /<trkpt lat="([^"]+)" lon="([^"]+)"><ele>([^<]+)<\/ele><time>([^<]+)<\/time>/g,
      ),
    ]
    assert.deepEqual(
      points.map((p) => p.slice(1)),
      exampleRecords[i].points.map((p) => [
        String(p.lat),
        String(p.lon),
        String(p.altitude),
        timestamp(p.time),
      ]),
    )
  }
})

test('chat mode returns a summary without streams and respects cancellation', async (t) => {
  const stitch = await connect('stitch')
  t.after(() => stitch.close())
  const p = await call(stitch, 'preview_merge')
  assert.equal(p.phase, 'review')
  assert.doesNotMatch(JSON.stringify(p), /latlng|streams|csrf|altitude/)
  const decide = await review(String(p.reviewUrl))
  assert.equal((await decide('cancel')).status, 303)
  const key = { previewId: p.previewId }
  assert.equal((await call(stitch, 'merge_status', key)).phase, 'cancelled')
  await assert.rejects(call(stitch, 'simulate_upload', key))
  assert.equal((await decide('approve')).status, 409)
  assert.equal((await fetch(p.reviewUrl + '/ride.gpx')).status, 403)
  const next = await call(stitch, 'preview_merge')
  assert.notEqual(next.previewId, p.previewId)
  assert.equal(next.phase, 'review')
  assert.equal((await fetch(String(p.reviewUrl))).status, 404)
  await assert.rejects(call(stitch, 'simulate_upload', key))
})

test('only the exact synthetic pair can enter a preview, even with extra MCP arguments', async (t) => {
  const stitch = await connect('stitch')
  t.after(() => stitch.close())
  const [one, two] = samples.map((s) => s.stream)
  for (const args of [
    { streams: [one, one] },
    { streams: [one, two + ' '] },
    { streams: [one] },
    { streams: [one, two], approved: true },
  ])
    await assert.rejects(call(stitch, 'preview_merge', args))
  const p = await call(stitch, 'preview_merge', { streams: [two, one] })
  assert.equal(p.gapSeconds, 188)
  assert.equal(p.phase, 'review')
})

test('expiry closes an approved preview before any upload', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() })
  const preview = new Preview(mergeSamples(samples.map((s) => s.stream)))
  assert.ok(preview.decide('approve'))
  t.mock.timers.tick(600000)
  assert.equal(preview.phase, 'expired')
  assert.equal(preview.decide('approve'), false)
  await assert.rejects(preview.simulateUpload())
  assert.equal(preview.download, undefined)
})
