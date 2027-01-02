import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { createTestHarness } from 'wrangler'
import { seal, unseal } from '../data/encryption.ts'
import { randomBytes } from 'node:crypto'
import { unzipSync, strFromU8 } from 'fflate'
import { merge, recording, maxPoints, type Activity, type Streams } from './stitches/merge.ts'
import { Decoder, Stream } from '@garmin/fitsdk'
import { isSport } from '../data/sports.ts'

const secrets = {
  STRAVA_CLIENT_SECRET: 'test-client-secret',
  SESSION_SECRET: Buffer.from(randomBytes(40)).toString('hex'),
  TOKEN_ENCRYPTION_KEY: Buffer.from(randomBytes(32)).toString('base64'),
  STRAVA_WEBHOOK_VERIFY_TOKEN: 'test-hook',
}
const server = createTestHarness({
  workers: [
    {
      configPath: './wrangler.jsonc',
      secrets,
      vars: {
        STRAVA_CLIENT_ID: '123',
        STRAVA_WEBHOOK_SUBSCRIPTION_ID: '99',
      },
    },
  ],
})
const worker = server.getWorker<Env>()
await server.listen()
const env = await worker.getEnv()
const repo = (owner: number) => env.ATHLETES.getByName(String(owner))
const account = (id: number) => repo(id).account()
const saveAccount = (value: import('../data/store.ts').Account) => repo(value.id).saveAccount(value)
const newJob = (owner: number, content: import('./stitches/merge.ts').Merge) =>
  repo(owner).newJob(owner, content)
const job = (id: string, owner: number) => repo(owner).job(id, owner)
const { permittedGet } = await import('../data/strava.ts')
const { routes } = await import('../routes.ts')
const origin = 'http://localhost:44100'
const raw: Streams = {
  time: { data: [0, 5, 10], original_size: 3 },
  latlng: {
    data: [
      [51, -1],
      [51.001, -1],
      [51.002, -1],
    ],
  },
  distance: { data: [0, 10, 20] },
  altitude: { data: [0, 1, 2] },
}
const detail = (id: number, owner = 1): Activity => ({
  id,
  athlete: { id: owner },
  name: 'Test ride ' + id,
  start_date: id === 101 ? '2026-09-06T08:15:00Z' : '2026-09-06T08:18:18Z',
  start_date_local: id === 101 ? '2026-09-06T09:15:00Z' : '2026-09-06T09:18:18Z',
  sport_type: 'Ride',
  distance: 20,
  moving_time: 10,
  elapsed_time: 10,
  total_elevation_gain: 2,
})
const makeMerge = () => merge([recording(detail(101), raw), recording(detail(102), raw)])
let oauthOwner = 1,
  scopes = ['read', 'activity:read', 'activity:read_all', 'activity:write'],
  uploadMode = 'success',
  longRide = false,
  deauthorized = false,
  deleted = false,
  foreign = false,
  uploads = 0,
  refreshes = 0
let activityOverrides: Record<number, Partial<Activity>> = {},
  streamOverrides: Record<number, Streams> = {},
  listedIds = [101, 102],
  lastUpload: FormData | undefined,
  missingStreams = false
let activityStatus = 200
const removedActivityIds = new Set<number>()
const bikeUpdates: { path: string; body: unknown; auth: string | null }[] = []
let bikeStatus = 200
let profileReads = 0
let profileBikes: unknown = [
  { id: 'b456', name: 'Gravel bike' },
  { id: 'b123', name: 'Road bike' },
  { id: 'b456', name: 'Gravel bike' },
  { id: 'g980', name: 'Shoes' },
  { id: 'b000', name: 'Invalid bike' },
  { id: 'b789', name: 'Old bike', retired: true },
]
let photoEntries: Record<number, unknown[]> = {},
  photoStatus = 200
