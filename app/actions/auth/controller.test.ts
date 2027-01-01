import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRouter, type RouterTypes } from 'remix/router'
import { createSession, Session } from 'remix/session'
import { render } from 'remix/middleware/render'
import { formData } from 'remix/middleware/form-data'
import controller from './controller.tsx'
import { routes } from '../../routes.ts'
import { createAnalytics } from '../../data/analytics.ts'
import { withRuntime, type Runtime } from '../../data/runtime.ts'
import type { Account } from '../../data/store.ts'
import type { ConnectionFailureReason } from '../../analytics.ts'

const origin = 'https://stitch.test'
const state = 'a'.repeat(64)
const tokenResponse = {
  access_token: 'test-private-access',
  refresh_token: 'test-private-refresh',
  expires_at: 1900000000,
  athlete: { id: 123, firstname: 'Private tester' },
  scope: 'read,activity:read_all',
}

function fixture(headers: Record<string, string> = {}) {
  const session = createSession()
  session.set('oauth', { state, expires: Date.now() + 60000, source: 'header' })
  const points: AnalyticsEngineDataPoint[] = []
  const saved: Account[] = []
  const store = {
    async saveAccount(account: Account) {
      saved.push(account)
      return 'test-connection'
    },
  }
  const router = createRouter<RouterTypes['context']>({
    middleware: [
      render(),
      formData(),
      (context, next) => {
        context.set(Session, session)
        return next()
      },
    ],
  })
  router.map(routes.auth, controller)
  const send = async (req: Request) => {
    return withRuntime(
      {
        config: {
          origin,
          clientId: '123',
          clientSecret: 'test-private-client-secret',
        } as Runtime['config'],
        store: store as Runtime['store'],
        sessions: {} as Runtime['sessions'],
        analytics: createAnalytics(
          {
            ANALYTICS_ENABLED: 'true',
            FUNNEL: {
              writeDataPoint: (point) => {
                if (point) points.push(point)
              },
            },
          },
          req,
        ),
      },
      () => router.fetch(req),
    )
  }
  const request = (params: Record<string, string> = { state, code: 'test-private-code' }) =>
    send(
      new Request(origin + routes.auth.callback.href() + '?' + new URLSearchParams(params), {
        headers,
      }),
    )
  const connect = (videoPlayed?: string) => {
    const body = new URLSearchParams({ source: 'header' })
    if (videoPlayed) body.set('videoPlayed', videoPlayed)
    return send(new Request(origin + routes.auth.connect.href(), { method: 'POST', body, headers }))
  }
  return { request, connect, points, session, store, saved }
}

test('a play flag counts only a confirmed connection and preserves its original placement', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json(tokenResponse))
  for (const flag of [undefined, 'other', '1']) {
    const f = fixture()
    const start = await f.connect(flag)
    assert.equal(start.status, 303)
    const state = new URL(start.headers.get('location')!).searchParams.get('state')!
    assert.equal(f.points.length, 1)
    assert.equal((await f.request({ state, code: 'test-private-code' })).status, 303)
    assert.equal(f.session.get('oauth'), undefined)
    assert.deepEqual(
      f.points.map((p) => p.blobs?.slice(0, 3)),
      [
        ['strava_connect_started', 'home', 'header'],
        ['strava_connected', 'workspace', 'header'],
        ...(flag === '1' ? [['strava_connected_after_video', 'workspace', 'header']] : []),
        ['strava_write_missing', 'workspace', 'header'],
      ],
    )
  }
  const cancelled = fixture()
  const start = await cancelled.connect('1')
  const state = new URL(start.headers.get('location')!).searchParams.get('state')!
  await cancelled.request({ state, error: 'access_denied' })
  assert.deepEqual(
    cancelled.points.map((p) => p.blobs?.[0]),
    ['strava_connect_started', 'strava_connect_cancelled'],
  )
  assert.equal(cancelled.session.get('oauth'), undefined)

  const excluded = fixture({ DNT: '1' })
  await excluded.connect('1')
  assert.ok(!Object.hasOwn(excluded.session.get('oauth') as object, 'videoPlayed'))
  assert.deepEqual(excluded.points, [])
})

