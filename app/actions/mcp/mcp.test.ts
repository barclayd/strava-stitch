import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import { createTestHarness } from 'wrangler'
import {
  Client as McpClient,
  StreamableHTTPClientTransport,
  type CallToolResult,
} from '@modelcontextprotocol/client'
import type { Activity, Streams } from '../stitches/merge.ts'

const server = createTestHarness({
  workers: [
    {
      configPath: './wrangler.jsonc',
      secrets: {
        STRAVA_CLIENT_SECRET: 'test-client-secret',
        SESSION_SECRET: Buffer.from(randomBytes(40)).toString('hex'),
        TOKEN_ENCRYPTION_KEY: Buffer.from(randomBytes(32)).toString('base64'),
        STRAVA_WEBHOOK_VERIFY_TOKEN: 'test-hook',
      },
      vars: { STRAVA_CLIENT_ID: '123', STRAVA_WEBHOOK_SUBSCRIPTION_ID: '99' },
    },
  ],
})
const worker = server.getWorker<Env>()
await server.listen()
const env = await worker.getEnv()
const { routes } = await import('../../routes.ts')
const origin = 'http://localhost:44100'
const redirectUri = 'http://127.0.0.1:33418/callback'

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
const detail = (id: number, owner: number): Activity => ({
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
let oauthOwner = 1,
  activityOwner: number | undefined,
  uploadRequests = 0
const stravaRequests: string[] = []
const originalFetch = globalThis.fetch
globalThis.fetch = async (input, init) => {
  const url = String(input),
    method = init?.method ?? 'GET'
  if (new URL(url).hostname !== 'www.strava.com') return originalFetch(input, init)
  if (url === 'https://www.strava.com/oauth/token')
    return Response.json({
      athlete: { id: oauthOwner, firstname: 'Tester' },
      access_token: 'secret-access-' + oauthOwner,
      refresh_token: 'secret-refresh-' + oauthOwner,
      expires_at: Date.now() / 1000 + 3600,
      scope: 'read,activity:read,activity:read_all,activity:write',
    })
  stravaRequests.push(method + ' ' + new URL(url).pathname)
  if (method !== 'GET') uploadRequests++
  assert.equal(method, 'GET', 'Assistants never write to Strava')
  if (url.includes('/streams?')) return Response.json(raw)
  const match = url.match(/\/activities\/(\d+)$/)
  // Strava answers as the athlete whose token made the request.
  const caller = Number(new Headers(init?.headers).get('Authorization')?.split('-').at(-1))
  if (match) return Response.json(detail(Number(match[1]), activityOwner ?? caller))
  throw new Error('Unexpected network request ' + url)
}
after(async () => {
  globalThis.fetch = originalFetch
  await server.close()
})

/** A browser with a real cookie jar: the consent page sets a second, consent-binding cookie. */
// The harness's fetch and the MCP SDK's fetch use different, compatible Request types.
type HarnessInit = Parameters<typeof worker.fetch>[1]

class Browser {
  cookies = new Map<string, string>()
  csrf = ''
  async request(
    path: string,
    init: { method?: string; headers?: HeadersInit; body?: URLSearchParams } = {},
  ) {
    const headers = new Headers(init.headers)
    if (this.cookies.size)
      headers.set('cookie', [...this.cookies].map(([name, value]) => `${name}=${value}`).join('; '))
    const response = await worker.fetch(new URL(path, origin).href, {
      ...init,
      headers: Object.fromEntries(headers),
      redirect: 'manual',
    })
    for (const cookie of response.headers.getSetCookie()) {
      const [pair] = cookie.split(';'),
        index = pair.indexOf('=')
      this.cookies.set(pair.slice(0, index), pair.slice(index + 1))
    }
    return response
  }
  async page(path = '/') {
    const response = await this.request(path),
      text = await response.text()
    this.csrf = text.match(/name="_csrf" value="([^"]+)"/)?.[1] ?? this.csrf
    return { response, text }
  }
  async post(path: string, values: Record<string, string | string[]>) {
    const body = new URLSearchParams({ _csrf: this.csrf })
    for (const [k, v] of Object.entries(values))
      for (const item of Array.isArray(v) ? v : [v]) body.append(k, item)
    return this.request(path, { method: 'POST', headers: { Origin: origin }, body })
  }
  /** Connects Strava from whatever page is open, following Stitch's own return path. */
  async connect(id: number) {
    oauthOwner = id
    const start = await this.post(routes.auth.connect.href(), {})
    assert.equal(start.status, 303)
    const state = new URL(start.headers.get('location')!).searchParams.get('state')!
    const callback = await this.request(
      routes.auth.callback.href() +
        '?' +
        new URLSearchParams({
          state,
          code: 'test-code',
          scope: 'read,activity:read,activity:read_all,activity:write',
        }),
    )
    assert.equal(callback.status, 303)
    return callback.headers.get('location')!
  }
}

const pkce = () => {
  const verifier = Buffer.from(randomBytes(32)).toString('base64url')
  return { verifier, challenge: createHash('sha256').update(verifier).digest('base64url') }
}

async function register(name = 'Test assistant') {
  const response = await worker.fetch(origin + '/oauth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_name: name,
      redirect_uris: [redirectUri],
      token_endpoint_auth_method: 'none',
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
    }),
  })
  assert.equal(response.status, 201)
  return ((await response.json()) as { client_id: string }).client_id
}

