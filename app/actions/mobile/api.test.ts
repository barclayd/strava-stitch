import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createTestHarness } from 'wrangler'
import { examplePreview, exampleMerge } from '../example.ts'
import { previewDetails } from './api.ts'
import type { Account } from '../../data/store.ts'

const harness = createTestHarness({
  workers: [
    {
      configPath: './wrangler.jsonc',
      secrets: {
        STRAVA_CLIENT_SECRET: 'test',
        SESSION_SECRET: Buffer.from(randomBytes(40)).toString('hex'),
        TOKEN_ENCRYPTION_KEY: Buffer.from(randomBytes(32)).toString('base64'),
        STRAVA_WEBHOOK_VERIFY_TOKEN: 'test',
      },
      vars: {
        STRAVA_CLIENT_ID: '123',
        STRAVA_WEBHOOK_SUBSCRIPTION_ID: '99',
        ANALYTICS_ENABLED: 'true',
      },
    },
  ],
})
const worker = harness.getWorker<Env>()
await harness.listen()
const env = await worker.getEnv()
const origin = 'http://localhost:44100',
  base = origin + '/mobile/v1'
const original = globalThis.fetch
let bikeAccess = false
let owner = 43,
  write = true,
  removed = false,
  uploads = 0,
  exchanges = 0
const detail = (id: number, athlete: number) => ({
  id,
  athlete: { id: athlete },
  name: 'Recording ' + id,
  sport_type: 'Ride',
  distance: 120,
  moving_time: 10,
  elapsed_time: 10,
  total_elevation_gain: 7,
  total_photo_count: athlete === 84 && id === 101 ? 1 : 0,
  start_date: id === 101 ? '2026-09-03T10:00:00Z' : '2026-09-03T10:01:00Z',
})
globalThis.fetch = async (input, init) => {
  const url = new URL(String(input))
  if (url.hostname === 'dgtzuqphqg23d.cloudfront.net') {
    assert.equal(new Headers(init?.headers).get('Authorization'), null)
    return new Response('synthetic-image', { headers: { 'Content-Type': 'image/jpeg' } })
  }
  if (url.hostname !== 'www.strava.com') return original(input, init)
  if (url.pathname === '/oauth/token') {
    exchanges++
    return Response.json({
      athlete: { id: owner, firstname: 'Sam' },
      scope:
        'read,activity:read_all' +
        (write ? ',activity:write' : '') +
        (bikeAccess ? ',profile:read_all' : ''),
      access_token: 'private-access-' + owner,
      refresh_token: 'private-refresh',
      expires_at: Date.now() / 1000 + 3600,
    })
  }
  const caller = Number(new Headers(init?.headers).get('Authorization')?.split('-').at(-1))
  if (url.pathname === '/api/v3/athlete')
    return Response.json({
      id: caller,
      bikes: [
        { id: 'b900', name: 'Road bike' },
        { id: 'b901', name: 'Gravel bike' },
      ],
      weight: 77,
    })
  if (url.pathname === '/api/v3/athlete/activities')
    return Response.json(
      url.searchParams.get('page') === '2'
        ? [
            { ...detail(103, caller), start_date: null, moving_time: null },
            { ...detail(104, caller), id: null },
            detail(105, caller),
          ]
        : [detail(102, caller), detail(101, caller)],
    )
  if (url.pathname.endsWith('/101/photos'))
    return Response.json([
      { activity_id: 101, id: 4, urls: { 2048: 'https://dgtzuqphqg23d.cloudfront.net/test.jpg' } },
    ])
  if (caller === 84 && url.pathname.endsWith('/streams'))
    return Response.json({
      time: { data: [0, 5, 10] },
      distance: { data: [0, 60, 120] },
      heartrate: { data: [96, 104, 103] },
    })
  if (url.pathname.endsWith('/streams'))
    return Response.json({
      time: { data: [0, 5, 10] },
      latlng: {
        data: [
          [51, 0],
          [51.001, 0],
          [51.002, 0],
        ],
      },
      distance: { data: [0, 60, 120] },
    })
  if (url.pathname === '/api/v3/uploads' && init?.method === 'POST') {
    uploads++
    return Response.json({ id: 987 })
  }
  if (url.pathname === '/api/v3/uploads/987') return Response.json({ id: 987, activity_id: 234 })
  const match = url.pathname.match(/\/activities\/(\d+)$/)
  if (match)
    return removed
      ? new Response(null, { status: 404 })
      : Response.json(detail(Number(match[1]), caller))
  throw new Error('Unexpected Strava call.')
}
after(async () => {
  globalThis.fetch = original
  await harness.close()
})