test('OAuth callback records actionable reasons without private response or request data', async (t) => {
  const cases: [ConnectionFailureReason, () => Response | Promise<Response>][] = [
    ['token_exchange_rejected', () => new Response('private response', { status: 400 })],
    ['strava_rate_limit', () => new Response('private response', { status: 429 })],
    ['strava_unavailable', () => new Response('private response', { status: 503 })],
    [
      'token_exchange_timeout',
      () => {
        throw new DOMException('private request', 'TimeoutError')
      },
    ],
    [
      'token_exchange_failed',
      () => {
        throw new TypeError('private network details')
      },
    ],
    ['token_exchange_failed', () => new Response('malformed private response')],
    ['token_exchange_failed', () => Response.json({ ...tokenResponse, access_token: null })],
    ['invalid_athlete', () => Response.json({ ...tokenResponse, athlete: null })],
    ['missing_activity_permission', () => Response.json({ ...tokenResponse, scope: 'read' })],
  ]
  for (const [reason, response] of cases) {
    await t.test(reason, async (t) => {
      const f = fixture()
      t.mock.method(globalThis, 'fetch', async (input: Parameters<typeof globalThis.fetch>[0]) => {
        assert.equal(String(input), 'https://www.strava.com/oauth/token')
        return response()
      })
      const result = await f.request()
      assert.equal(result.status, 303)
      assert.equal(result.headers.get('location'), '/')
      assert.equal(f.session.get('oauth'), undefined)
      assert.equal(f.session.get('athleteId'), undefined)
      assert.deepEqual(f.saved, [])
      assert.deepEqual(f.points, [
        {
          indexes: ['strava_connect_failed'],
          blobs: ['strava_connect_failed', 'home', 'header', 'v1', reason, 'unknown'],
          doubles: [1],
        },
      ])
    })
  }
})

test('account and session failures keep their stage; successful callbacks still rotate the session', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json(tokenResponse))
  const storageFailure = fixture()
  t.mock.method(storageFailure.store, 'saveAccount', async () => {
    throw new DOMException('private storage details', 'TimeoutError')
  })
  assert.equal((await storageFailure.request()).status, 303)
  assert.equal(storageFailure.points[0].blobs?.[4], 'save_failed')
  assert.equal(storageFailure.session.get('athleteId'), undefined)

  const sessionFailure = fixture()
  t.mock.method(sessionFailure.session, 'regenerateId', () => {
    throw new Error('private session details')
  })
  assert.equal((await sessionFailure.request()).status, 303)
  assert.equal(sessionFailure.points[0].blobs?.[4], 'session_failed')
  assert.equal(sessionFailure.session.get('athleteId'), undefined)

  for (const source of ['header', 'guide_intro']) {
    const success = fixture({ 'Sec-CH-UA-Mobile': '?1' })
    success.session.set('oauth', { state, expires: Date.now() + 60000, source })
    const oldId = success.session.id
    assert.equal((await success.request()).status, 303)
    assert.notEqual(success.session.id, oldId)
    assert.equal(success.session.get('athleteId'), tokenResponse.athlete.id)
    assert.equal(success.saved.length, 1)
    assert.equal(success.points[1].blobs?.[0], 'strava_write_missing')
    assert.deepEqual(success.points[0].blobs, [
      'strava_connected',
      'workspace',
      source,
      'v1',
      '',
      'mobile',
    ])
  }
})