function authorizePath(clientId: string, challenge: string, state = 'client-state') {
  return (
    '/oauth/authorize?' +
    new URLSearchParams({
      response_type: 'code',
      client_id: clientId,
      redirect_uri: redirectUri,
      code_challenge: challenge,
      code_challenge_method: 'S256',
      state,
      scope: 'stitches',
      resource: origin + '/mcp',
    })
  )
}

type Tokens = {
  access_token: string
  refresh_token: string
  token_type: string
  scope: string
  error?: string
}

async function token(params: Record<string, string>) {
  const response = await worker.fetch(origin + '/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params),
  })
  return { status: response.status, body: (await response.json()) as Tokens }
}

/** Runs the whole consent flow for an athlete and returns their tokens. */
async function grant(browser: Browser, athlete: number) {
  const clientId = await register()
  const { verifier, challenge } = pkce()
  let consent = await browser.page(authorizePath(clientId, challenge))
  if (!consent.text.includes('name="handle"')) {
    const back = await browser.connect(athlete)
    consent = await browser.page(back)
  }
  const handle = consent.text.match(/name="handle" value="([^"]+)"/)![1]
  const allowed = await browser.post(routes.oauth.decide.href(), { handle, decision: 'allow' })
  assert.equal(allowed.status, 303)
  const code = new URL(allowed.headers.get('location')!).searchParams.get('code')!
  const tokens = await token({
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri,
    client_id: clientId,
    code_verifier: verifier,
    resource: origin + '/mcp',
  })
  assert.equal(tokens.status, 200)
  return { ...tokens.body, clientId }
}

async function connectMcp(accessToken: string) {
  const client = new McpClient({ name: 'test', version: '1.0.0' })
  await client.connect(
    new StreamableHTTPClientTransport(new URL(origin + '/mcp'), {
      fetch: ((url: string | URL, init?: RequestInit) =>
        worker.fetch(String(url), init as HarnessInit)) as unknown as typeof fetch,
      requestInit: { headers: { Authorization: 'Bearer ' + accessToken } },
    }),
  )
  return client
}

const call = async (client: McpClient, name: string, args: Record<string, unknown> = {}) =>
  (await client.callTool({ name, arguments: args })) as CallToolResult & {
    structuredContent?: Record<string, any>
  }

test('assistants discover Stitch, but cannot reach MCP without a grant', async () => {
  const response = await worker.fetch(origin + '/mcp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  })
  assert.equal(response.status, 401)
  assert.match(
    response.headers.get('www-authenticate')!,
    /resource_metadata="http:\/\/localhost:44100\/\.well-known\/oauth-protected-resource\/mcp"/,
  )
  assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow')
  const resource = (await (
    await worker.fetch(origin + '/.well-known/oauth-protected-resource/mcp')
  ).json()) as Record<string, unknown>
  assert.equal(resource.resource, origin + '/mcp')
  assert.deepEqual(resource.authorization_servers, [origin])
  assert.deepEqual(resource.scopes_supported, ['stitches'])
  const metadata = (await (
    await worker.fetch(origin + '/.well-known/oauth-authorization-server')
  ).json()) as Record<string, any>
  assert.equal(metadata.authorization_endpoint, origin + '/oauth/authorize')
  assert.equal(metadata.token_endpoint, origin + '/oauth/token')
  assert.equal(metadata.registration_endpoint, origin + '/oauth/register')
  assert.ok(metadata.code_challenge_methods_supported.includes('S256'))
  const forged = await worker.fetch(origin + '/mcp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer 1:2:3' },
    body: '{}',
  })
  assert.equal(forged.status, 401)
})