const originalFetch = globalThis.fetch
globalThis.fetch = async (input, init) => {
  const url = String(input),
    method = init?.method ?? 'GET'
  if (new URL(url).hostname === 'dgtzuqphqg23d.cloudfront.net') {
    assert.equal(new Headers(init?.headers).has('Authorization'), false)
    return new Response(new Uint8Array([1, 2, 3]), { headers: { 'Content-Type': 'image/jpeg' } })
  }
  if (new URL(url).hostname !== 'www.strava.com') return originalFetch(input, init)
  if (url === 'https://www.strava.com/oauth/token') {
    const params = await new Request(url, init).formData()
    if (params.get('grant_type') === 'refresh_token') refreshes++
    return Response.json({
      athlete: { id: oauthOwner, firstname: 'Tester' },
      access_token: 'secret-access-' + oauthOwner,
      refresh_token: 'secret-refresh-' + oauthOwner,
      expires_at: Date.now() / 1000 + 3600,
      scope: scopes.join(' '),
    })
  }
  assert.ok(url.startsWith('https://www.strava.com/api/v3/'), 'No unplanned network calls')
  if (method === 'PUT') {
    const request = new Request(url, init)
    bikeUpdates.push({
      path: new URL(url).pathname,
      auth: request.headers.get('Authorization'),
      body: await request.json(),
    })
    return Response.json({}, { status: bikeStatus })
  }
  assert.ok(
    method === 'GET' || (method === 'POST' && url === 'https://www.strava.com/api/v3/uploads'),
    'No other writes or deletions',
  )
  if (url.endsWith('/uploads') && method === 'POST') {
    uploads++
    lastUpload = await new Request(url, init).formData()
    assert.ok(['gpx', 'gpx.gz', 'fit'].includes(String(lastUpload.get('data_type'))))
    assert.ok(isSport(String(lastUpload.get('sport_type'))))
    if (uploadMode === 'timeout') throw new Error('Simulated network interruption')
    if (uploadMode === 'duplicate')
      return Response.json({ id: 123, error: 'duplicate of Test ride 101' }, { status: 201 })
    if (uploadMode === 'immediate')
      return Response.json({ id: 123, activity_id: 501 }, { status: 201 })
    return Response.json({ id: 123, status: 'processing' }, { status: 201 })
  }
  if (url.endsWith('/athlete')) {
    profileReads++
    return deauthorized
      ? new Response(null, { status: 401 })
      : Response.json({ id: oauthOwner, bikes: profileBikes })
  }
  if (url.endsWith('/uploads/123') && uploadMode === 'delayed')
    return Response.json({ id: 123, activity_id: null, status: 'processing' })
  if (url.endsWith('/uploads/123'))
    return Response.json({ id: 123, activity_id: 500, status: 'ready' })
  if (url.includes('/athlete/activities?'))
    return Response.json(listedIds.map((id) => ({ ...detail(id), ...activityOverrides[id] })))
  if (url.includes('/streams?') && missingStreams) return new Response(null, { status: 404 })
  if (url.includes('/streams?')) {
    const sampleCount = maxPoints * (url.includes('/activities/101/') ? 0.75 : 0.25)
    return Response.json(
      streamOverrides[Number(url.match(/\/activities\/(\d+)\//)?.[1])] ??
        (longRide
          ? {
              time: { data: Array.from({ length: sampleCount }, (_, i) => i) },
              latlng: {
                data: Array.from({ length: sampleCount }, (_, i) => [
                  51 + i / 100000,
                  -1 - i / 100000,
                ]),
              },
              distance: { data: Array.from({ length: sampleCount }, (_, i) => i * 5.123) },
              altitude: { data: Array.from({ length: sampleCount }, (_, i) => 100 + i / 100) },
              heartrate: { data: Array.from({ length: sampleCount }, () => 120) },
              cadence: { data: Array.from({ length: sampleCount }, () => 80) },
              temp: { data: Array.from({ length: sampleCount }, () => 15) },
            }
          : raw),
    )
  }
  const photoMatch = url.match(/\/activities\/(\d+)\/photos\?/)
  if (photoMatch) {
    if (photoStatus !== 200) return new Response(null, { status: photoStatus })
    const page = Number(new URL(url).searchParams.get('page'))
    assert.equal(new URL(url).searchParams.get('photo_sources'), 'true')
    return Response.json(
      (photoEntries[Number(photoMatch[1])] ?? []).slice((page - 1) * 30, page * 30),
    )
  }
  const match = url.match(/\/activities\/(\d+)$/)
  if (match && activityStatus !== 200) return new Response(null, { status: activityStatus })
  if (match)
    return deleted || removedActivityIds.has(Number(match[1]))
      ? new Response('', { status: 404 })
      : Response.json({
          ...detail(Number(match[1]), foreign ? 2 : oauthOwner),
          ...activityOverrides[Number(match[1])],
          ...(longRide
            ? {
                start_date: new Date(
                  Date.UTC(2026, 8, Number(match[1]) === 101 ? 6 : 8, 8),
                ).toISOString(),
              }
            : {}),
        })
  throw new Error('Unexpected network request')
}
after(async () => {
  globalThis.fetch = originalFetch
  await server.close()
})

class Client {
  cookies = new Map<string, string>()
  csrf = ''
  async request(
    path: string,
    options: {
      method?: string
      headers?: Record<string, string>
      body?: string | URLSearchParams
    } = {},
  ) {
    const headers = new Headers(options.headers)
    if (this.cookies.size) headers.set('cookie', [...this.cookies.values()].join('; '))
    const response = await worker.fetch(origin + path, {
      ...options,
      headers: Object.fromEntries(headers),
      redirect: 'manual',
    })
    for (const set of response.headers.getSetCookie())
      this.cookies.set(set.split('=')[0], set.split(';')[0])
    return response
  }
  async page(path = '/') {
    const response = await this.request(path),
      text = await response.text()
    this.csrf = text.match(/name="_csrf" value="([^"]+)"/)?.[1] ?? this.csrf
    return { response, text }
  }
  async post(path: string, values: Record<string, string | string[]>, csrf = true) {
    const body = new URLSearchParams()
    if (csrf) body.set('_csrf', this.csrf)
    for (const [k, v] of Object.entries(values))
      for (const item of Array.isArray(v) ? v : [v]) body.append(k, item)
    return this.request(path, { method: 'POST', headers: { Origin: origin }, body })
  }
  async login(id = 1, write = true) {
    oauthOwner = id
    scopes = ['read', 'activity:read', 'activity:read_all', ...(write ? ['activity:write'] : [])]
    await this.page()
    const response = await this.post(routes.auth.connect.href(), {})
    assert.equal(response.status, 303)
    const target = new URL(response.headers.get('location')!)
    assert.equal(target.searchParams.get('approval_prompt'), 'auto')
    assert.match(target.searchParams.get('scope')!, /activity:write/)
    assert.doesNotMatch(target.searchParams.get('scope')!, /profile/)
    const callback = await this.request(
      routes.auth.callback.href() +
        '?' +
        new URLSearchParams({
          state: target.searchParams.get('state')!,
          code: 'test-code',
          scope: scopes.join(','),
        }),
    )
    assert.equal(callback.status, 303)
    assert.match(
      callback.headers.getSetCookie().find((s) => s.startsWith('stitch_session='))!,
      /Max-Age=7776000/i,
    )
    const home = await this.page()
    assert.ok(
      home.text.includes('Tester'),
      home.text.match(/role="alert"[^>]*>(.*?)<\/div>/)?.[1] ?? 'Login did not persist',
    )
  }
}
const confirmation = { title: 'One ride', confirm: 'upload', gaps: 'reviewed' }

async function confirmTestRemoval(c: Client, id: string) {
  deleted = true
  try {
    await c.post(routes.stitches.confirmRemoval.href({ id }), { confirm: 'removed' })
  } finally {
    deleted = false
  }
}

test('signed-out and signed-in homepages both include the recent stitch notification', async () => {
  const client = new Client()
  const signedOut = await client.page()
  await client.login(88)
  const signedIn = await client.page()
  assert.match(signedOut.text, /example-flow\.js/)
  assert.match(signedIn.text, /Sign out/)
  for (const { text } of [signedOut, signedIn]) {
    assert.match(text, /id="stitch-toast"/)
    assert.match(text, /"moduleUrl":"\/client\/recent-stitch\.js"/)
  }
})

test('translated workspaces preserve athlete text, form targets and upload confirmations', async () => {
  const c = new Client()
  await c.login(314)
  const before = uploads
  activityOverrides[101] = { name: 'Your Activities', description: 'Choose activities' }
  try {
    const { text } = await c.page('/fr/')
    assert.match(text, /Vos activités/)
    assert.match(text, /<h3>Your Activities<\/h3>/)
    assert.match(text, /action="\/stitches"/)
    const response = await c.post(routes.stitches.create.href(), { activities: ['101', '102'] })
    assert.equal(response.status, 303)
    const path = response.headers.get('Location')!
    assert.ok(path.startsWith('/stitches/'))
    const preview = await c.page(path)
    assert.match(preview.text, /Your Activities \+ Test ride 102/)
    assert.match(preview.text, /Choose activities/)
    assert.match(preview.text, /J’ai vérifié les interruptions/)
    assert.match(preview.text, /name="confirm" value="upload"/)
    assert.match(preview.text, /name="gaps" value="reviewed"/)
    assert.equal(uploads, before)
  } finally {
    delete activityOverrides[101]
  }
})

test('date pages follow local activity dates and the connected browser session', async () => {
  const c = new Client()
  await c.login()
  const url = '/activity-page?page=1&date='
  const headers = { 'X-Stitch-Page': c.csrf }
  const date = '2026-09-06'
  assert.equal((await c.request(url + date)).status, 403)
  assert.equal((await new Client().request(url + date, { headers })).status, 403)
  assert.equal((await c.request(url + '2026-02-30', { headers })).status, 400)
  assert.equal((await c.request('/activity-page?page=0', { headers })).status, 400)
  activityOverrides[102] = { start_date_local: '2026-09-07T01:00:00Z' }
  try {
    const r = await c.request(url + date, { headers })
    assert.equal(r.status, 200)
    assert.match(r.headers.get('cache-control') ?? '', /no-store/)
    const body = (await r.json()) as { activities: { id: number }[] }
    assert.deepEqual(
      body.activities.map((r) => r.id),
      [101],
    )
    await c.login(2)
    assert.equal((await c.request(url + date, { headers })).status, 403)
  } finally {
    delete activityOverrides[102]
  }
})

test('guidance checks only the signed-in preview and never confirms removal or uploads', async () => {
  const c = new Client()
  await c.login()
  const { id } = await newJob(1, makeMerge())
  const path = routes.stitches.originals.href({ id })
  const headers = { 'X-Stitch-Page': '1' }
  const check = () => c.request(path, { headers })
  const before = uploads
  assert.equal((await new Client().request(path, { headers })).status, 404)
  assert.equal((await c.request(path)).status, 404)
  try {
    const first = await check()
    assert.match(first.headers.get('Cache-Control') ?? '', /no-store/)
    assert.deepEqual(await first.json(), { parts: ['present', 'present'] })
    removedActivityIds.add(101)
    assert.deepEqual(await (await check()).json(), { parts: ['missing', 'present'] })
    activityStatus = 429
    assert.deepEqual(await (await check()).json(), { parts: ['unknown', 'unknown'] })
    activityStatus = 200
    foreign = true
    assert.deepEqual(await (await check()).json(), { parts: ['missing', 'unknown'] })
    foreign = false
    removedActivityIds.add(102)
    assert.deepEqual(await (await check()).json(), { parts: ['missing', 'missing'] })
    assert.ok(!(await job(id, 1))?.removalConfirmed)
    // The copy and backup still exist even after both Strava records disappear.
    const backup = await c.request(routes.stitches.backup.href({ id }))
    const files = unzipSync(new Uint8Array(await backup.arrayBuffer()))
    assert.ok(files['stitched-activity.gpx']?.length)
    assert.ok(files['original-101.gpx']?.length && files['original-102.gpx']?.length)
    assert.equal(uploads, before)
    const other = new Client()
    await other.login(2)
    assert.equal((await other.request(path, { headers })).status, 404)
  } finally {
    removedActivityIds.clear()
    activityStatus = 200
    foreign = false
  }
})

test('the final confirmation verifies all three originals and uploads once without another submission', async () => {
  const c = new Client()
  await c.login(12)
  const threeParts = merge([
    ...makeMerge().records,
    recording({ ...detail(103, 12), start_date: '2026-09-06T08:25:00Z' }, raw),
  ])
  const j = await newJob(12, threeParts),
    path = routes.stitches.upload.href({ id: j.id }),
    show = routes.stitches.show.href({ id: j.id }),
    before = uploads
  assert.equal(await repo(12).claimUpload(j.id, 12, 'Bypass'), undefined)
  const draft = {
    ...confirmation,
    title: 'One whole ride',
    description: 'A story worth keeping ☀️',
  }
  const finalConfirmation = { ...draft, removal: 'removed' }
  assert.equal((await c.post(path, draft, false)).status, 403)
  await c.post(path, draft)
  const prepared = await c.page(show)
  assert.match(prepared.text, /<dialog open/)
  assert.match(prepared.text, /Your stitch is ready/)
  assert.match(prepared.text, /class="info-banner"/)
  assert.match(prepared.text, /Strava still has your originals/)
  assert.match(prepared.text, /Your merged ride is ready in Stitch/)
  assert.match(prepared.text, /Check that your backup opens first/)
  assert.match(prepared.text, /Strava requires you to delete the originals/)
  assert.match(prepared.text, /Strava treats your stitch as a duplicate/)
  assert.doesNotMatch(prepared.text, /never deletes activities/)
  assert.match(prepared.text, /Strava keeps deleted activities for 30 days/)
  assert.match(prepared.text, /value="One whole ride"/)
  assert.match(prepared.text, /Confirm removal and upload to Strava/)
  assert.doesNotMatch(prepared.text, /Check originals and continue|confirm the upload separately/)
  const finalForm = prepared.text.match(
    /<form[^>]*class="upload-confirm-removal"[^>]*>(.*?)<\/form>/s,
  )![0]
  assert.ok(finalForm.includes(`action="${path}"`))
  assert.match(finalForm, /data-rmx-document/)
  assert.match(finalForm, /name="confirm" value="upload"/)
  assert.match(finalForm, /name="gaps" value="reviewed"/)
  assert.match(finalForm, /name="title" value="One whole ride"/)
  assert.match(finalForm, /name="description" value="A story worth keeping ☀️"/)
  assert.match(finalForm, /<button[^>]*type="submit" name="removal" value="removed"/)
  assert.doesNotMatch(finalForm, /type="checkbox"|<input[^>]*name="removal"/)
  assert.doesNotMatch(finalForm, /disabled|data-funnel="upload_confirm_click"/)
  assert.equal((await job(j.id, 12))?.description, draft.description)
  assert.equal((await job(j.id, 12))?.state, 'ready')
  assert.equal(uploads, before)
  assert.doesNotMatch((await c.page(show)).text, /<dialog open/)
  assert.equal((await c.post(path, finalConfirmation, false)).status, 403)
  const backup = await c.request(routes.stitches.backup.href({ id: j.id })),
    files = unzipSync(new Uint8Array(await backup.arrayBuffer()))
  assert.equal(JSON.parse(strFromU8(files['activities.json'])).description, draft.description)
  await c.post(path, finalConfirmation)
  const stillPresent = (await c.page(show)).text
  assert.match(stillPresent, /Part 1 is still on Strava/)
  assert.ok(!(await job(j.id, 12))?.removalConfirmed)
  removedActivityIds.add(101)
  removedActivityIds.add(102)
  try {
    await c.post(path, finalConfirmation)
    assert.ok(!(await job(j.id, 12))?.removalConfirmed)
    assert.match((await c.page(show)).text, /Part 3 is still on Strava/)
    assert.equal(uploads, before)
  } finally {
    removedActivityIds.clear()
  }
  activityStatus = 503
  try {
    await c.post(path, finalConfirmation)
    assert.ok(!(await job(j.id, 12))?.removalConfirmed)
    const unavailable = (await c.page(show)).text
    assert.match(unavailable, /No upload was started/)
    assert.match(unavailable, /<dialog open/)
    assert.match(unavailable, /Check your originals/)
    assert.doesNotMatch(unavailable, /Strava still has your originals/)
    assert.doesNotMatch(unavailable, /originals are no longer on Strava/)
  } finally {
    activityStatus = 200
  }
  deleted = true
  try {
    for (const invalid of [
      { ...finalConfirmation, confirm: '' },
      { ...finalConfirmation, gaps: '' },
      { ...finalConfirmation, title: '' },
      { ...finalConfirmation, title: 'x'.repeat(101) },
    ]) {
      await c.post(path, invalid)
      assert.ok(!(await job(j.id, 12))?.removalConfirmed)
      assert.equal(uploads, before)
    }
    await c.post(path, draft)
    assert.match((await c.page(show)).text, /originals are no longer on Strava/)
    assert.ok(!(await job(j.id, 12))?.removalConfirmed)
    assert.equal(uploads, before)
    await Promise.all([c.post(path, finalConfirmation), c.post(path, finalConfirmation)])
    assert.equal((await job(j.id, 12))?.removalConfirmed, true)
    assert.equal((await job(j.id, 12))?.state, 'processing')
    assert.equal(uploads, before + 1)
    assert.equal(lastUpload?.get('name'), draft.title)
    assert.equal(lastUpload?.get('description'), draft.description)
  } finally {
    deleted = false
  }
  await c.post(path, finalConfirmation)
  assert.equal(uploads, before + 1)
})

test('all-sport picker and server reject mixed sports and manual entries without hiding them', async () => {
  const c = new Client()
  try {
    activityOverrides = {
      101: { sport_type: 'Run', name: 'Morning run' },
      102: { sport_type: 'TrailRun', name: 'Trail run' },
      103: { sport_type: 'WeightTraining', manual: true, name: 'Manual weights' },
    }
    listedIds = [101, 102, 103]
    await c.login(10)
    const home = await c.page()
    for (const title of ['Morning run', 'Trail run', 'Manual weights'])
      assert.ok(home.text.includes(title))
    assert.doesNotMatch(home.text, /example-flow\.js|role="tab"|Out into the hills/)
    assert.match(home.text, /Manual entry/)
    assert.match(home.text, /disabled[^>]*aria-label="Select Manual weights"/)
    const before = uploads
    for (const selection of [
      ['101', '102'],
      ['101', '103'],
    ]) {
      const result = await c.post('/stitches', { activities: selection })
      assert.equal(result.headers.get('location'), '/')
      assert.match((await c.page()).text, /same sport|Manual entry/)
    }
    assert.equal(uploads, before)
    activityOverrides[102] = { sport_type: 'Run' }
    missingStreams = true
    const unavailable = await c.post('/stitches', { activities: ['101', '102'] })
    assert.equal(unavailable.headers.get('location'), '/')
    assert.match((await c.page()).text, /no recorded timeline available/)
    const manual = await c.post('/stitches', { activities: ['103', '101'] })
    assert.equal(manual.headers.get('location'), '/')
    assert.match((await c.page()).text, /Manual entry/)
  } finally {
    missingStreams = false
    activityOverrides = {}
    listedIds = [101, 102]
  }
})

test('new sports complete preview, download, backup and confirmed uploads with the exact sport', async () => {
  const c = new Client()
  await c.login(11)
  const { latlng: _gps, ...indoor } = raw
  try {
    for (const [sport, source, format] of [
      ['Run', raw, 'gpx'],
      ['TrailRun', raw, 'gpx'],
      ['EBikeRide', raw, 'gpx'],
      ['Hike', raw, 'gpx'],
      ['Swim', raw, 'gpx'],
      ['Swim', indoor, 'fit'],
      ['VirtualRide', indoor, 'fit'],
      ['WeightTraining', indoor, 'fit'],
      ['Yoga', indoor, 'fit'],
      ['Wheelchair', indoor, 'fit'],
      ['Workout', { time: raw.time }, 'fit'],
    ] as const) {
      activityOverrides = {
        101: { sport_type: sport, trainer: sport === 'VirtualRide' },
        102: { sport_type: sport, trainer: sport === 'VirtualRide' },
      }
      streamOverrides = { 101: source, 102: source }
      const created = await c.post('/stitches', { activities: ['102', '101'] })
      const target = created.headers.get('location')!,
        id = target.split('/').at(-1)!
      assert.match(target, /^\/stitches\/.+/)
      const page = await c.page(target)
      assert.equal(page.response.status, 200)
      const statsFooter = page.text.match(/<div class="stats-footer">(.*?)<\/div>/s)![1]
      assert.match(
        statsFooter,
        new RegExp(`download class="download-link">Download ${format.toUpperCase()}`),
      )
      if (format === 'fit') {
        assert.match(page.text, /No GPS route to preview/)
        assert.match(page.text, /distance between endpoints is unavailable/)
      }
      const download = await c.request(routes.stitches.download.href({ id }))
      assert.match(
        download.headers.get('content-disposition')!,
        new RegExp(`stitched-activity\\.${format}`),
      )
      const bytes = new Uint8Array(await download.arrayBuffer())
      if (format === 'fit') {
        const decoder = new Decoder(Stream.fromByteArray(bytes))
        assert.ok(decoder.checkIntegrity())
        const decoded = decoder.read()
        assert.deepEqual(decoded.errors, [])
        assert.equal(decoded.messages.recordMesgs?.length, 6)
        assert.ok(decoded.messages.recordMesgs?.every((p) => p.positionLat === undefined))
      }
      const backup = await c.request(routes.stitches.backup.href({ id }))
      const files = unzipSync(new Uint8Array(await backup.arrayBuffer()))
      assert.deepEqual(files[`stitched-activity.${format}`], bytes)
      assert.ok(files[`original-101.${format}`])
      assert.equal(JSON.parse(strFromU8(files['activities.json'])).sport_type, sport)
      const before = uploads
      await c.post(routes.stitches.upload.href({ id }), { title: 'Missing confirmation' })
      assert.equal(uploads, before)
      await confirmTestRemoval(c, id)
      await c.post(routes.stitches.upload.href({ id }), { ...confirmation, sport_type: 'Ride' })
      assert.equal(uploads, before + 1)
      assert.equal(lastUpload?.get('sport_type'), sport)
      assert.equal(lastUpload?.get('data_type'), format)
      assert.equal(lastUpload?.get('trainer'), sport === 'VirtualRide' ? '1' : null)
      assert.equal((lastUpload?.get('file') as File).name, `stitched.${format}`)
      assert.equal((await job(id, 11))?.state, 'processing')
      await c.request(routes.stitches.status.href({ id }))
      assert.equal((await job(id, 11))?.state, 'complete')
    }
  } finally {
    activityOverrides = {}
    streamOverrides = {}
  }
})

test('sign-ins renew without analytics and disconnect cannot revive another browser after reconnect', async () => {
  const a = new Client(),
    b = new Client()
  const page = await a.page()
  const cookie = (r: Awaited<ReturnType<Client['request']>>) =>
    r.headers.getSetCookie().find((s) => s.startsWith('stitch_session='))
  assert.match(cookie(page.response)!, /Max-Age=604800/i)
  await a.login(701)
  await b.login(701)
  const visit = await a.request('/', { headers: { DNT: '1' } })
  assert.match(cookie(visit)!, /Max-Age=7776000/i)
  assert.match(cookie(visit)!, /HttpOnly/i)
  assert.match(cookie(visit)!, /SameSite=Lax/i)
  assert.equal(cookie(await a.request('/', { method: 'HEAD', headers: { DNT: '1' } })), undefined)
  assert.equal(
    cookie(await a.request('/', { headers: { DNT: '1', 'sec-purpose': 'prefetch' } })),
    undefined,
  )
  const before = b.cookies.get('stitch_session')!
  const disconnected = await a.post(routes.auth.disconnect.href(), {})
  assert.match(cookie(disconnected)!, /Max-Age=604800/i)
  await a.login(701)
  assert.doesNotMatch((await b.page()).text, /Tester/)
  b.cookies.set('stitch_session', before)
  assert.doesNotMatch((await b.page()).text, /Tester/)
  const old = a.cookies.get('stitch_session')!
  assert.match(cookie(await a.post(routes.auth.logout.href(), {}))!, /Max-Age=0/i)
  a.cookies.set('stitch_session', old)
  assert.doesNotMatch((await a.page()).text, /Tester/)
})

test('OAuth is bound to a browser session and uploads require CSRF and granted scope', async () => {
  const c = new Client()
  const home = await c.page()
  assert.equal(home.response.status, 200)
  assert.ok(c.csrf)
  assert.equal((await c.post('/auth/strava', {}, false)).status, 403)
  assert.equal((await c.request('/auth/strava/callback?state=wrong&code=fake')).status, 400)
  await c.login(1, false)
  const upgrade = await c.post(routes.auth.connect.href(), { source: 'preview' })
  const permissions = new URL(upgrade.headers.get('location')!).searchParams
  assert.equal(permissions.get('approval_prompt'), 'force')
  assert.doesNotMatch(permissions.get('scope')!, /profile/)
  const j = await newJob(1, makeMerge())
  const before = uploads
  await c.post(routes.stitches.upload.href({ id: j.id }), { ...confirmation, removal: 'removed' })
  assert.equal(uploads, before)
  assert.equal((await job(j.id, 1))?.state, 'ready')
  const sql = await server.getWorker().getDurableObjectStorage('ATHLETES', { name: '1' })
  const plaintext = JSON.stringify(await sql.exec('SELECT payload FROM account'))
  assert.ok(!plaintext.includes('secret-access-1'))
  assert.deepEqual(
    unseal(
      seal({ test: 'private' }, Buffer.from(secrets.TOKEN_ENCRYPTION_KEY, 'base64')),
      Buffer.from(secrets.TOKEN_ENCRYPTION_KEY, 'base64'),
    ),
    { test: 'private' },
  )
  await c.post('/auth/logout', {})
  const loggedOut = await c.page()
  assert.match(loggedOut.text, /EXAMPLE ACTIVITIES/)
})
test('prepare checks ownership and stores a preview; downloads and bundles stay account scoped', async () => {
  const c = new Client()
  await c.login()
  foreign = false
  deleted = false
  for (const invalid of ['0', '0101', '9007199254740993']) {
    const rejected = await c.post('/stitches', { activities: ['102', invalid] })
    assert.equal(rejected.headers.get('location'), '/')
    assert.match((await c.page()).text, /Choose between two and eight/)
  }
  const response = await c.post('/stitches', { activities: ['102', '101'] })
  assert.equal(response.status, 303)
  const target = response.headers.get('location')!,
    id = target.split('/').at(-1)!
  assert.deepEqual(
    (await job(id, 1))?.merge.records.map((r) => r.activity.id),
    [101, 102],
  )
  assert.match((await c.page(target)).text, /Every part, together/)
  const file = await c.request(routes.stitches.download.href({ id }))
  assert.match(file.headers.get('content-disposition')!, /attachment/)
  assert.equal(((await file.text()).match(/<trkpt /g) ?? []).length, 6)
  const backup = await c.request(routes.stitches.backup.href({ id })),
    files = unzipSync(new Uint8Array(await backup.arrayBuffer()))
  assert.deepEqual(Object.keys(files).sort(), [
    'README.txt',
    'activities.json',
    'original-101.gpx',
    'original-102.gpx',
    'stitched-activity.gpx',
  ])
  assert.match(strFromU8(files['README.txt']), /not original device files/)
  const other = new Client()
  await other.login(2)
  assert.equal((await other.request(target)).status, 404)
  assert.equal((await other.request(routes.stitches.backup.href({ id }))).status, 404)
  assert.equal(
    (await other.post(routes.stitches.upload.href({ id }), { ...confirmation, removal: 'removed' }))
      .status,
    404,
  )
  foreign = true
  const blocked = await c.post('/stitches', { activities: ['101', '102'] })
  assert.equal(blocked.headers.get('location'), '/')
  foreign = false
})
test('descriptions are prefilled, escaped, editable, and may be cleared on existing previews', async () => {
  const c = new Client()
  await c.login(4)
  activityOverrides = {
    101: { name: 'Outward <leg>', description: 'Outward leg\nCoffee & cake ☕' },
    102: { name: 'Home & dry', description: '</textarea><script>alert("test")</script>' },
  }
  try {
    const response = await c.post('/stitches', { activities: ['102', '101'] }),
      path = response.headers.get('location')!,
      id = path.split('/').at(-1)!,
      expected = 'Outward leg\nCoffee & cake ☕\n</textarea><script>alert("test")</script>'
    assert.equal((await job(id, 4))?.description, expected)
    assert.equal((await job(id, 4))?.title, 'Outward <leg> + Home & dry')
    const preview = await c.page(path)
    assert.match(preview.text, /value="Outward &lt;leg&gt; \+ Home &amp; dry"/)
    assert.match(preview.text, /<textarea[^>]*name="description"/)
    assert.match(preview.text, /Coffee &amp; cake ☕\n&lt;\/textarea&gt;&lt;script&gt;/)
    assert.ok(!preview.text.includes('</textarea><script>alert("test")</script>'))

    // A preview created before descriptions were editable still uses its source descriptions.
    const sql = await server.getWorker().getDurableObjectStorage('ATHLETES', { name: '4' }),
      rows = await sql.exec('SELECT metadata FROM jobs WHERE id=?', id),
      key = Buffer.from(secrets.TOKEN_ENCRYPTION_KEY, 'base64'),
      metadata = unseal<Omit<import('../data/store.ts').Job, 'merge'>>(
        String(rows[0].metadata),
        key,
      )
    delete metadata.description
    await sql.exec('UPDATE jobs SET metadata=? WHERE id=?', seal(metadata, key), id)
    assert.match((await c.page(path)).text, /Coffee &amp; cake ☕\n&lt;\/textarea&gt;/)

    uploadMode = 'duplicate'
    await confirmTestRemoval(c, id)
    await c.post(routes.stitches.upload.href({ id }), { ...confirmation, description: '' })
    assert.equal(lastUpload?.get('description'), '')
    assert.equal((await job(id, 4))?.description, '')
    await repo(4).patchJob(id, 4, { state: 'failed' })
    assert.match((await c.page(path)).text, /<textarea[^>]*><\/textarea>/)
  } finally {
    activityOverrides = {}
    uploadMode = 'success'
  }
})
test('inline uploads keep the same confirmations and report progress without redirects', async () => {
  const c = new Client()
  await c.login()
  const { id } = await newJob(1, makeMerge())
  const path = routes.stitches.upload.href({ id })
  const status = routes.stitches.status.href({ id })
  const draft = { ...confirmation, title: 'Evening ride', description: 'Out & back' }
  const submit = (fields: Record<string, string>, client = c) =>
    client.request(path, {
      method: 'POST',
      headers: { Origin: origin, Accept: 'application/json' },
      body: new URLSearchParams({ _csrf: client.csrf, ...fields }),
    })
  const before = uploads
  assert.equal((await submit({ ...draft, _csrf: 'invalid' })).status, 403)
  const other = new Client()
  await other.login(2)
  assert.equal((await submit(draft, other)).status, 404)
  assert.equal((await other.request(status)).status, 404)
  const invalid = await submit({ title: 'Missing confirmation' })
  assert.match(((await invalid.json()) as { error: string }).error, /confirm/)
  const first = await submit(draft)
  assert.equal(first.status, 200)
  assert.equal(first.headers.get('location'), null)
  assert.equal(first.headers.get('cache-control'), 'private, no-store')
  assert.deepEqual(await first.json(), { state: 'ready', preparation: 'present', error: '' })
  assert.doesNotMatch((await c.page(routes.stitches.show.href({ id }))).text, /<dialog open/)
  const confirmed = { ...draft, removal: 'removed' }
  const blocked = await submit(confirmed)
  assert.deepEqual(await blocked.json(), {
    state: 'ready',
    preparation: 'present',
    error:
      'Part 1 is still on Strava. No upload was started. If you just deleted it, give Strava a moment to update before trying again.',
  })
  assert.equal(uploads, before)
  try {
    deleted = true
    uploadMode = 'delayed'
    const accepted = await submit(confirmed)
    assert.deepEqual(await accepted.json(), { state: 'processing', removalConfirmed: true })
    const processing = await c.page(routes.stitches.show.href({ id }))
    assert.match(processing.text, /Processing on Strava/)
    assert.match(processing.text, /update this page automatically/)
    assert.doesNotMatch(processing.text, /id="upload-submit"|Check status/)
    const pending = await c.request(status)
    assert.deepEqual(await pending.json(), {
      state: 'processing',
      removalConfirmed: true,
      error: '',
    })
    uploadMode = 'success'
    const done = await (await c.request(status)).json()
    assert.deepEqual(done, {
      state: 'complete',
      removalConfirmed: true,
      activityId: 500,
      title: draft.title,
    })
    const again = await submit({ ...confirmed, title: 'Another tab' })
    assert.equal(((await again.json()) as { title: string }).title, draft.title)
    assert.equal(uploads, before + 1)
  } finally {
    deleted = false
    uploadMode = 'success'
  }
})

test('upload is explicitly confirmed, submitted once with matching edits, and polled to completion', async () => {
  const c = new Client()
  await c.login()
  uploadMode = 'success'
  const j = await newJob(1, makeMerge()),
    path = routes.stitches.upload.href({ id: j.id }),
    before = uploads
  await c.post(path, { title: 'Test' })
  assert.equal(uploads, before)
  await confirmTestRemoval(c, j.id)
  const drafts = [
    {
      ...confirmation,
      title: 'Morning ride',
      description: 'Coffee ☕\nA great morning & a tailwind home.',
    },
    { ...confirmation, title: 'Other tab', description: 'A different edit' },
  ]
  await Promise.all(drafts.map((draft) => c.post(path, draft)))
  assert.equal(uploads, before + 1)
  const saved = (await job(j.id, 1))!
  assert.equal(saved.state, 'processing')
  assert.equal(saved.description, drafts.find((draft) => draft.title === saved.title)?.description)
  assert.equal(lastUpload?.get('name'), saved.title)
  assert.equal(lastUpload?.get('description'), saved.description)
  const readNotice = async () => (await c.request(routes.community.recent.href())).json()
  assert.equal(await readNotice(), null)
  await c.request(routes.stitches.status.href({ id: j.id }))
  assert.equal((await job(j.id, 1))?.state, 'complete')
  assert.equal((await job(j.id, 1))?.activityId, 500)
  // This local harness disables collection. A completed upload must respect that setting.
  assert.equal(await readNotice(), null)
  const done = (await c.page(routes.stitches.show.href({ id: j.id }))).text
  const heading = done.match(/<div class="review-heading">(.*?)<\/div>/s)![1]
  assert.match(heading, /class="complete-title"/)
  assert.match(heading, /Stitch complete\./)
  assert.match(heading, /href="https:\/\/www\.strava\.com\/activities\/500"/)
  const panel = done.match(/<aside class="finish-panel">(.*?)<\/aside>/s)![1]
  assert.match(panel, /View on Strava.*?download class="download-link">Download GPX/s)
  assert.doesNotMatch(done.match(/<div class="stats-footer">(.*?)<\/div>/s)![1], /Download/)
  await c.post(path, confirmation)
  assert.equal(uploads, before + 1)
  assert.equal((await job(j.id, 1))?.description, saved.description)
})

async function waitForBike(id: string, owner: number, attempts?: number) {
  const deadline = Date.now() + 5000
  while ((await job(id, owner))?.pendingBike?.attempts !== attempts) {
    assert.ok(Date.now() < deadline, 'The bike check did not finish')
    await new Promise((resolve) => setTimeout(resolve, 30))
  }
}

test('bike access is optional, returns to the edited preview, and cannot switch accounts', async () => {
  const c = new Client()
  await c.login(161)
  const { id } = await newJob(161, makeMerge())
  const path = routes.stitches.show.href({ id })
  const before = profileReads
  assert.match((await c.page(path)).text, /Choose a bike/)
  assert.equal(before, profileReads)
  const draft = { bikePreview: id, title: 'An afternoon out', description: 'Tea and cake' }
  async function grant(query: string) {
    const response = await c.post(routes.auth.connect.href(), draft)
    const target = new URL(response.headers.get('location')!)
    assert.match(target.searchParams.get('scope')!, /profile:read_all/)
    assert.doesNotMatch(target.href, /afternoon|cake/)
    const callback = await c.request(
      routes.auth.callback.href() + '?state=' + target.searchParams.get('state') + '&' + query,
    )
    assert.equal(callback.headers.get('location'), path + '#activity-bike')
    return (await c.page(path)).text
  }
  const cancelled = await grant('error=access_denied')
  assert.match(cancelled, /An afternoon out/)
  assert.match(cancelled, /Tea and cake/)
  assert.match(cancelled, /Choose a bike/)
  assert.equal((await job(id, 161))?.removalConfirmed, undefined)
  assert.match(await grant('code=declined'), /Choose a bike/)
  assert.equal(profileReads, before)
  scopes.push('profile:read_all')
  oauthOwner = 162
  assert.match(await grant('code=wrong'), /Choose a bike/)
  assert.equal(await account(162), undefined)
  oauthOwner = 161
  const html = await grant('code=granted')
  assert.match(html, /Use Strava default/)
  assert.match(html, /Gravel bike/)
  assert.doesNotMatch(html, /b123|b456|Old bike|Shoes|Invalid bike/)
  assert.equal(profileReads, before + 1)
})

test('a return from bike consent explains when there is no other bike without adding a permanent field', async () => {
  const c = new Client()
  await c.login(166)
  const { id } = await newJob(166, makeMerge())
  const path = routes.stitches.show.href({ id })
  const response = await c.post(routes.auth.connect.href(), {
    bikePreview: id,
    title: 'Morning',
    description: '',
  })
  const state = new URL(response.headers.get('location')!).searchParams.get('state')
  scopes.push('profile:read_all')
  const old = profileBikes
  profileBikes = []
  try {
    await c.request(routes.auth.callback.href() + '?state=' + state + '&code=granted')
    assert.match((await c.page(path)).text, /No other bikes available/)
    assert.doesNotMatch((await c.page(path)).text, /activity-bike|Choose a bike/)
  } finally {
    profileBikes = old
  }
})

test('bike options are preview-specific and survive manual confirmation without an extra profile read', async () => {
  const c = new Client()
  await c.login(163)
  const auth = (await account(163))!
  await saveAccount({ ...auth, scope: [...auth.scope, 'profile:read_all'] })
  const source = makeMerge()
  for (const part of source.records) part.activity.gear_id = 'b123'
  const { id } = await newJob(163, source)
  const path = routes.stitches.show.href({ id })
  const upload = path + '/upload'
  const html = (await c.page(path)).text
  assert.match(html, /<option[^>]*selected[^>]*>Road bike/)
  const bike = html.match(/<option value="([^"]+)"[^>]*>Gravel bike/)![1]
  const other = await newJob(163, source)
  const otherPath = routes.stitches.show.href({ id: other.id })
  for (const forged of [bike, 'b456']) {
    await c.post(otherPath + '/upload', { ...confirmation, bike: forged })
    assert.match((await c.page(otherPath)).text, /Choose a bike from this preview/)
  }
  const before = bikeUpdates.length
  await c.post(upload, { ...confirmation, bike })
  const prepared = (await c.page(path)).text
  assert.match(prepared, /<option[^>]*selected[^>]*>Gravel bike/)
  const chosen = prepared.match(/name="bike" value="([^"]+)"/)![1]
  const reads = profileReads
  deleted = true
  try {
    await c.post(upload, { ...confirmation, bike: chosen, removal: 'removed' })
    await c.request(path + '/status')
    await waitForBike(id, 163)
    assert.equal(profileReads, reads)
    assert.deepEqual(
      bikeUpdates.slice(before).map((u) => u.body),
      [{ gear_id: 'b456' }],
    )
    await c.post(otherPath + '/upload', { ...confirmation, bike: 'default', removal: 'removed' })
    assert.equal((await job(other.id, 163))?.pendingBike, undefined)
    assert.equal((await job(other.id, 163))?.state, 'processing')
  } finally {
    deleted = false
  }
})