const nonce = () => Buffer.from(randomBytes(32)).toString('base64url')
function request(
  path: string,
  token?: string,
  body?: unknown,
  platform = 'ios',
  headers: Record<string, string> = {},
) {
  return worker.fetch(base + path, {
    redirect: 'manual',
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      'X-Stitch-Platform': platform,
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
}
async function start(platform = 'ios', analytics = '0') {
  const verifier = nonce(),
    state = nonce(),
    challenge = createHash('sha256').update(verifier).digest('base64url')
  const res = await worker.fetch(
    base +
      '/authorize?' +
      new URLSearchParams({ platform, analytics, challenge, state, source: 'header' }),
    { redirect: 'manual' },
  )
  assert.equal(res.status, 303)
  const Cookie = res.headers.getSetCookie()[0].split(';')[0]
  const location = new URL(res.headers.get('Location')!)
  assert.doesNotMatch(location.searchParams.get('scope')!, /profile/)
  assert.equal(location.origin, 'https://www.strava.com')
  assert.equal(location.searchParams.get('approval_prompt'), 'auto')
  assert.equal(location.searchParams.get('redirect_uri'), base + '/callback')
  const csrf = location.searchParams.get('state')!
  assert.notEqual(csrf, state)
  return { state, verifier, csrf, Cookie }
}
async function handoff(platform = 'ios', analytics = '0') {
  const { state, verifier, csrf, Cookie } = await start(platform, analytics)
  const result = await worker.fetch(base + '/callback?state=' + csrf + '&code=synthetic', {
    headers: { Cookie },
    redirect: 'manual',
  })
  assert.equal(result.status, 303)
  const target = new URL(result.headers.get('location')!)
  assert.equal(target.protocol, 'com.barksoft.stitch:')
  assert.equal(target.host, 'auth')
  assert.equal(target.pathname, '/callback')
  assert.deepEqual([...target.searchParams.keys()].sort(), ['code', 'state'])
  assert.equal(target.searchParams.get('state'), state)
  assert.doesNotMatch(target.href, /private|synthetic/)
  return { code: target.searchParams.get('code')!, verifier }
}
async function login(platform = 'ios', analytics = '0') {
  const payload = await handoff(platform, analytics)
  const res = await request('/token', undefined, payload, platform)
  assert.equal(res.status, 200)
  const body = (await res.json()) as { token: string; expires: number }
  assert.ok(Math.abs(body.expires - Date.now() - 90 * 86400000) < 60_000)
  assert.equal(res.headers.has('X-Stitch-Session-Expires'), false)
  assert.equal(body.token.length, 43)
  return body.token
}
test('only successful authenticated calls on the correct platform extend a mobile session', async () => {
  for (const platform of ['ios', 'android']) {
    const token = await login(platform)
    const name = 'mobile:session:' + createHash('sha256').update(token).digest('base64url')
    const sql = await harness.getWorker().getDurableObjectStorage('SESSIONS', { name })
    const encryptedGrant = async () => (await sql.exec('SELECT payload FROM session'))[0].payload
    const before = await encryptedGrant()
    const near = Date.now() + 60_000
    await sql.exec('UPDATE session SET expires=' + near)
    const header = 'X-Stitch-Session-Expires'
    const wrong = await request(
      '/workspace',
      token,
      undefined,
      platform === 'ios' ? 'android' : 'ios',
    )
    assert.equal(wrong.status, 401)
    assert.ok(!wrong.headers.has(header))
    const bad = await request('/workspace?page=0', token, undefined, platform)
    assert.equal(bad.status, 400)
    assert.ok(!bad.headers.has(header))
    assert.equal((await sql.exec('SELECT expires FROM session'))[0].expires, near)
    const response = await request('/workspace', token, undefined, platform, { DNT: '1' })
    assert.equal(response.status, 200)
    const expires = Number(response.headers.get(header))
    assert.ok(Math.abs(expires - Date.now() - 90 * 86400000) < 60_000)
    assert.equal((await sql.exec('SELECT expires FROM session'))[0].expires, expires)
    assert.equal(await encryptedGrant(), before)
    await sql.exec('UPDATE session SET expires=0')
    assert.equal((await request('/workspace', token, undefined, platform)).status, 401)
  }
})

test('mobile auth requires the original browser, Strava authorisation, matching platform and single-use PKCE proof', async () => {
  const bad = await worker.fetch(base + '/authorize?platform=ios&state=bad', { redirect: 'manual' })
  assert.equal(bad.status, 400)
  const { csrf, Cookie, state } = await start()
  const before = exchanges
  const missing = await worker.fetch(base + '/callback?state=' + csrf + '&code=no', {
    redirect: 'manual',
  })
  assert.equal(missing.status, 400)
  const invalid = await worker.fetch(base + '/callback?state=' + nonce() + '&code=no', {
    headers: { Cookie },
    redirect: 'manual',
  })
  assert.equal(invalid.status, 400)
  const cancelled = await worker.fetch(base + '/callback?state=' + csrf + '&error=access_denied', {
    headers: { Cookie },
    redirect: 'manual',
  })
  assert.equal(
    cancelled.headers.get('Location'),
    'com.barksoft.stitch://auth/callback?state=' + state + '&error=cancelled',
  )
  assert.equal(exchanges, before)
  const payload = await handoff('android')
  assert.equal((await request('/token', undefined, payload)).status, 401)
  assert.equal(
    (await request('/token', undefined, { ...payload, verifier: nonce() }, 'android')).status,
    401,
  )
  const results = await Promise.all([
    request('/token', undefined, payload, 'android'),
    request('/token', undefined, payload, 'android'),
  ])
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 401])
  const res = results.find((r) => r.ok)!
  assert.match(res.headers.get('cache-control')!, /no-store/)
  assert.equal(res.headers.get('Set-Cookie'), null)
  const { token } = (await res.json()) as { token: string }
  assert.equal((await request('/workspace', token)).status, 401)
  assert.equal((await request('/workspace', token, undefined, 'android')).status, 200)
  assert.equal((await request('/workspace', token, undefined, 'android', { Cookie })).status, 403)
  assert.equal(
    (await request('/workspace', token, undefined, 'android', { Origin: origin })).status,
    403,
  )
  const logout = await request('/logout', token, {}, 'android')
  assert.equal(logout.status, 200)
  assert.ok(!logout.headers.has('X-Stitch-Session-Expires'))
  assert.equal((await request('/workspace', token, undefined, 'android')).status, 401)
})
test('both apps use the existing preview, backup, explicit removal checks and a single upload claim', async () => {
  owner = 71
  const token = await login('ios', '1')
  const workspace = await request('/workspace?page=1', token)
  assert.equal(workspace.status, 200)
  const summary = await workspace.text()
  assert.doesNotMatch(summary, /private|athleteId|access_token|connectionId|refresh_token/)
  assert.equal(JSON.parse(summary).activities.length, 2)
  const next = (await (await request('/workspace?page=2', token)).json()) as {
    activities: { id: number; unavailable?: string; startUtc: string; moving: number }[]
  }
  assert.deepEqual(
    next.activities.map((r) => r.id),
    [103, 105],
  )
  assert.equal(next.activities[0].unavailable, 'Incomplete recording details.')
  assert.equal(next.activities[0].startUtc, '')
  assert.equal(next.activities[0].moving, 0)
  assert.equal(next.activities[1].unavailable, undefined)
  assert.equal((await request('/previews', token, { activities: ['101', '101'] })).status, 400)
  const created = await request('/previews', token, { activities: ['102', '101'] })
  assert.equal(created.status, 201)
  const record = await created.text()
  assert.doesNotMatch(
    record,
    /private|athleteId|metrics|uploadId|connectionId|owner|gear_id|photo.url/,
  )
  const preview = JSON.parse(record)
  assert.equal(preview.activities[0].id, 101)
  assert.equal(preview.joins[0].seconds, 50)
  assert.equal(preview.format, 'gpx')
  const path = '/previews/' + preview.id
  assert.deepEqual(await (await request(path, token)).json(), preview)
  const saved = await env.ATHLETES.getByName('71').job(preview.id, 71)
  assert.equal(saved?.metrics?.platform, 'ios')
  assert.equal(
    (await request(path + '/backup', token)).headers.get('Content-Type'),
    'application/zip',
  )
  assert.match(await (await request(path + '/download', token)).text(), /<gpx/)
  assert.deepEqual(await (await request(path + '/photos', token)).json(), {
    expected: 0,
    complete: true,
    items: [],
  })
  assert.equal((await request(path + '/photos/private', token)).status, 404)
  owner = 72
  const other = await login('android')
  for (const suffix of ['', '/status', '/backup', '/download', '/photos'])
    assert.equal((await request(path + suffix, other, undefined, 'android')).status, 404)
  const form = { title: 'Together', description: 'Demo', confirm: 'upload', gaps: 'reviewed' }
  const upload = path + '/upload'
  assert.equal((await request(upload, other, form, 'android')).status, 404)
  assert.equal((await request(upload, token, { ...form, confirm: false })).status, 400)
  assert.equal((await request(upload, token, form)).status, 200)
  assert.equal(
    (
      (await (await request(upload, token, { ...form, removal: 'removed' })).json()) as {
        preparation: string
      }
    ).preparation,
    'present',
  )
  removed = true
  assert.equal(
    ((await (await request(upload, token, form)).json()) as { preparation: string }).preparation,
    'removed',
  )
  assert.equal(uploads, 0)
  // Another client confirmed while the first was on the Continue screen.
  await env.ATHLETES.getByName('71').patchJob(preview.id, 71, { removalConfirmed: true }, 'ready')
  const stale = await request(upload, token, form)
  assert.equal(((await stale.json()) as { preparation: string }).preparation, 'removed')
  assert.equal(uploads, 0)
  await Promise.all([
    request(upload, token, { ...form, removal: 'removed' }),
    request(upload, token, { ...form, removal: 'removed' }),
  ])
  assert.equal(uploads, 1)
  // After suspension or process death, the home screen must let the athlete
  // reopen this exact job. A status read is sufficient to recover it.
  const recent = async () => {
    const result = await request('/workspace', token)
    return ((await result.json()) as { recent: unknown[] }).recent
  }
  const summaryRow = { id: preview.id, title: form.title, state: 'processing' }
  assert.deepEqual(await recent(), [summaryRow])
  const pending = await request(path, token)
  assert.equal(((await pending.json()) as { state: string }).state, 'processing')
  const completed = await request(path + '/status', token)
  assert.ok(!completed.headers.has('X-Stitch-Session-Expires'))
  assert.deepEqual(await completed.json(), {
    state: 'complete',
    activityId: 234,
    title: form.title,
    removalConfirmed: true,
  })
  assert.deepEqual(await recent(), [{ ...summaryRow, state: 'complete' }])
  assert.equal(
    ((await (await request(path, token)).json()) as { activityId: number }).activityId,
    234,
  )
  assert.equal(uploads, 1)
  removed = false
})
test('read-only accounts cannot upload, opt-out survives the browser handoff, disconnect invalidates existing sessions', async () => {
  owner = 79
  write = false
  const token = await login(),
    second = await login()
  const meta = (await (
    await request('/previews', token, { activities: ['101', '102'] }, 'ios', { DNT: '1' })
  ).json()) as { id: string; canUpload: boolean }
  assert.equal(meta.canUpload, false)
  assert.equal((await env.ATHLETES.getByName('79').job(meta.id, 79))?.metrics, undefined)
  assert.equal(
    (
      await request('/previews/' + meta.id + '/upload', token, {
        title: 'Demo',
        description: '',
        gaps: 'reviewed',
        confirm: 'upload',
        removal: 'removed',
      })
    ).status,
    403,
  )
  assert.equal((await request('/disconnect', token, {})).status, 400)
  assert.equal((await request('/disconnect', token, { confirm: 'disconnect' })).status, 200)
  write = true
  await login()
  assert.equal((await request('/workspace', second)).status, 401)
})
test('a private indoor preview opens on a second device with a FIT file and owner-only photos', async () => {
  owner = 84
  const token = await login('android', '1'),
    second = await login('ios', '1')
  const response = await request('/previews', token, { activities: ['101', '102'] }, 'android')
  assert.equal(response.status, 201)
  const preview = (await response.json()) as {
    id: string
    format: string
    activities: { coordinates: number[][] }[]
  }
  assert.equal(preview.format, 'fit')
  assert.deepEqual(
    preview.activities.map((r) => r.coordinates),
    [[], []],
  )
  const path = '/previews/' + preview.id
  assert.deepEqual(await (await request(path, second)).json(), preview)
  const fit = await request(path + '/download', second)
  assert.equal(fit.status, 200)
  assert.equal(Buffer.from(await fit.arrayBuffer()).toString('ascii', 8, 12), '.FIT')
  const photos = (await (await request(path + '/photos', token, undefined, 'android')).json()) as {
    items: { source: number; key: string }[]
    complete: boolean
  }
  assert.equal(photos.complete, true)
  assert.equal(photos.items.length, 1)
  assert.equal(photos.items[0].source, 101)
  assert.doesNotMatch(JSON.stringify(photos), /https|cloudfront|test.jpg/)
  const photo = path + '/photos/' + photos.items[0].key
  const image = await request(photo, second)
  assert.match(image.headers.get('Cache-Control')!, /no-store/)
  assert.equal(await image.text(), 'synthetic-image')
  owner = 85
  const other = await login()
  assert.equal((await request(photo, other)).status, 404)
})