test('consent requires a Strava connection, CSRF and the athlete’s own decision', async () => {
  const browser = new Browser()
  await browser.page()
  const clientId = await register('Evil "assistant" <script>')
  const { challenge } = pkce()
  const signedOut = await browser.page(authorizePath(clientId, challenge))
  assert.equal(signedOut.response.status, 200)
  assert.match(signedOut.response.headers.get('content-security-policy')!, /frame-ancestors 'none'/)
  assert.equal(signedOut.response.headers.get('x-frame-options'), 'DENY')
  assert.ok(!signedOut.text.includes('<script>'), 'Client names are escaped')
  assert.match(signedOut.text, /not verified/)
  assert.match(signedOut.text, /Connect Strava first/)
  assert.ok(!signedOut.text.includes('name="handle"'))
  // Signing in returns the athlete to the same request, which now asks for a decision.
  const back = await browser.connect(1)
  assert.match(back, /^\/oauth\/authorize\?/)
  assert.equal(new URL(back, origin).searchParams.get('client_id'), clientId)
  const consent = await browser.page(back)
  const handle = consent.text.match(/name="handle" value="([^"]+)"/)![1]
  assert.match(consent.text, /Upload, edit or delete anything on Strava/)
  assert.match(
    consent.response.headers.get('content-security-policy')!,
    /form-action 'self' https:\/\/www\.strava\.com http:\/\/127\.0\.0\.1:33418/,
  )
  // A forged cross-site submission and a stolen handle without the consent cookie both fail.
  const forged = await browser.request(routes.oauth.decide.href(), {
    method: 'POST',
    headers: { Origin: origin },
    body: new URLSearchParams({ handle, decision: 'allow' }),
  })
  assert.equal(forged.status, 403)
  const attacker = new Browser()
  await attacker.page()
  await attacker.connect(2)
  await attacker.page()
  const stolen = await attacker.post(routes.oauth.decide.href(), { handle, decision: 'allow' })
  assert.equal(stolen.status, 400)
  const denied = await browser.post(routes.oauth.decide.href(), { handle, decision: 'deny' })
  assert.equal(denied.status, 303)
  const target = new URL(denied.headers.get('location')!)
  assert.equal(target.origin + target.pathname, redirectUri)
  assert.equal(target.searchParams.get('error'), 'access_denied')
  assert.equal(target.searchParams.get('state'), 'client-state')
  const replay = await browser.post(routes.oauth.decide.href(), { handle, decision: 'allow' })
  assert.equal(replay.status, 400)
  const unknown = await browser.page(authorizePath('unknown-client', challenge))
  assert.equal(unknown.response.status, 400)
  assert.match(unknown.text, /can’t continue/)
})