test('bike picker skips other sports, lone matching bikes and unavailable profiles safely', async () => {
  const c = new Client()
  await c.login(164)
  const auth = (await account(164))!
  await saveAccount({ ...auth, scope: [...auth.scope, 'profile:read_all'] })
  const source = makeMerge()
  for (const part of source.records) part.activity.sport_type = 'Run'
  const run = await newJob(164, source)
  const before = profileReads
  assert.doesNotMatch((await c.page('/stitches/' + run.id)).text, /activity-bike|Choose a bike/)
  assert.equal(profileReads, before)
  for (const part of source.records) {
    part.activity.sport_type = 'GravelRide'
    part.activity.gear_id = 'b123'
  }
  const ride = await newJob(164, source)
  const old = profileBikes
  try {
    profileBikes = [{ id: 'b123', name: 'Road bike' }]
    assert.doesNotMatch((await c.page('/stitches/' + ride.id)).text, /id="bike-choice"/)
    profileBikes = null
    assert.match((await c.page('/stitches/' + ride.id)).text, /Couldn’t load your bikes/)
    await confirmTestRemoval(c, ride.id)
    await c.post('/stitches/' + ride.id + '/upload', confirmation)
    assert.equal((await job(ride.id, 164))?.pendingBike?.id, 'b123')
  } finally {
    profileBikes = old
  }
})

