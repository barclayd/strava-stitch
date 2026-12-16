import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ownerActivities, ownerActivity, ownerSegment } from './owner.ts'
import { withRuntime, type Runtime } from './runtime.ts'
import type { Account } from './store.ts'

test('private owner bridge reads only the configured athlete and exposes no credentials, GPS or streams', async () => {
  let account: Account | undefined = {
    id: 123,
    firstname: 'Test',
    scope: ['read', 'activity:read_all', 'activity:write'],
    access_token: 'private-access-token',
    refresh_token: 'private-refresh-token',
    expires_at: 2000000000,
    connectionId: '05f40f9b-96fc-436d-a68f-bf1ef6aee083',
  }
  const unexpected = (): never => {
    throw new Error('Unexpected runtime operation')
  }
  const context: Runtime = {
    config: {
      clientId: '262735',
      clientSecret: 'private-client-secret',
      origin: 'https://stravastitch.com',
      sessionSecret: 's'.repeat(40),
      encryptionKey: Buffer.alloc(32, 1),
      webhookToken: 'test',
      webhookSubscription: '',
    },
    store: {
      account: async (id: number) => (id === account?.id ? account : undefined),
      credentials: async () => account,
      saveAccount: unexpected,
      invalidateAccount: async () => {
        account = undefined
      },
      forgetAccount: unexpected,
      verifyDeauthorization: unexpected,
      newJob: unexpected,
      job: unexpected,
      jobs: unexpected,
      patchJob: unexpected,
      claimUpload: unexpected,
    },
    sessions: { read: unexpected, save: unexpected },
    analytics: { enabled: false, track: unexpected },
  }
  const run = <T>(action: () => Promise<T>) => withRuntime(context, action)
  const synthetic = (id: number, extra: Record<string, unknown> = {}) => ({
    id,
    athlete: { id: 123 },
    name: 'Synthetic',
    description: 'Synthetic description',
    start_date: '2026-10-17T09:00:00Z',
    start_date_local: '2026-10-17T10:00:00Z',
    sport_type: 'Ride',
    distance: 42000,
    moving_time: 6000,
    elapsed_time: 6300,
    total_elevation_gain: 400,
    average_speed: 7,
    gear_id: 'b1',
    trainer: false,
    commute: true,
    location_city: null,
    map: { summary_polyline: 'private-gps' },
    heartrate: [150, 151],
    average_heartrate: 141.5,
    max_heartrate: 170,
    average_watts: 180.4,
    device_watts: true,
    average_cadence: 'not a number',
    ...extra,
  })
  const original = globalThis.fetch
  let calls = 0
  let status = 200
  let body: unknown = [synthetic(1), synthetic(2, { sport_type: 'Run' })]
  globalThis.fetch = async (input, init) => {
    calls++
    const url = String(input)
    assert.match(
      url,
      /^https:\/\/www\.strava\.com\/api\/v3\/(?:activities\/[1-9]\d*|athlete\/activities\?per_page=30&page=[1-9]\d*&after=\d+&before=\d+)$/,
    )
    assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer private-access-token')
    if (status !== 200) return new Response('private upstream failure', { status })
    return Response.json(body)
  }
  try {
    assert.deepEqual(await run(() => ownerActivities(undefined, 0, 1)), {
      ok: false,
      error: 'NOT_CONFIGURED',
    })
    assert.deepEqual(await run(() => ownerActivities('456', 0, 1)), {
      ok: false,
      error: 'REAUTHORISATION_REQUIRED',
    })
    assert.deepEqual(await run(() => ownerActivities('123', 0, 0)), {
      ok: false,
      error: 'BAD_REQUEST',
    })
    assert.equal(calls, 0)

    const listed = await run(() => ownerActivities('123', 1700000000, 2))
    const text = JSON.stringify(listed)
    assert.doesNotMatch(text, /private-|token|"heartrate"|polyline|description/)
    assert.ok(listed.ok)
    assert.deepEqual(
      listed.value.map((a) => [a.id, a.sport_type, a.gear_id, a.commute, a.trainer]),
      [
        [1, 'Ride', 'b1', true, false],
        [2, 'Run', 'b1', true, false],
      ],
    )
    assert.equal(listed.value[0].start_date_local, '2026-10-17T10:00:00Z')
    // The summary's heart rate and power, with null for what's missing or not a number.
    assert.deepEqual(
      [
        listed.value[0].average_heartrate,
        listed.value[0].max_heartrate,
        listed.value[0].average_watts,
      ],
      [141.5, 170, 180.4],
    )
    assert.equal(listed.value[0].device_watts, true)
    assert.equal(listed.value[0].weighted_average_watts, null)
    assert.equal(listed.value[0].kilojoules, null)
    assert.equal(listed.value[0].average_cadence, null)

    body = synthetic(1)
    const one = await run(() => ownerActivity('123', 1))
    assert.ok(one.ok)
    assert.equal(one.value.description, 'Synthetic description')
    assert.doesNotMatch(JSON.stringify(one), /private-|polyline|"heartrate"/)

    body = [synthetic(3, { athlete: { id: 999 } })]
    assert.deepEqual(await run(() => ownerActivities('123', 0, 1)), {
      ok: false,
      error: 'UNAVAILABLE',
    })
    body = synthetic(4)
    assert.deepEqual(await run(() => ownerActivity('123', 5)), { ok: false, error: 'UNAVAILABLE' })

    status = 404
    assert.deepEqual(await run(() => ownerActivity('123', 1)), { ok: false, error: 'NOT_FOUND' })
    status = 429
    assert.deepEqual(await run(() => ownerActivities('123', 0, 1)), {
      ok: false,
      error: 'RATE_LIMITED',
    })
    status = 401
    assert.deepEqual(await run(() => ownerActivities('123', 0, 1)), {
      ok: false,
      error: 'REAUTHORISATION_REQUIRED',
    })
    assert.equal(account, undefined)
  } finally {
    globalThis.fetch = original
  }
})

