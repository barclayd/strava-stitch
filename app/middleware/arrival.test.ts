import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSession } from 'remix/session'
import { createAnalytics } from '../data/analytics.ts'
import { withRuntime, type Runtime } from '../data/runtime.ts'
import { publicOrigin, publicPages } from '../seo.ts'
import { assistantSource, channelFor, recordArrival } from './arrival.ts'

test('external hosts and fixed campaign names collapse to broad sources', () => {
  for (const [host, channel] of [
    ['', 'direct'],
    ['www.google.co.uk', 'google'],
    ['gemini.google.com', 'ai'],
    ['chatgpt.com', 'ai'],
    ['www.youtube.com', 'youtube'],
    ['youtu.be', 'youtube'],
    ['google.com.evil.test', 'other'],
    ['notyoutube.com', 'other'],
  ]) {
    const req = new Request(publicOrigin, {
      headers: host ? { Referer: 'https://' + host + '/private?query=private' } : {},
    })
    assert.equal(channelFor(req), channel)
  }
  assert.equal(channelFor(new Request(publicOrigin + '?utm_source=chatgpt.com')), 'ai')
  assert.equal(channelFor(new Request(publicOrigin + '?utm_source=private')), 'direct')
})

test('attribution follows OAuth rotation, uses only known guides and expires or clears on opt-out', (t) => {
  const session = createSession()
  const points: AnalyticsEngineDataPoint[] = []
  const record = (path: string, headers: Record<string, string> = {}) => {
    const req = new Request(publicOrigin + path, { headers })
    const analytics = createAnalytics(
      {
        ANALYTICS_ENABLED: 'true',
        FUNNEL: {
          writeDataPoint(point) {
            if (point) points.push(point)
          },
        },
      },
      req,
    )
    withRuntime({ analytics } as Runtime, () => recordArrival(session, req))
    return analytics.attribution
  }
  const now = Date.now()
  t.mock.method(Date, 'now', () => now)
  assert.deepEqual(
    record(publicPages.guide.path + '?private', { Referer: 'https://google.co.uk/private' }),
    { channel: 'google', guide: 'guide' },
  )
  session.regenerateId(true)
  assert.deepEqual(
    record('/auth/strava/callback?code=private', { Referer: 'https://strava.com' }),
    { channel: 'google', guide: 'guide' },
  )
  record(publicPages.rideGuide.path)
  assert.deepEqual(record('/stitches'), { channel: 'google', guide: 'rideGuide' })
  assert.equal(points.length, 1)
  assert.doesNotMatch(JSON.stringify([session.data, points]), /private|https|strava.com/)
  t.mock.method(Date, 'now', () => now + 1800000)
  assert.equal(record('/auth/strava/callback'), undefined)
  assert.equal(record('/')?.channel, 'direct')
  assert.equal(record('/', { DNT: '1' }), undefined)
  assert.equal(session.get('arrival'), undefined)
  assert.equal(record('/', { 'Sec-GPC': '1' }), undefined)
  assert.equal(record('/', { Cookie: 'stitch_analytics_opt_out=1' }), undefined)
  assert.equal(points.length, 2)
})

test('only known AI referral labels are retained', () => {
  const source = (host: string) =>
    assistantSource(
      new Request(publicOrigin, { headers: { Referer: 'https://' + host + '/private' } }),
    )
  assert.equal(source('chatgpt.com'), 'chatgpt')
  assert.equal(source('gemini.google.com'), 'gemini')
  assert.equal(source('claude.ai.example.com'), undefined)
  assert.equal(assistantSource(new Request(publicOrigin + '/?utm_source=codex')), 'codex')
  assert.equal(assistantSource(new Request(publicOrigin + '/?utm_source=private')), undefined)
})