test('a confirmed ride keeps its original bike once, even with competing status checks', async () => {
  const c = new Client()
  await c.login(61)
  activityOverrides = { 101: { gear_id: 'b9876' }, 102: { gear_id: 'b9876' } }
  const before = bikeUpdates.length
  try {
    const created = await c.post('/stitches', { activities: ['102', '101'] })
    const target = created.headers.get('location')!
    const id = target.split('/').at(-1)!
    assert.doesNotMatch((await c.page(target)).text, /b9876/)
    await confirmTestRemoval(c, id)
    await c.post(routes.stitches.upload.href({ id }), { ...confirmation, gear_id: 'b222' })
    assert.equal(lastUpload?.has('gear_id'), false)
    const sql = await server.getWorker().getDurableObjectStorage('ATHLETES', { name: '61' })
    const [row] = await sql.exec('SELECT metadata FROM jobs WHERE id=?', id)
    assert.doesNotMatch(String(row.metadata), /b9876/)
    const pending = unseal<import('../data/store.ts').JobMetadata>(
      String(row.metadata),
      Buffer.from(secrets.TOKEN_ENCRYPTION_KEY, 'base64'),
    )
    assert.equal(pending.state, 'processing')
    assert.equal(pending.pendingBike?.id, 'b9876')
    assert.equal(bikeUpdates.length, before)
    const status = routes.stitches.status.href({ id })
    await Promise.all([c.request(status), c.request(status)])
    await waitForBike(id, 61)
    assert.doesNotMatch(await (await c.request(status)).text(), /b9876/)
    assert.equal((await job(id, 61))?.state, 'complete')
    assert.deepEqual(bikeUpdates.slice(before), [
      {
        path: '/api/v3/activities/500',
        body: { gear_id: 'b9876' },
        auth: 'Bearer secret-access-61',
      },
    ])
  } finally {
    activityOverrides = {}
  }
})