test('private owner bridge needs activity access', async () => {
  const unexpected = (): never => {
    throw new Error('Unexpected runtime operation')
  }
  const context = {
    store: {
      account: async () => ({
        id: 123,
        firstname: 'Test',
        scope: ['read'],
        access_token: 'private-access-token',
        refresh_token: 'private-refresh-token',
        expires_at: 2000000000,
      }),
      credentials: unexpected,
    },
  } as unknown as Runtime
  assert.deepEqual(await withRuntime(context, () => ownerActivities('123', 0, 1)), {
    ok: false,
    error: 'PERMISSION_REQUIRED',
  })
})

test("private owner bridge reads public segments and their road, never a private one or anyone's efforts", async () => {
  let account: Account | undefined = {
    id: 123,
    firstname: 'Test',
    scope: ['read', 'activity:read_all'],
    access_token: 'private-access-token',
    refresh_token: 'private-refresh-token',
    expires_at: 2000000000,
  }
  const context = {
    store: {
      account: async (id: number) => (id === account?.id ? account : undefined),
      credentials: async () => account,
      invalidateAccount: async () => {
        account = undefined
      },
    },
  } as unknown as Runtime
  const run = <T>(action: () => Promise<T>) => withRuntime(context, action)
  const segment = (extra: Record<string, unknown> = {}) => ({
    id: 42,
    name: 'Synthetic climb',
    activity_type: 'Ride',
    distance: 2000,
    average_grade: 5.2,
    maximum_grade: 11,
    elevation_high: 300,
    elevation_low: 196,
    total_elevation_gain: 104,
    climb_category: 2,
    start_latlng: [51.5, -0.2],
    end_latlng: [51.51, -0.21],
    private: false,
    map: { polyline: 'segment-polyline' },
    athlete_segment_stats: { pr_elapsed_time: 600, effort_count: 3 },
    athlete_pr_effort: { elapsed_time: 600 },
    effort_count: 1000,
    ...extra,
  })
  let streams: unknown = {
    latlng: {
      data: [
        [51.5, -0.2],
        [51.505, -0.205],
        [51.51, -0.21],
      ],
    },
    distance: { data: [0, 1000, 2000] },
    altitude: { data: [196, 250, 300] },
  }
  let body: unknown = segment()
  let status = 200
  const urls: string[] = []
  const original = globalThis.fetch
  globalThis.fetch = async (input, init) => {
    const url = String(input)
    urls.push(url)
    assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer private-access-token')
    if (status !== 200) return new Response('private upstream failure', { status })
    if (url.endsWith('/segments/42')) return Response.json(body)
    assert.equal(
      url,
      'https://www.strava.com/api/v3/segments/42/streams?keys=latlng,distance,altitude&key_by_type=true',
    )
    return Response.json(streams)
  }
  try {
    assert.deepEqual(await run(() => ownerSegment('123', 0)), { ok: false, error: 'BAD_REQUEST' })
    assert.deepEqual(await run(() => ownerSegment('123', 1.5)), { ok: false, error: 'BAD_REQUEST' })
    assert.equal(urls.length, 0)

    const summary = await run(() => ownerSegment('123', 42))
    assert.ok(summary.ok)
    assert.equal(summary.value.streams, undefined)
    assert.deepEqual(
      [summary.value.distance, summary.value.climb_category, summary.value.start_latlng],
      [2000, 2, [51.5, -0.2]],
    )
    assert.doesNotMatch(JSON.stringify(summary), /private|polyline|effort|elapsed/)
    assert.equal(urls.length, 1)

    const road = await run(() => ownerSegment('123', 42, { streams: true }))
    assert.ok(road.ok)
    assert.deepEqual(road.value.streams, {
      distance: [0, 1000, 2000],
      altitude: [196, 250, 300],
      latlng: [
        [51.5, -0.2],
        [51.505, -0.205],
        [51.51, -0.21],
      ],
    })
    assert.equal(urls.length, 3)

    streams = { ...(streams as object), altitude: { data: [196, 250] } }
    assert.deepEqual(await run(() => ownerSegment('123', 42, { streams: true })), {
      ok: false,
      error: 'UNAVAILABLE',
    })

    body = segment({ private: true })
    assert.deepEqual(await run(() => ownerSegment('123', 42, { streams: true })), {
      ok: false,
      error: 'NOT_FOUND',
    })
    body = segment({ private: undefined })
    assert.deepEqual(await run(() => ownerSegment('123', 42)), { ok: false, error: 'NOT_FOUND' })
    body = segment({ id: 43 })
    assert.deepEqual(await run(() => ownerSegment('123', 42)), { ok: false, error: 'UNAVAILABLE' })

    status = 404
    assert.deepEqual(await run(() => ownerSegment('123', 42)), { ok: false, error: 'NOT_FOUND' })
    status = 429
    assert.deepEqual(await run(() => ownerSegment('123', 42)), { ok: false, error: 'RATE_LIMITED' })
    assert.deepEqual(await run(() => ownerSegment(undefined, 42)), {
      ok: false,
      error: 'NOT_CONFIGURED',
    })
  } finally {
    globalThis.fetch = original
  }
})