test('an approved assistant previews owned activities and reads status, but never uploads', async () => {
  const browser = new Browser()
  await browser.page()
  const tokens = await grant(browser, 1)
  assert.equal(tokens.token_type.toLowerCase(), 'bearer')
  assert.equal(tokens.scope, 'stitches')
  const client = await connectMcp(tokens.access_token)
  const { tools } = await client.listTools()
  assert.deepEqual(tools.map((t) => t.name).sort(), [
    'list_stitches',
    'preview_stitch',
    'stitch_status',
  ])
  assert.ok(
    tools.every((t) => t.annotations?.readOnlyHint || t.annotations?.destructiveHint === false),
  )
  assert.match(client.getInstructions()!, /never upload/i)
  const before = stravaRequests.length
  const preview = await call(client, 'preview_stitch', {
    activity_ids: ['https://www.strava.com/activities/102', 101],
  })
  assert.ok(!preview.isError, JSON.stringify(preview.content))
  const summary = preview.structuredContent!
  assert.deepEqual(
    summary.activities.map((a: { id: number }) => a.id),
    [101, 102],
  )
  assert.equal((await env.ATHLETES.getByName('1').job(summary.preview_id, 1))?.assistant, true)
  assert.equal('assistant' in summary, false)
  assert.equal(summary.totals.distance_metres, 40)
  assert.equal(summary.joins.length, 1)
  assert.equal(summary.review_url, origin + routes.stitches.show.href({ id: summary.preview_id }))
  assert.ok(!JSON.stringify(preview).includes('latlng'), 'No GPS leaves Stitch')
  assert.ok(!JSON.stringify(preview).includes('51.001'), 'No GPS leaves Stitch')
  assert.deepEqual(stravaRequests.slice(before).sort(), [
    'GET /api/v3/activities/101',
    'GET /api/v3/activities/101/streams',
    'GET /api/v3/activities/102',
    'GET /api/v3/activities/102/streams',
  ])
  const status = await call(client, 'stitch_status', { preview_id: summary.preview_id })
  assert.equal(status.structuredContent!.state, 'ready')
  assert.match(status.structuredContent!.next_step, /review/i)
  const listed = await call(client, 'list_stitches')
  assert.ok(
    listed.structuredContent!.stitches.some(
      (s: { preview_id: string }) => s.preview_id === summary.preview_id,
    ),
  )
  // The athlete opens the review link in the same browser they approved from.
  const review = await browser.page(new URL(summary.review_url).pathname)
  assert.equal(review.response.status, 200)
  assert.match(review.text, /Every part, together/)
  assert.equal(uploadRequests, 0)

  activityOwner = 2
  const foreign = await call(client, 'preview_stitch', { activity_ids: ['101', '102'] })
  activityOwner = undefined
  assert.equal(foreign.isError, true)
  assert.match(JSON.stringify(foreign.content), /belong to your connected Strava account/)
  const invalid = await call(client, 'preview_stitch', {
    activity_ids: ['101', 'https://evil.example/activities/102'],
  })
  assert.equal(invalid.isError, true)
  const duplicate = await call(client, 'preview_stitch', { activity_ids: ['101', '101'] })
  assert.equal(duplicate.isError, true)

  // Another athlete's assistant cannot read this preview.
  const other = new Browser()
  await other.page()
  const otherTokens = await grant(other, 2)
  const otherClient = await connectMcp(otherTokens.access_token)
  const hidden = await call(otherClient, 'stitch_status', { preview_id: summary.preview_id })
  assert.equal(hidden.isError, true)
  await Promise.all([client.close(), otherClient.close()])
})

test('removing the Stitch connection ends every assistant grant', async () => {
  const browser = new Browser()
  await browser.page()
  const tokens = await grant(browser, 3)
  const client = await connectMcp(tokens.access_token)
  assert.equal((await client.listTools()).tools.length, 3)
  await browser.page()
  const disconnected = await browser.post(routes.auth.disconnect.href(), {})
  assert.equal(disconnected.status, 303)
  await assert.rejects(client.listTools(), /401|Unauthorized|invalid_token/i)
  const refreshed = await token({
    grant_type: 'refresh_token',
    refresh_token: tokens.refresh_token,
    client_id: tokens.clientId,
  })
  assert.equal(refreshed.status, 400)
  assert.equal(refreshed.body.error, 'invalid_grant')
})

test('a Strava deauthorisation invalidates grants approved for the old connection', async () => {
  const browser = new Browser()
  await browser.page()
  const tokens = await grant(browser, 4)
  // Strava's deauthorisation webhook erases the account without a browser session.
  await env.ATHLETES.getByName('4').forgetAccount()
  const response = await worker.fetch(origin + '/mcp', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + tokens.access_token,
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
  })
  assert.equal(response.status, 401)
  assert.match(response.headers.get('www-authenticate')!, /Reconnect Stitch/)
  // Reconnecting creates a new connection; the old grant stays revoked.
  await browser.page()
  await browser.connect(4)
  const again = await worker.fetch(origin + '/mcp', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + tokens.access_token, 'Content-Type': 'application/json' },
    body: '{}',
  })
  assert.equal(again.status, 401)
})

test('signed-out review links return to the preview after connecting Strava', async () => {
  const browser = new Browser()
  await browser.page()
  const tokens = await grant(browser, 5)
  const client = await connectMcp(tokens.access_token)
  const preview = await call(client, 'preview_stitch', { activity_ids: ['101', '102'] })
  const path = new URL(preview.structuredContent!.review_url).pathname
  await client.close()
  const phone = new Browser()
  const redirected = await phone.request(path)
  assert.equal(redirected.status, 303)
  assert.equal(redirected.headers.get('location'), '/')
  const home = await phone.page()
  assert.match(home.text, /Connect Strava to open this preview/)
  assert.equal(await phone.connect(5), path)
  // A return path is used once, and only for Stitch's own consent and preview pages.
  await phone.page()
  assert.equal(await phone.connect(5), '/')
})