test('native sample interactions and CTA placements are anonymous client events', async () => {
  const events = [
    { event: 'connect_click', page: 'home', placement: 'home' },
    { event: 'example_click', page: 'home', placement: 'home' },
    ...[
      'example_choose_click',
      'example_review_click',
      'example_finish_click',
      'connect_click',
    ].map((event) => ({ event, page: 'example', placement: 'example' })),
  ]
  for (const platform of ['ios', 'android']) {
    for (const event of events)
      assert.equal((await request('/analytics', undefined, event, platform)).status, 204)
    const forged = { event: 'preview_created', page: 'example', placement: 'example' }
    assert.equal((await request('/analytics', undefined, forged, platform)).status, 400)
  }
})

test('mobile interaction counts reject private fields, forged outcomes, browser origins and credentials', async () => {
  const event = { event: 'selection_pair', page: 'workspace', placement: 'unknown' }
  assert.equal((await request('/analytics', undefined, event, 'android')).status, 204)
  assert.equal(
    (await request('/analytics', undefined, event, 'ios', { Origin: origin })).status,
    403,
  )
  for (const point of [
    { ...event, term: 'private' },
    { ...event, event: 'upload_completed' },
    { ...event, platform: 'ios' },
  ])
    assert.equal((await request('/analytics', undefined, point)).status, 400)
  assert.equal((await request('/analytics', nonce(), event)).status, 400)
  assert.equal((await request('/analytics', undefined, event, 'bad')).status, 403)
})
test('mobile bike consent is optional, single-use and restricted to the connected rider and preview', async () => {
  for (const platform of ['ios', 'android']) {
    owner = platform === 'ios' ? 181 : 182
    const token = await login(platform)
    const call = (path: string, body?: unknown) => request(path, token, body, platform)
    const preview = (await (await call('/previews', { activities: ['101', '102'] })).json()) as {
      id: string
      bikes: { access: string }
    }
    assert.equal(preview.bikes.access, 'request')
    const path = '/previews/' + preview.id
    const state = nonce(),
      verifier = nonce()
    const challenge = createHash('sha256').update(verifier).digest('base64url')
    const draft = { title: 'Edited ride', description: 'Good morning' }
    const first = await call(path + '/bike-access', { state, challenge, ...draft })
    const skipped = (await first.json()) as { ticket: string }
    const start = await worker.fetch(
      base +
        '/authorize?' +
        new URLSearchParams({ platform, challenge, state, bikes: skipped.ticket }),
      { redirect: 'manual' },
    )
    const csrf = new URL(start.headers.get('location')!).searchParams.get('state')
    const cancelled = await worker.fetch(
      base + '/callback?state=' + csrf + '&error=access_denied',
      {
        headers: { Cookie: start.headers.getSetCookie()[0].split(';')[0] },
        redirect: 'manual',
      },
    )
    assert.match(cancelled.headers.get('location')!, /error=cancelled/)
    const unchanged = (await (await call(path)).json()) as typeof preview & { title: string }
    assert.equal(unchanged.title, draft.title)
    assert.equal(unchanged.bikes.access, 'request')
    const t = await call(path + '/bike-access', { state, challenge, ...draft })
    const { ticket } = (await t.json()) as { ticket: string }
    assert.equal(ticket.length, 43)
    const url =
      base +
      '/authorize?' +
      new URLSearchParams({ platform, challenge, state, bikes: ticket, source: 'preview' })
    const response = await worker.fetch(url, { redirect: 'manual' })
    const location = new URL(response.headers.get('location')!)
    assert.equal(location.searchParams.get('approval_prompt'), 'force')
    assert.match(location.searchParams.get('scope')!, /profile:read_all/)
    const replay = await worker.fetch(url, { redirect: 'manual' })
    assert.match(replay.headers.get('location')!, /error=expired/)
    const Cookie = response.headers.getSetCookie()[0].split(';')[0]
    bikeAccess = true
    const result = await worker.fetch(
      base + '/callback?state=' + location.searchParams.get('state') + '&code=synthetic',
      { headers: { Cookie }, redirect: 'manual' },
    )
    bikeAccess = false
    const code = new URL(result.headers.get('location')!).searchParams.get('code')
    assert.ok(code)
    assert.equal((await call(path + '/bikes', { code, verifier: nonce() })).status, 400)
    const list = await call(path + '/bikes', { code, verifier })
    assert.equal(list.status, 200)
    const raw = await list.text()
    assert.doesNotMatch(raw, /weight|b900|b901|gear_id|private-access/)
    const { bikes } = JSON.parse(raw)
    assert.equal(bikes.selected, 'default')
    assert.equal(bikes.options[2].label, 'Gravel bike')
    assert.equal((await call(path + '/bikes', { code, verifier })).status, 400)
    assert.equal(((await (await call(path)).json()) as { title: string }).title, draft.title)
    const form = { ...draft, confirm: 'upload', gaps: 'reviewed', bike: bikes.options[2].value }
    await call(path + '/upload', form)
    const repository = env.ATHLETES.getByName(String(owner))
    assert.equal((await repository.job(preview.id, owner))?.bikeChoice, 'b901')
    removed = true
    try {
      const uploaded = await call(path + '/upload', { ...form, removal: 'removed' })
      assert.equal(uploaded.status, 200)
      assert.equal((await repository.job(preview.id, owner))?.pendingBike?.id, 'b901')
    } finally {
      removed = false
    }
  }
})

test('the native picker and preview match the web example and mobile response contract', () => {
  const fixture = (name: string) =>
    JSON.parse(readFileSync('mobile/fixtures/' + name + '.json', 'utf8'))
  const workspace = fixture('workspace'),
    picker = fixture('picker'),
    preview = fixture('preview')
  assert.deepEqual(workspace.activities, [...examplePreview.activities].reverse())
  assert.equal(picker.canUpload, false)
  assert.deepEqual(picker.activities.slice(0, 2), workspace.activities)
  for (const extra of picker.activities.slice(2)) {
    assert.deepEqual(extra.coordinates, [])
    assert.equal('description' in extra, false)
  }
  const value = previewDetails(
    {
      id: 'example',
      owner: 42,
      merge: exampleMerge,
      title: examplePreview.title,
      created: preview.expires - 86400000,
      state: 'ready',
    },
    { scope: ['activity:write'] } as Account,
  )
  assert.deepEqual(JSON.parse(JSON.stringify(value)), {
    ...preview,
    activities: preview.activities.map(
      ({ description, ...activity }: (typeof examplePreview.activities)[number]) => activity,
    ),
  })
})