test('the bike is set even if the athlete closes Stitch before the first status poll', async () => {
  const c = new Client()
  await c.login(63)
  const source = makeMerge()
  for (const { activity } of source.records) activity.gear_id = 'b654'
  const { id } = await newJob(63, source)
  const before = bikeUpdates.length
  await confirmTestRemoval(c, id)
  await c.post(routes.stitches.upload.href({ id }), confirmation)
  // Bring the fallback alarms forward without sending a browser status request.
  const runCheck = async () => {
    const pending = (await job(id, 63))?.pendingBike
    assert.ok(pending && pending.checkAt > Date.now())
    await repo(63).patchJob(id, 63, { pendingBike: { ...pending, checkAt: Date.now() } })
  }
  try {
    uploadMode = 'delayed'
    await runCheck()
    await waitForBike(id, 63, 1)
    assert.equal(bikeUpdates.length, before)
  } finally {
    uploadMode = 'success'
  }
  await runCheck()
  await waitForBike(id, 63)
  assert.deepEqual(bikeUpdates.slice(before), [
    { path: '/api/v3/activities/500', body: { gear_id: 'b654' }, auth: 'Bearer secret-access-63' },
  ])
  await c.request(routes.stitches.status.href({ id }))
  assert.equal((await job(id, 63))?.state, 'complete')
  assert.equal((await job(id, 63))?.pendingBike, undefined)
  assert.equal(bikeUpdates.length, before + 1)
})