test('invalid OAuth state and cancellations never acquire failure reasons or exchange tokens', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('Unexpected exchange')
  })
  const missing = fixture()
  assert.equal((await missing.request({ state })).status, 400)
  assert.deepEqual(missing.points[0].blobs, [
    'strava_connect_failed',
    'home',
    'header',
    'v1',
    'missing_code',
    'unknown',
  ])
  assert.equal((await missing.request({ state })).status, 400)
  assert.equal(missing.points[1].blobs?.[0], 'oauth_missing_session')

  for (const invalid of ['wrong', 'b'.repeat(64)]) {
    const f = fixture()
    assert.equal((await f.request({ state: invalid, code: 'private' })).status, 400)
    assert.equal(f.points[0].blobs?.[0], 'oauth_invalid_state')
  }
  const expired = fixture()
  expired.session.set('oauth', { state, expires: Date.now() - 1000, source: 'header' })
  assert.equal((await expired.request()).status, 400)
  assert.equal(expired.points[0].blobs?.[0], 'oauth_expired')

  const cancelled = fixture()
  assert.equal((await cancelled.request({ state, error: 'access_denied' })).status, 303)
  assert.deepEqual(cancelled.points[0].blobs, [
    'strava_connect_cancelled',
    'home',
    'header',
    'v1',
    '',
    'unknown',
  ])
  assert.equal(fetch.mock.callCount(), 0)
})

test('OAuth callback failures honour browser exclusions, DNT and GPC', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ ...tokenResponse, scope: 'read' }))
  const privacyHeaders: Record<string, string>[] = [
    { Cookie: 'stitch_analytics_opt_out=1' },
    { DNT: '1' },
    { 'Sec-GPC': '1' },
  ]
  for (const headers of privacyHeaders) {
    const f = fixture(headers)
    assert.equal((await f.request()).status, 303)
    assert.deepEqual(f.points, [])
  }
})

test('a stale callback preserves the newest request and replay cannot connect twice', async (t) => {
  const exchange = t.mock.method(globalThis, 'fetch', async () => Response.json(tokenResponse))
  const f = fixture()
  const newer = {
    state,
    expires: Date.now() + 60000,
    source: 'header',
    returnTo: '/stitches/' + 'a'.repeat(36),
  }
  f.session.set('oauth', newer)
  for (const invalid of ['b'.repeat(64), 'bad', '']) {
    const stale = await f.request({ state: invalid, code: 'test-private-code' })
    assert.equal(stale.status, 400)
    const body = await stale.text()
    assert.match(body, /most recent Strava tab/)
    assert.doesNotMatch(body, /test-private-code|<form|state=|<script/)
    assert.deepEqual(f.session.get('oauth'), newer)
  }
  assert.equal(exchange.mock.callCount(), 0)
  const fresh = await f.request()
  assert.equal(fresh.status, 303)
  assert.equal(fresh.headers.get('location'), newer.returnTo)
  assert.equal(f.session.get('oauth'), undefined)
  const replay = await f.request()
  assert.equal(replay.status, 400)
  assert.match(await replay.text(), /Your Activities →/)
  assert.equal(f.points.at(-1)?.blobs?.[4], 'already_connected')
  assert.equal(exchange.mock.callCount(), 1)
  assert.equal(f.saved.length, 1)
})

test('missing sessions offer a fresh CSRF-protected connection without echoing callback data', async () => {
  for (const cookie of ['', 'other=test; stitch_session=private-cookie']) {
    const f = fixture({ Cookie: cookie })
    f.session.unset('oauth')
    const res = await f.request()
    assert.equal(res.status, 400)
    const html = await res.text()
    assert.match(html, /same browser/)
    assert.match(html, /<form data-rmx-document method="post" action="\/auth\/strava">/)
    assert.match(html, /name="_csrf" value="[a-f0-9]{64}"/)
    assert.match(html, /name="source" value="reconnect"/)
    assert.doesNotMatch(
      html + JSON.stringify(f.points),
      /test-private-code|private-cookie|state=|<script|stitch-analytics/,
    )
    assert.equal(f.points[0].blobs?.[4], cookie ? 'no_pending_request' : 'no_cookie')
    await f.request({})
    assert.equal(f.points[1].blobs?.[4], 'malformed_callback')
  }
  const expired = fixture()
  expired.session.set('oauth', { state, expires: Date.now() })
  assert.match(await (await expired.request()).text(), /request expired/)
  assert.equal(expired.session.get('oauth'), undefined)
})