test('a rejected bike on an immediate upload leaves the new ride complete and cannot resubmit', async () => {
  const c = new Client()
  await c.login(62)
  const source = makeMerge()
  for (const { activity } of source.records) activity.gear_id = 'b321'
  const { id } = await newJob(62, source)
  const path = routes.stitches.upload.href({ id })
  const before = uploads
  const updates = bikeUpdates.length
  uploadMode = 'immediate'
  bikeStatus = 400
  try {
    await confirmTestRemoval(c, id)
    await c.post(path, confirmation)
    await waitForBike(id, 62)
    await c.post(path, confirmation)
    assert.equal(uploads, before + 1)
    assert.equal((await job(id, 62))?.state, 'complete')
    assert.deepEqual(bikeUpdates.slice(updates), [
      {
        path: '/api/v3/activities/501',
        body: { gear_id: 'b321' },
        auth: 'Bearer secret-access-62',
      },
    ])
  } finally {
    uploadMode = 'success'
    bikeStatus = 200
  }
})

test('duplicate uploads and disconnects cancel any bike assignment', async () => {
  const c = new Client()
  await c.login(64)
  const source = makeMerge()
  for (const { activity } of source.records) activity.gear_id = 'b654'
  const { id } = await newJob(64, source)
  const path = routes.stitches.upload.href({ id })
  const before = bikeUpdates.length
  const sql = await server.getWorker().getDurableObjectStorage('ATHLETES', { name: '64' })
  const checks = () => sql.exec('SELECT job FROM bike_checks')
  try {
    uploadMode = 'duplicate'
    await confirmTestRemoval(c, id)
    await c.post(path, confirmation)
    assert.equal((await job(id, 64))?.state, 'duplicate')
    assert.deepEqual(await checks(), [])
  } finally {
    uploadMode = 'success'
  }
  await confirmTestRemoval(c, id)
  await c.post(path, confirmation)
  assert.equal((await checks()).length, 1)
  await c.post(routes.auth.disconnect.href(), {})
  assert.deepEqual(await checks(), [])
  assert.equal(bikeUpdates.length, before)
})

test('mixed bikes and missing gear leave Strava defaults alone even with a forged bike field', async () => {
  const c = new Client()
  await c.login(65)
  const before = bikeUpdates.length
  for (const gear of ['b789', null]) {
    const source = makeMerge()
    source.records[0].activity.gear_id = 'b123'
    source.records[1].activity.gear_id = gear
    const { id } = await newJob(65, source)
    await confirmTestRemoval(c, id)
    await c.post(routes.stitches.upload.href({ id }), { ...confirmation, gear_id: 'b123' })
    assert.equal((await job(id, 65))?.pendingBike, undefined)
    await c.request(routes.stitches.status.href({ id }))
    assert.equal((await job(id, 65))?.state, 'complete')
  }
  assert.equal(bikeUpdates.length, before)
})

test('concurrent status transitions identify one completion and reject late outcomes', async () => {
  const c = new Client()
  await c.login(6)
  const j = await newJob(6, makeMerge())
  await repo(6).patchJob(j.id, 6, { state: 'processing', uploadId: 123 })
  const results = await Promise.all([
    repo(6).patchJob(j.id, 6, { state: 'complete', activityId: 500 }, 'processing'),
    repo(6).patchJob(j.id, 6, { state: 'complete', activityId: 500 }, 'processing'),
  ])
  assert.equal(results.filter(Boolean).length, 1)
  assert.equal(await repo(6).patchJob(j.id, 6, { state: 'failed' }, 'processing'), undefined)
  assert.equal((await job(j.id, 6))?.state, 'complete')
})
test('duplicate retries verify removal again and upload directly from the final confirmation', async () => {
  const c = new Client()
  await c.login()
  uploadMode = 'duplicate'
  deleted = false
  const j = await newJob(1, makeMerge()),
    path = routes.stitches.upload.href({ id: j.id })
  const description = 'First part\nSecond part\nAdded in Stitch: a lovely ride ☀️'
  await confirmTestRemoval(c, j.id)
  await c.post(path, { ...confirmation, description })
  assert.equal((await job(j.id, 1))?.state, 'duplicate')
  assert.equal((await job(j.id, 1))?.removalConfirmed, false)
  assert.equal(lastUpload?.get('description'), description)
  assert.equal((await job(j.id, 1))?.description, description)
  const before = uploads
  await c.post(path, confirmation)
  assert.equal(uploads, before)
  await c.post(path, { ...confirmation, removal: 'removed' })
  assert.ok(!(await job(j.id, 1))?.removalConfirmed)
  const backup = await c.request(routes.stitches.backup.href({ id: j.id })),
    files = unzipSync(new Uint8Array(await backup.arrayBuffer()))
  assert.equal(JSON.parse(strFromU8(files['activities.json'])).description, description)
  await c.post(path, { ...confirmation, removal: 'removed' })
  assert.ok(!(await job(j.id, 1))?.removalConfirmed)
  deleted = true
  uploadMode = 'success'
  try {
    await c.post(path, { ...confirmation, removal: 'removed' })
    assert.equal((await job(j.id, 1))?.removalConfirmed, true)
    assert.equal((await job(j.id, 1))?.state, 'processing')
    assert.equal(uploads, before + 1)
    assert.equal(lastUpload?.get('description'), description)
  } finally {
    deleted = false
  }
})
test('uncertain uploads cannot be silently retried; refresh and deauthorization work', async () => {
  const c = new Client()
  await c.login()
  uploadMode = 'timeout'
  const j = await newJob(1, makeMerge()),
    path = routes.stitches.upload.href({ id: j.id })
  const value = (await account(1))!
  await confirmTestRemoval(c, j.id)
  await saveAccount({ ...value, expires_at: 0 })
  const previousRefresh = refreshes
  await c.post(path, confirmation)
  assert.equal(refreshes, previousRefresh + 1)
  assert.equal((await job(j.id, 1))?.state, 'unknown')
  const before = uploads
  await c.post(path, confirmation)
  assert.equal(uploads, before)
  deauthorized = true
  const response = await c.request('/webhooks/strava', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      subscription_id: 99,
      owner_id: 1,
      object_type: 'athlete',
      aspect_type: 'update',
      updates: { authorized: 'false' },
    }),
  })
  assert.equal(response.status, 200)
  assert.equal(await account(1), undefined)
  assert.equal(await job(j.id, 1), undefined)
  assert.equal(permittedGet('/activities/123'), true)
  assert.equal(permittedGet('/athlete/activities?per_page=30&page=1'), true)
  assert.equal(permittedGet('/activities/123/delete'), false)
  const crossOrigin = await worker.fetch('http://attacker.test/')
  assert.equal(crossOrigin.status, 403)
})

test('Worker serves bundled assets, rejects oversized requests, and keeps private files inaccessible', async () => {
  const script = await worker.fetch(origin + '/client/workspace.js')
  assert.equal(script.status, 200)
  assert.match(script.headers.get('content-type')!, /javascript/)
  assert.ok(!(await script.text()).includes('STRAVA_CLIENT_SECRET'))
  for (const path of ['/.env.local', '/.dev.vars', '/app/data/store.ts', '/db/stitch.sqlite'])
    assert.equal((await worker.fetch(origin + path)).status, 404)
  const tooLarge = await worker.fetch(origin + '/stitches', {
    method: 'POST',
    body: 'x'.repeat(65537),
    redirect: 'manual',
  })
  assert.equal(tooLarge.status, 413)
})

test('matching samples at fractional seconds survive preview storage and FIT download', async () => {
  const c = new Client()
  await c.login(57)
  const before = uploads
  streamOverrides = {
    101: {
      time: { data: [0, 1.125, 1.125, 10] },
      cadence: { data: [80, 83, null, 85] },
      heartrate: { data: [100, null, 101, 102] },
    },
  }
  try {
    const created = await c.post('/stitches', { activities: ['102', '101'] })
    const target = created.headers.get('location')!
    assert.match(target, /^\/stitches\/.+/)
    const { text } = await c.page(target)
    assert.match(text, /combined matching readings/)
    assert.match(text, /6 distinct samples/)
    const download = await c.request(
      routes.stitches.download.href({ id: target.split('/').at(-1)! }),
    )
    const decoder = new Decoder(Stream.fromByteArray(new Uint8Array(await download.arrayBuffer())))
    assert.ok(decoder.checkIntegrity())
    const { messages, errors } = decoder.read()
    assert.deepEqual(errors, [])
    assert.equal(messages.recordMesgs?.length, 6)
    const point = messages.recordMesgs![1]
    assert.equal(point.time128, 0.125)
    assert.equal(point.cadence, 83)
    assert.equal(point.heartRate, 101)
    assert.equal(uploads, before)
  } finally {
    streamOverrides = {}
  }
})

test('unrepresentable FIT values stop before any preview or upload', async () => {
  const c = new Client()
  await c.login(55)
  const before = uploads
  streamOverrides = { 101: { time: raw.time, heartrate: { data: [90, 255, 126] } } }
  try {
    const rejected = await c.post('/stitches', { activities: ['101', '102'] })
    assert.equal(rejected.headers.get('location'), '/')
    assert.match((await c.page()).text, /heart rate cannot be represented in FIT/)
    assert.deepEqual(await repo(55).jobs(55), [])
    assert.equal(uploads, before)
  } finally {
    streamOverrides = {}
  }
})

test('a local file preparation failure after confirmation never sends an upload or marks the result unknown', async () => {
  const c = new Client()
  await c.login(56)
  // Simulate an old saved preview that the current encoder cannot represent.
  const data = { time: raw.time, temp: { data: [111, 127, 111] } }
  const source = merge([recording(detail(101, 56), data), recording(detail(102, 56), data)])
  const { id } = await newJob(56, source)
  await confirmTestRemoval(c, id)
  const before = uploads
  const response = await c.post(routes.stitches.upload.href({ id }), confirmation)
  assert.equal(response.status, 303)
  assert.equal(uploads, before)
  const saved = await job(id, 56)
  assert.equal(saved?.state, 'failed')
  assert.match(saved?.error ?? '', /No upload was sent/)
})

test('legacy encrypted previews remain readable and edits do not transfer recordings again', async () => {
  const c = new Client()
  await c.login(54)
  const legacy = await newJob(54, makeMerge())
  assert.equal('merge' in legacy, false)
  const edit = await repo(54).patchJob(legacy.id, 54, { title: 'Edited' })
  assert.ok(edit && !('merge' in edit))
  const url = routes.stitches.download.href({ id: legacy.id })
  const file = await c.request(url)
  assert.equal(file.status, 200)
  const xml = await file.text()
  assert.match(xml, /<name>Edited<\/name>/)
  assert.equal((xml.match(/<trkpt /g) ?? []).length, 6)
})

test('maximum-size GPS previews survive restarts, downloads, backups and confirmed uploads', async () => {
  const c = new Client()
  await c.login(3)
  longRide = true
  const response = await c.post('/stitches', { activities: ['101', '102'] })
  longRide = false
  const id = response.headers.get('location')!.split('/').at(-1)!
  assert.notEqual(id, '')
  const sql = await server.getWorker().getDurableObjectStorage('ATHLETES', { name: '3' })
  const chunks = await sql.exec('SELECT length(payload) AS size FROM chunks WHERE job=?', id)
  assert.ok(chunks.length > 1)
  assert.ok(chunks.reduce((n, row) => n + Number(row.size), 0) < 24_000_000)
  uploadMode = 'success'
  await c.post(routes.stitches.upload.href({ id }), {
    ...confirmation,
    title: 'My edited ride',
    description: 'The full route\nWith a coffee stop ☕',
  })
  await server.getWorker().evictDurableObject('ATHLETES', { name: '3' })
  assert.equal((await job(id, 3))?.merge.pointCount, maxPoints)
  assert.equal((await job(id, 3))?.description, 'The full route\nWith a coffee stop ☕')
  const zip = await c.request(routes.stitches.backup.href({ id: id }))
  assert.equal(zip.status, 200)
  const files = unzipSync(new Uint8Array(await zip.arrayBuffer()))
  const xml = strFromU8(files['stitched-activity.gpx'])
  assert.equal((xml.match(/<trkpt /g) ?? []).length, maxPoints)
  assert.equal((xml.match(/<gpxtpx:hr>120<\/gpxtpx:hr>/g) ?? []).length, maxPoints)
  assert.equal(
    (strFromU8(files['original-101.gpx']).match(/<trkpt /g) ?? []).length,
    maxPoints * 0.75,
  )
  assert.equal(
    (strFromU8(files['original-102.gpx']).match(/<trkpt /g) ?? []).length,
    maxPoints * 0.25,
  )
  const downloaded = await c.request(routes.stitches.download.href({ id }))
  assert.equal(downloaded.status, 200)
  assert.equal(await downloaded.text(), xml)
  const page = await c.page(routes.stitches.show.href({ id }))
  assert.equal(page.response.status, 200)
  assert.match(page.text, /200,000 recorded samples/)
  deleted = true
  try {
    await c.post(routes.stitches.confirmRemoval.href({ id }), { confirm: 'removed' })
    const uploaded = await c.post(routes.stitches.upload.href({ id }), confirmation)
    assert.equal(uploaded.status, 303)
    assert.equal(lastUpload?.get('data_type'), 'gpx.gz')
    const file = lastUpload?.get('file') as File
    assert.equal(file.name, 'stitched.gpx.gz')
    assert.equal(file.type, 'application/gzip')
    const uploadedXml = await new Response(
      file.stream().pipeThrough(new DecompressionStream('gzip')),
    ).text()
    assert.equal((uploadedXml.match(/<trkpt /g) ?? []).length, maxPoints)
    assert.equal((uploadedXml.match(/<trkseg>/g) ?? []).length, 2)
    assert.equal(uploadedXml, xml.replaceAll('My edited ride', confirmation.title))
  } finally {
    deleted = false
  }
  await c.request(routes.stitches.status.href({ id }))
  assert.equal((await job(id, 3))?.state, 'complete')
  await repo(3).patchJob(id, 3, { state: 'processing' })
  const saved = await job(id, 3)
  assert.equal(saved?.state, 'complete')
  assert.equal(await repo(3).claimUpload(id, 3, 'Again'), undefined)
})

test('oversized selections still fail before a preview or upload is created', async () => {
  const c = new Client()
  await c.login(17)
  const data = Array.from({ length: maxPoints / 2 + 1 }, (_, i) => i)
  streamOverrides = { 101: { time: { data } }, 102: { time: { data } } }
  const before = uploads
  try {
    const response = await c.post('/stitches', { activities: ['101', '102'] })
    assert.equal(response.status, 303)
    assert.equal(response.headers.get('location'), '/')
    assert.match((await c.page()).text, /up to 200,000 recorded samples/)
    assert.deepEqual(await repo(17).jobs(17), [])
    assert.equal(uploads, before)
  } finally {
    streamOverrides = {}
  }
})

test('Strava webhook verification accepts an empty GET body and rejects the wrong token', async () => {
  const query = new URLSearchParams({
    'hub.mode': 'subscribe',
    'hub.verify_token': secrets.STRAVA_WEBHOOK_VERIFY_TOKEN,
    'hub.challenge': 'test-challenge',
  })
  const verified = await worker.fetch(origin + '/webhooks/strava?' + query, {
    headers: { 'Content-Length': '0' },
  })
  assert.equal(verified.status, 200)
  assert.deepEqual(await verified.json(), { 'hub.challenge': 'test-challenge' })
  query.set('hub.verify_token', 'wrong')
  assert.equal((await worker.fetch(origin + '/webhooks/strava?' + query)).status, 404)
})

test('a forged deauthorization notification cannot erase a connected athlete', async () => {
  const c = new Client()
  deauthorized = false
  await c.login(4)
  const response = await c.request('/webhooks/strava', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      subscription_id: 99,
      owner_id: 4,
      object_type: 'athlete',
      aspect_type: 'update',
      updates: { authorized: 'false' },
    }),
  })
  assert.equal(response.status, 200)
  assert.ok(await account(4))
})

test('local pages, authenticated previews, downloads, and errors stay out of search', async () => {
  const c = new Client()
  for (const path of [
    '/',
    '/privacy',
    '/guides/merge-strava-activities',
    '/example',
    '/example/download',
    '/missing',
    '/stitches/private-id',
  ]) {
    const response = await c.request(path)
    assert.match(response.headers.get('x-robots-tag')!, /noindex/)
    if (response.headers.get('content-type')?.includes('text/html'))
      assert.match(await response.text(), /name="robots" content="noindex, nofollow"/)
  }
  const guide = await c.page('/guides/merge-strava-activities')
  assert.equal(guide.response.status, 200)
  assert.match(guide.text, /up to 200,000 recorded samples/)
  const garmin = await c.page(routes.garminGuide.href())
  assert.match(garmin.text, /up to 200,000 recorded samples/)
  assert.doesNotMatch(guide.text, /modulepreload/)
  assert.deepEqual(
    [...guide.text.matchAll(/type="module" src="([^"]+)"/g)].map((match) => match[1]),
    ['/client/language.js'],
  )
  assert.match(guide.text, /href="https:\/\/stravastitch.com\/guides\/merge-strava-activities"/)
  const xml = await c.request('/sitemap.xml')
  assert.equal(xml.headers.get('set-cookie'), null)
  assert.doesNotMatch(await xml.text(), /<loc>/)
  assert.match(await (await c.request('/robots.txt')).text(), /Disallow: \//)
})

test('photo backups paginate, enforce ownership and keep URLs and tokens out of the browser manifest', async () => {
  const client = new Client()
  await client.login(41)
  const entry = (i: number) => ({
    activity_id: 101,
    unique_id: `photo-${i}`,
    urls: { '2048': `https://dgtzuqphqg23d.cloudfront.net/${i}.jpg` },
  })
  try {
    activityOverrides = { 101: { total_photo_count: 31 }, 102: { total_photo_count: 0 } }
    photoEntries = { 101: Array.from({ length: 31 }, (_, i) => entry(i)) }
    const j = await newJob(41, makeMerge())
    const result = await client.request(routes.stitches.photos.href({ id: j.id }))
    assert.equal(result.status, 200)
    assert.match(result.headers.get('cache-control')!, /no-store/)
    const text = await result.text()
    assert.doesNotMatch(text, /cloudfront|secret-access|secret-refresh|latitude|longitude/)
    const manifest = JSON.parse(text)
    assert.equal(manifest.expected, 31)
    assert.equal(manifest.complete, true)
    assert.equal(manifest.items.length, 31)
    const photoPath = routes.stitches.photo.href({ id: j.id, photo: manifest.items[0].key })
    assert.equal((await client.request(photoPath)).status, 200)
    const stranger = new Client()
    assert.equal((await stranger.request(photoPath)).status, 404)
    await stranger.login(42)
    assert.equal((await stranger.request(photoPath)).status, 404)
    assert.equal((await stranger.request(routes.stitches.photos.href({ id: j.id }))).status, 404)
    assert.equal(
      (await client.request(routes.stitches.photo.href({ id: j.id, photo: 'not-in-manifest' })))
        .status,
      404,
    )
  } finally {
    activityOverrides = {}
    photoEntries = {}
  }
})

test('missing photos, foreign media, unknown counts and upstream failures cannot become complete backups', async () => {
  const client = new Client()
  await client.login(43)
  const read = async () => {
    const j = await newJob(43, makeMerge())
    return (await client.request(routes.stitches.photos.href({ id: j.id }))).json() as Promise<{
      complete: boolean
      expected: number | null
      items: unknown[]
    }>
  }
  try {
    activityOverrides = { 101: { total_photo_count: 2 }, 102: { total_photo_count: 0 } }
    photoEntries = {
      101: [
        {
          activity_id: 101,
          unique_id: 'one',
          urls: { '2048': 'https://dgtzuqphqg23d.cloudfront.net/one.jpg' },
        },
      ],
    }
    assert.equal((await read()).complete, false)
    photoEntries[101].push({
      activity_id: 999,
      unique_id: 'foreign',
      urls: { '2048': 'https://dgtzuqphqg23d.cloudfront.net/other.jpg' },
    })
    const foreign = await read()
    assert.equal(foreign.complete, false)
    assert.equal(foreign.items.length, 1)
    photoStatus = 503
    assert.equal((await read()).complete, false)
    photoStatus = 200
    activityOverrides = {}
    photoEntries = {}
    const unknown = await read()
    assert.equal(unknown.expected, null)
    assert.equal(unknown.complete, false)
    activityOverrides = { 101: { total_photo_count: 0 }, 102: { total_photo_count: 0 } }
    const empty = await read()
    assert.equal(empty.expected, 0)
    assert.equal(empty.complete, true)
  } finally {
    activityOverrides = {}
    photoEntries = {}
    photoStatus = 200
  }
})

test('Strava returns in another browser can restart safely and a stale tab cannot invalidate a newer connection', async () => {
  const original = new Client(),
    other = new Client()
  const start = async (c: Client) => {
    const response = await c.post(routes.auth.connect.href(), { source: 'reconnect' })
    assert.equal(response.status, 303)
    const state = new URL(response.headers.get('location')!).searchParams.get('state')!
    return (
      routes.auth.callback.href() + '?' + new URLSearchParams({ state, code: 'test-private-code' })
    )
  }
  await original.page()
  const old = await start(original)
  const newest = await start(original)
  const retryPage = await other.page(newest)
  assert.equal(retryPage.response.status, 400)
  assert.equal(retryPage.response.headers.get('referrer-policy'), 'strict-origin')
  assert.equal(retryPage.response.headers.get('cache-control'), 'private, no-store')
  assert.doesNotMatch(retryPage.text, /test-private-code|state=/)
  assert.equal((await other.post(routes.auth.connect.href(), {}, false)).status, 403)
  const retry = await start(other)
  assert.notEqual(retry, newest)
  assert.equal((await other.request(retry)).status, 303)
  assert.equal((await original.request(old)).status, 400)
  assert.equal((await original.request(newest)).status, 303)
  assert.equal((await original.request(newest)).status, 400)
  assert.match((await original.page()).text, /Sign out/)
})
