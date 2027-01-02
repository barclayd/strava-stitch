import { languages } from '../i18n/languages.ts'
import { pageLink } from '../i18n/routes.ts'
import { unzipSync } from 'fflate'
import { readFileSync } from 'node:fs'
import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import sharp from 'sharp'
import { createTestHarness } from 'wrangler'
import { createCookie } from 'remix/cookie'
import { session as sessionMiddleware } from 'remix/middleware/session'
import { createRouter } from 'remix/router'
import { createSession, type Session } from 'remix/session'
import { publicPages, publicOrigin } from '../seo.ts'
import { recordCompletion } from '../data/recent-stitch.ts'
import { basemapPath, basemapKey } from '../maps.ts'
import { guideTopics, guideTopicKeys } from '../guide-topics.ts'

// Exercise the production origin entirely inside the local Worker harness; no live account calls.
const sessionSecret = Buffer.from(randomBytes(40)).toString('hex')
const server = createTestHarness({
  workers: [
    {
      configPath: './wrangler.jsonc',
      vars: {
        APP_ORIGIN: publicOrigin,
        STRAVA_CLIENT_ID: '123',
        STRAVA_WEBHOOK_SUBSCRIPTION_ID: '99',
        ANALYTICS_ENABLED: 'true',
      },
      secrets: {
        STRAVA_CLIENT_SECRET: 'test-client-secret',
        SESSION_SECRET: sessionSecret,
        TOKEN_ENCRYPTION_KEY: Buffer.from(randomBytes(32)).toString('base64'),
        STRAVA_WEBHOOK_VERIFY_TOKEN: 'test-hook',
      },
    },
  ],
})
const worker = server.getWorker<Env>()
await server.listen()
after(() => server.close())
const get = (path: string, method = 'GET') =>
  worker.fetch(publicOrigin + path, { method, redirect: 'manual' })

// Let the middleware encode its signed expiration metadata for seeded sessions.
async function sessionCookie(storedSession: Session) {
  const router = createRouter({
    middleware: [
      sessionMiddleware(
        createCookie('stitch_session', { secrets: [sessionSecret], maxAge: 604800 }),
        {
          read: async () => storedSession,
          save: async (session) => session.id,
        },
      ),
    ],
  })
  router.get('/', () => new Response(null))
  const response = await router.fetch(publicOrigin + '/')
  return response.headers.getSetCookie()[0].split(';')[0]
}

test('basemap serves bounded immutable ranges without creating a session', async () => {
  const env = await worker.getEnv()
  assert.equal((await get(basemapPath, 'HEAD')).status, 503)
  const bytes = Uint8Array.from({ length: 256 }, (_, i) => i)
  await env.MAPS.put(basemapKey, bytes)
  const response = await worker.fetch(publicOrigin + basemapPath, {
    headers: { Range: 'bytes=16-31' },
  })
  assert.equal(response.status, 206)
  assert.equal(response.headers.get('content-range'), 'bytes 16-31/256')
  assert.equal(response.headers.get('content-length'), '16')
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), bytes.slice(16, 32))
  assert.equal(response.headers.get('set-cookie'), null)
  assert.match(response.headers.get('cache-control')!, /immutable/)
  assert.equal(response.headers.get('x-robots-tag'), 'noindex')
  const head = await get(basemapPath, 'HEAD')
  assert.equal(head.status, 200)
  assert.equal(head.headers.get('content-length'), '256')
  assert.equal(await head.text(), '')
  const clipped = await worker.fetch(publicOrigin + basemapPath, {
    headers: { Range: 'bytes=250-300', 'If-Match': head.headers.get('etag')! },
  })
  assert.equal(clipped.headers.get('content-range'), 'bytes 250-255/256')
  assert.equal((await clipped.arrayBuffer()).byteLength, 6)
  assert.equal(
    (
      await worker.fetch(publicOrigin + basemapPath, {
        headers: { Range: 'bytes=0-10', 'If-Match': '"stale"' },
      })
    ).status,
    412,
  )
  for (const range of [
    '',
    'bytes=0-',
    'bytes=-100',
    'bytes=0-2,5-7',
    'bytes=20-10',
    'bytes=0-8388608',
    'bytes=256-300',
    'bytes=9007199254740992-9007199254740993',
  ]) {
    const invalid = await worker.fetch(publicOrigin + basemapPath, {
      headers: range ? { Range: range } : {},
    })
    assert.equal(invalid.status, 416, range)
    assert.equal(invalid.headers.get('set-cookie'), null)
    assert.equal(invalid.headers.get('cache-control'), 'no-store')
  }
  assert.equal((await get(basemapPath, 'POST')).status, 405)
})

test('production pages restrict iframe embedding to danbarclay.dev without conflicting headers', async () => {
  for (const path of [...Object.values(publicPages).map((page) => page.path), '/example']) {
    const response = await get(path)
    assert.equal(response.status, 200, path)
    const directives = response.headers
      .get('content-security-policy')!
      .split(';')
      .map((directive) => directive.trim())
    assert.deepEqual(
      directives.filter((directive) => directive.startsWith('frame-ancestors')),
      ['frame-ancestors https://danbarclay.dev'],
    )
    assert.deepEqual(
      directives.filter((directive) => directive.startsWith('frame-src')),
      path === '/' || path === publicPages.video.path
        ? ['frame-src https://www.youtube-nocookie.com']
        : [],
    )
    assert.equal(response.headers.get('x-frame-options'), null)
    assert.ok(directives.includes("script-src 'self'"))
    assert.ok(directives.includes("form-action 'self' https://www.strava.com"))
  }
})

test('public production pages send complete, consistent SEO in the initial HTML', async () => {
  for (const [key, page] of Object.entries(publicPages)) {
    const response = await get(page.path)
    assert.equal(response.status, 200)
    assert.match(response.headers.get('x-robots-tag')!, /^index, follow/)
    assert.match(response.headers.get('cache-control')!, /private, no-store/)
    const html = await response.text()
    assert.equal((html.match(/rel="canonical"/g) ?? []).length, 1)
    assert.ok(html.includes(`href="${publicOrigin}${page.path}"`))
    assert.match(html, /name="robots" content="index, follow, max-image-preview:large"/)
    const [width, height] = key === 'video' ? [1920, 1080] : [1200, 630]
    assert.ok(html.includes(`property="og:image:width" content="${width}"`))
    assert.ok(html.includes(`property="og:image:height" content="${height}"`))
    assert.match(html, /name="twitter:card" content="summary_large_image"/)
    assert.equal((html.match(/<h1[ >]/g) ?? []).length, 1)
    if (!['privacy', 'terms', 'appPrivacy', 'support'].includes(key)) {
      const raw = html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)![1]
      const graph = JSON.parse(raw)['@graph']
      const type =
        key === 'home'
          ? 'WebSite'
          : key === 'video'
            ? 'VideoObject'
            : ['files', 'agents'].includes(key)
              ? 'WebPage'
              : 'Article'
      assert.ok(graph.some((item: { '@type': string }) => item['@type'] === type))
      assert.doesNotMatch(raw, /aggregateRating|FAQPage|private-id|secret-access/)
      const article = graph.find((item: { '@type': string }) => item['@type'] === 'Article')
      if (article) {
        assert.deepEqual(article.author, { '@type': 'Person', name: 'Dan Barclay' })
        assert.equal(article.publisher.name, 'Barksoft Ltd.')
        assert.match(html, /name="author" content="Dan Barclay"/)
        assert.match(html, /By <strong>Dan Barclay<\/strong>.*?[1-9]\d* min read/)
        assert.match(html, /class="guide-meta"><nav .*?<\/nav><span>Updated <time /)
        assert.match(html, /src="\/client\/guide-reader\.js" defer/)
        assert.match(html, /class="reading-progress"/)
        const modified = html.match(/property="article:modified_time" content="([^"]+)"/)![1]
        assert.equal(modified, article.dateModified, `${page.path}: article dates agree`)
        const visibleDate = html.match(/<time date[Tt]ime="([^"]+)"/)![1]
        assert.equal(visibleDate, modified.slice(0, 10), `${page.path}: visible date agrees`)
      }
    }
    if (!page.path.startsWith('/guides/'))
      assert.doesNotMatch(html, /guide-reader\.js|reading-progress/)
    if (key === 'home' || key === 'files' || key === 'agents') assert.match(html, /modulepreload/)
    else {
      assert.doesNotMatch(html, /modulepreload|src="\/client\/entry.js"/)
      assert.match(html, /src="\/client\/analytics.js"/)
    }
  }
})

test('the homepage offers a local poster and a native video link before the steps', async () => {
  const html = await (await get('/')).text()
  assert.doesNotMatch(html, /<iframe|https:\/\/www\.youtube-nocookie\.com/)
  const intro = html.split('id="how-it-works"')[1].split('<ol')[0]
  assert.match(
    intro,
    /<a data-rmx-document href="\/videos\/merge-strava-activities" [^>]*class="video-poster"/,
  )
  assert.match(intro, /<img src="\/images\/merge-video\.webp" [^>]*loading="lazy"/)
  assert.match(intro, /<time [^>]*>1:02<\/time>/)
  assert.match(intro, /href="\/videos\/merge-strava-activities"[^>]*>Video and transcript<\/a>/)
  const example = await (await get('/example')).text()
  assert.match(example, /<a data-rmx-document [^>]*href="\/#how-it-works"/)
})

test('the video page pairs the public advert with a server-rendered transcript', async () => {
  const path = publicPages.video.path
  for (const source of ['/', publicPages.guide.path]) {
    const page = await (await get(source)).text()
    // A full navigation applies the video page's frame policy, including from a Remix page.
    assert.match(page, /<a data-rmx-document [^>]*href="\/videos\/merge-strava-activities"/)
  }
  const html = await (await get(path)).text()
  const raw = html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)![1]
  const [video] = JSON.parse(raw)['@graph']
  assert.equal(video.mainEntityOfPage, publicOrigin + path)
  assert.equal(video.embedUrl, 'https://www.youtube-nocookie.com/embed/6XGRaPMLKyQ')
  assert.equal(video.duration, 'PT1M2S')
  assert.equal(video.uploadDate, '2026-12-13')
  assert.ok(html.includes('src="' + video.embedUrl + '"'))
  assert.match(html, /<iframe [^>]*referrerpolicy="strict-origin-when-cross-origin"/i)
  assert.ok(html.includes(`property="og:image" content="${video.thumbnailUrl}"`))
  const thumbnail = await worker.fetch(video.thumbnailUrl)
  assert.equal(thumbnail.status, 200)
  assert.equal(thumbnail.headers.get('content-type'), 'image/jpeg')
  assert.equal(thumbnail.headers.get('x-robots-tag'), null)
  const transcript = html.match(
    /<details id="transcript"><summary>Read transcript<\/summary>(.*?)<\/details>/s,
  )![1]
  const paragraphs = [...transcript.matchAll(/<h2>.*?<\/h2><p>(.*?)<\/p>/gs)].map(
    (match) => match[1],
  )
  assert.equal(paragraphs.join(' '), video.transcript)
  assert.match(video.transcript, /^You went for one ride\..*Try it free at stravastitch\.com\.$/)
  assert.match(transcript, /watch\?v=6XGRaPMLKyQ&amp;t=41s/)
  assert.match(html, /href="\/example"/)
  assert.ok(html.includes('href="' + publicPages.guide.path + '"'))
})

test('analytics supports every page without exposing paths, and respects browser opt-outs', async () => {
  for (const [path, page] of [
    ['/', 'home'],
    ['/example', 'example'],
    ['/guides/merge-strava-activities', 'guide'],
    [publicPages.video.path, 'video'],
    [publicPages.agents.path, 'agents'],
    [publicPages.files.path, 'files'],
    ['/privacy', 'privacy'],
    ['/app-privacy', 'appPrivacy'],
    ['/support', 'support'],
    ['/terms', 'terms'],
    ...guideTopicKeys.map((key) => [guideTopics[key].path, key]),
  ]) {
    const html = await (await get(path + '?private-query=never-collect')).text()
    assert.match(html, new RegExp(`name="stitch-analytics" content="${page}"`))
    assert.match(html, /data-render="[a-f0-9-]+"/)
    assert.equal((html.match(/src="\/client\/analytics.js"/g) ?? []).length, 1)
    const headResources = [
      ...html.slice(0, html.indexOf('</head>')).matchAll(/<(?:link|meta|script)\b[^>]*>/g),
    ]
    assert.match(headResources.at(-1)![0], /data-rmx-key="site-styles"/)
  }
  for (const headers of [
    { DNT: '1' },
    { 'Sec-GPC': '1' },
    { Cookie: 'stitch_analytics_opt_out=1' },
  ]) {
    const response = await worker.fetch(publicOrigin + '/', { headers })
    assert.doesNotMatch(await response.text(), /stitch-analytics|\/client\/analytics.js/)
  }
  const response = await worker.fetch(publicOrigin + '/analytics', {
    method: 'POST',
    headers: { Origin: publicOrigin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ event: 'page_view', page: 'home', placement: 'unknown' }),
  })
  assert.equal(response.status, 204)
  assert.equal(response.headers.get('set-cookie'), null)
})

test('guides open with a sample and end with a protected connection or return action', async () => {
  const env = await worker.getEnv()
  const session = createSession()
  session.set('athleteId', 7654321)
  session.set('connectionId', 'guide')
  await env.ATHLETES.getByName('7654321').saveAccount({
    id: 7654321,
    connectionId: 'guide',
    firstname: 'Guide tester',
    scope: ['read', 'activity:read_all'],
    access_token: 'test-access',
    refresh_token: 'test-refresh',
    expires_at: Date.now() / 1000 + 3600,
  })
  await env.SESSIONS.getByName(createHash('sha256').update(session.id).digest('hex')).save(
    session.data,
  )
  const cookie = await sessionCookie(session)
  for (const path of [
    publicPages.guide.path,
    ...guideTopicKeys.map((key) => guideTopics[key].path),
  ]) {
    const page = await get(path)
    const anonymousCookie = page.headers
      .getSetCookie()
      .map((value) => value.split(';')[0])
      .join('; ')
    const anonymous = await page.text()
    const opening = anonymous.match(/<header class="guide-heading">(.*?)<\/header>/s)![1]
    assert.doesNotMatch(opening, /<form/)
    assert.match(opening, /Try the example/)
    assert.match(opening, /No account needed/)
    const sample = opening.match(
      /href="(\/example[^"]*)" data-funnel="example_click" data-funnel-placement="guide_intro"/,
    )![1]
    const closing = /<aside [^>]*class="guide-finish">(.*?)<\/aside>/s
    const finish = anonymous.match(closing)![1]
    assert.ok(finish.includes('href="' + sample + '"'))
    assert.match(finish, /data-funnel="example_click" data-funnel-placement="guide"/)
    assert.match(finish, /Your originals stay untouched/)
    assert.ok(anonymous.indexOf('</article>') < anonymous.indexOf(finish))
    const form = finish.match(
      /<form data-rmx-document method="post" action="\/auth\/strava">(.*?)<\/form>/s,
    )![1]
    const csrf = form.match(/name="_csrf" value="([^"]+)"/)![1]
    assert.match(form, /name="source" value="guide"/)
    assert.match(form, /data-funnel="connect_click" data-funnel-placement="guide"/)
    assert.equal((anonymous.match(/action="\/auth\/strava"/g) ?? []).length, 2)
    const connect = (token: string) =>
      worker.fetch(publicOrigin + '/auth/strava', {
        method: 'POST',
        redirect: 'manual',
        headers: { Cookie: anonymousCookie, Origin: publicOrigin },
        body: new URLSearchParams({ _csrf: token, source: 'guide' }),
      })
    assert.equal((await connect('invalid')).status, 403)
    const authorized = await connect(csrf)
    assert.equal(authorized.status, 303)
    const destination = new URL(authorized.headers.get('location')!)
    assert.equal(
      destination.origin + destination.pathname,
      'https://www.strava.com/oauth/authorize',
    )
    assert.match(destination.searchParams.get('state')!, /^[a-f0-9]{64}$/)
    assert.equal(
      destination.searchParams.get('redirect_uri'),
      publicOrigin + '/auth/strava/callback',
    )
    const response = await worker.fetch(publicOrigin + path, { headers: { Cookie: cookie } })
    const connected = await response.text()
    const connectedFinish = connected.match(closing)![1]
    assert.equal(response.status, 200)
    const returnLink = connectedFinish.match(/<a\b[^>]*data-funnel="stitch_click"[^>]*>/)![0]
    assert.match(returnLink, /href="\/"/)
    assert.match(returnLink, /data-funnel-placement="guide"/)
    assert.match(connectedFinish, />Your Activities </)
    const header = connected.match(/<header class="site-header">(.*?)<\/header>/s)![1]
    assert.match(
      header,
      /<a [^>]*href="\/"[^>]*data-funnel-placement="header"[^>]*>Your Activities<\/a>/,
    )
    assert.doesNotMatch(anonymous, /Your Activities/)
    assert.match(connected, /Guide tester/)
    assert.doesNotMatch(connected, /action="\/auth\/strava"|test-access|test-refresh|7654321/)
    assert.match(response.headers.get('x-robots-tag')!, /noindex/)
  }
  for (const path of ['/privacy', '/app-privacy', '/terms', '/support']) {
    const connected = await worker.fetch(publicOrigin + path, { headers: { Cookie: cookie } })
    assert.match(await connected.text(), /← Your Activities/)
    assert.match(await (await get(path)).text(), /← Back to Stitch/)
  }
})

test('browser exclusion is CSRF-protected, reversible, and survives sign-out', async () => {
  const cookies = new Map<string, string>()
  const send = async (path: string, body?: URLSearchParams, origin = publicOrigin) => {
    const response = await worker.fetch(publicOrigin + path, {
      method: body ? 'POST' : 'GET',
      redirect: 'manual',
      body,
      headers: { Cookie: [...cookies.values()].join('; '), Origin: origin },
    })
    for (const value of response.headers.getSetCookie()) {
      const pair = value.split(';')[0],
        name = pair.split('=')[0]
      if (/max-age=0(?:;|$)/i.test(value)) cookies.delete(name)
      else cookies.set(name, pair)
    }
    return response
  }
  const privacy = await (await send('/privacy')).text()
  const csrf = privacy.match(/name="_csrf" value="([^"]+)"/)![1]
  const values = new URLSearchParams({ _csrf: csrf, analytics: 'exclude' })
  assert.equal(
    (await send('/privacy/analytics', new URLSearchParams({ analytics: 'exclude' }))).status,
    403,
  )
  assert.equal((await send('/privacy/analytics', values, 'https://another-site.test')).status, 403)
  assert.equal(
    (await send('/privacy/analytics', new URLSearchParams({ _csrf: csrf, analytics: 'invalid' })))
      .status,
    400,
  )
  assert.equal(cookies.has('stitch_analytics_opt_out'), false)
  const excluded = await send('/privacy/analytics', values)
  assert.equal(excluded.status, 303)
  assert.equal(excluded.headers.get('location'), '/privacy#analytics')
  const preference = excluded.headers
    .getSetCookie()
    .find((value) => value.startsWith('stitch_analytics_opt_out='))!
  assert.match(preference, /stitch_analytics_opt_out=1/)
  assert.match(preference, /Max-Age=31536000/i)
  assert.match(preference, /Path=\//i)
  assert.match(preference, /SameSite=Lax/i)
  assert.match(preference, /Secure/i)
  assert.doesNotMatch(preference, /HttpOnly|Domain=/i)
  const after = await (await send('/privacy')).text()
  assert.match(after, /This browser is excluded from interaction counts/)
  assert.doesNotMatch(after, /stitch-analytics|\/client\/analytics.js/)
  assert.equal((await send('/auth/logout', new URLSearchParams({ _csrf: csrf }))).status, 303)
  const signedOut = await (await send('/privacy')).text()
  assert.match(signedOut, /This browser is excluded from interaction counts/)
  const nextCsrf = signedOut.match(/name="_csrf" value="([^"]+)"/)![1]
  const included = await send(
    '/privacy/analytics',
    new URLSearchParams({ _csrf: nextCsrf, analytics: 'include' }),
  )
  assert.equal(included.status, 303)
  assert.equal(cookies.has('stitch_analytics_opt_out'), false)
  assert.match(await (await send('/privacy')).text(), /\/client\/analytics.js/)
})

test('the homepage explains how to keep or replace the originals before uploading', async () => {
  const html = await (await get('/')).text()
  const faq = html.match(
    /<details><summary>Will Stitch delete my original activities\?<\/summary>(.*?)<\/details>/s,
  )
  assert.ok(faq)
  const answer = faq[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
  assert.match(answer, /download the file without changing anything on Strava/)
  assert.match(
    answer,
    /Continue to upload.*Nothing uploads yet.*Save your files and photos.*delete the originals yourself in Strava.*confirm.*Verify and upload to Strava/,
  )
})

test('the public example renders all phases with an initial selection and no upload action', async () => {
  for (const [path, selected] of [
    ['/', 0],
    ['/example', 1],
  ] as const) {
    const html = await (await get(path)).text()
    const tabs = [...html.matchAll(/<button\b[^>]*role="tab"[^>]*>/g)].map((match) => match[0])
    assert.equal(tabs.length, 3)
    assert.equal(tabs.filter((tab) => tab.includes('aria-selected="true"')).length, 1)
    assert.match(tabs[selected], /aria-selected="true"/)
    const panels = [...html.matchAll(/<div\b[^>]*role="tabpanel"[^>]*>/g)].map((match) => match[0])
    assert.equal(panels.length, 3)
    assert.doesNotMatch(panels[selected], /\bhidden\b/)
    assert.equal(panels.filter((panel) => /\bhidden\b/.test(panel)).length, 2)
    // Both the selection and review maps have their own non-submitting controls.
    const tools = [...html.matchAll(/<div[^>]*class="map-tools"[^>]*>(.*?)<\/div>/gs)]
    assert.equal(tools.length, 2)
    for (const [, group] of tools) {
      const buttons = [...group.matchAll(/<button type="button" aria-label="([^"]+)"/g)]
      assert.deepEqual(
        buttons.map((match) => match[1]),
        ['Zoom in', 'Zoom out', 'Reset map', 'View map fullscreen'],
      )
    }
    assert.match(html, /Out into the hills \+ The way home/)
    assert.match(html, /A quiet climb into the Peaks/)
    assert.match(html, /Back through the valley/)
    assert.match(html, /href="\/example\/download" download/)
    assert.doesNotMatch(html, /action="\/stitches\/[^" ]+\/(?:upload|removal)"/)
    assert.match(
      html,
      /<form data-rmx-document action="\/auth\/strava" method="post"><input type="hidden" name="_csrf" value="[^"]+"/,
    )
  }
})

test('production sitemap lists only public canonicals; robots and HEAD do not create sessions', async () => {
  const xml = await get('/sitemap.xml')
  assert.equal(xml.status, 200)
  assert.match(xml.headers.get('content-type')!, /application\/xml/)
  assert.equal(xml.headers.get('set-cookie'), null)
  const body = await xml.text()
  const urls = [...body.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1])
  assert.deepEqual(
    urls,
    languages.flatMap((lang) =>
      Object.values(publicPages).map((page) => publicOrigin + pageLink(page.path, lang)),
    ),
  )
  assert.doesNotMatch(body, /stitches|example|auth|localhost|staging|\?page/)
  const robot = await get('/robots.txt')
  assert.equal(robot.headers.get('set-cookie'), null)
  assert.match(await robot.text(), /Allow: \/\n\nSitemap: https:\/\/stravastitch.com\/sitemap.xml/)
  const head = await get('/sitemap.xml', 'HEAD')
  assert.equal(head.status, 200)
  assert.equal(await head.text(), '')
  const redirect = await get('/guides/merge-strava-activities/?utm_source=test')
  assert.equal(redirect.status, 308)
  assert.equal(
    redirect.headers.get('location'),
    publicOrigin + '/guides/merge-strava-activities?utm_source=test',
  )
})

test('private, noncanonical, unknown, and non-GET responses cannot acquire public indexing headers', async () => {
  for (const path of [
    '/example',
    '/example/download',
    '/stitches/private-id',
    '/stitches/private-id/backup',
    '/auth/strava/callback',
    '/missing',
    '/?page=2',
    '/images/missing.png',
  ]) {
    const response = await get(path)
    assert.match(response.headers.get('x-robots-tag')!, /noindex/)
  }
  const post = await get('/', 'POST')
  assert.match(post.headers.get('x-robots-tag')!, /noindex/)
})

test('share cards and icons are real publicly crawlable PNGs at their declared dimensions', async () => {
  for (const [path, width, height] of [
    ['/images/stitch-social.png', 1200, 630],
    ['/images/merge-guide-social.png', 1200, 630],
    ['/images/merge-guide.png', 1200, 675],
    ['/favicon-96.png', 96, 96],
    ['/apple-touch-icon.png', 180, 180],
  ] as const) {
    const response = await get(path)
    assert.equal(response.status, 200)
    assert.match(response.headers.get('content-type')!, /image\/png/)
    assert.doesNotMatch(response.headers.get('x-robots-tag') ?? '', /noindex/)
    const data = Buffer.from(await response.arrayBuffer())
    assert.equal(data.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
    assert.equal(data.readUInt32BE(16), width)
    assert.equal(data.readUInt32BE(20), height)
  }
})

test('the advertised browser and touch icons have transparent backgrounds', async () => {
  const html = await (await get('/')).text()
  const icons = [...html.matchAll(/<link [^>]*rel="(?:icon|apple-touch-icon)"[^>]*href="([^"]+)"/g)]
  assert.deepEqual(icons.map(([, href]) => new URL(href, publicOrigin).pathname).sort(), [
    '/apple-touch-icon.png',
    '/favicon-96.png',
    '/favicon.svg',
  ])
  for (const [, href] of icons) {
    const response = await get(href)
    assert.equal(response.status, 200, href)
    const { data, info } = await sharp(Buffer.from(await response.arrayBuffer()))
      .extractChannel('alpha')
      .raw()
      .toBuffer({ resolveWithObject: true })
    const { width, height } = info
    assert.ok(data.includes(255), href)
    assert.ok(data.filter((a) => a === 0).length > data.length / 2, href)
    for (let i = 0; i < width; i++) {
      assert.equal(data[i], 0, href)
      assert.equal(data[(height - 1) * width + i], 0, href)
      assert.equal(data[i * width], 0, href)
      assert.equal(data[i * width + width - 1], 0, href)
    }
  }
})

test('signed cookies honour a shorter deadline, reject expired signatures and cannot rebind to a new connection', async () => {
  const env = await worker.getEnv()
  const session = createSession()
  session.set('athleteId', 782)
  session.set('connectionId', 'active')
  const deadline = Date.now() + 60_000
  session.set('absoluteExpires', deadline)
  const store = env.SESSIONS.getByName(createHash('sha256').update(session.id).digest('hex'))
  await store.save(session.data)
  await env.ATHLETES.getByName('782').saveAccount({
    id: 782,
    connectionId: 'active',
    firstname: 'Expiry tester',
    scope: ['read'],
    access_token: 'test',
    refresh_token: 'test',
    expires_at: Date.now() / 1000 + 3600,
  })
  const cookie = createCookie('stitch_session', { secrets: [sessionSecret] })
  const visit = (Cookie: string) =>
    worker.fetch(publicOrigin + '/privacy', { headers: { Cookie, DNT: '1' } })
  const expired = await cookie.serialize(
    JSON.stringify({ value: session.id, expires: Date.now() - 1 }),
  )
  assert.doesNotMatch(await (await visit(expired.split(';')[0])).text(), /Expiry tester/)
  const active = await visit(await sessionCookie(session))
  assert.match(await active.text(), /Expiry tester/)
  const renewed = active.headers.getSetCookie().find((c) => c.startsWith('stitch_session='))!
  assert.match(renewed, /Secure/i)
  const age = Number(renewed.match(/Max-Age=(\d+)/i)?.[1])
  assert.ok(age > 0 && age <= 60)
  const signed = JSON.parse((await cookie.parse(renewed.split(';')[0]))!)
  assert.deepEqual(signed, { value: session.id, expires: deadline })
  const legacy = createSession()
  legacy.set('athleteId', 782)
  await env.SESSIONS.getByName(createHash('sha256').update(legacy.id).digest('hex')).save(
    legacy.data,
  )
  assert.doesNotMatch(await (await visit(await sessionCookie(legacy))).text(), /Expiry tester/)
})

test('an athlete session makes every public page unindexable', async (t) => {
  const original = globalThis.fetch
  t.mock.method(globalThis, 'fetch', (input: RequestInfo | URL, init?: RequestInit) =>
    String(input).startsWith('https://www.strava.com/api/v3/athlete/activities?')
      ? Response.json([])
      : original(input, init),
  )
  const session = createSession()
  session.set('athleteId', 987654321)
  session.set('connectionId', 'seo')
  const id = session.id
  const env = await worker.getEnv()
  await env.ATHLETES.getByName('987654321').saveAccount({
    id: 987654321,
    connectionId: 'seo',
    firstname: 'Tester',
    scope: ['read'],
    access_token: 'test-access',
    refresh_token: 'test-refresh',
    expires_at: Date.now() / 1000 + 3600,
  })
  await env.SESSIONS.getByName(createHash('sha256').update(id).digest('hex')).save(session.data)
  const cookie = await sessionCookie(session)
  for (const { path } of Object.values(publicPages)) {
    const response = await worker.fetch(publicOrigin + path, { headers: { Cookie: cookie } })
    assert.equal(response.status, 200)
    assert.match(response.headers.get('x-robots-tag')!, /noindex/)
    const html = await response.text()
    assert.match(html, /name="robots" content="noindex, nofollow"/)
    assert.doesNotMatch(html, /987654321/)
  }
})

test('guide contents link to the same sections on phones and desktops', async () => {
  const minutes: number[] = []
  for (const path of [
    publicPages.guide.path,
    ...guideTopicKeys.map((key) => guideTopics[key].path),
  ]) {
    const html = await (await get(path)).text()
    const contents = [...html.matchAll(/<nav aria-label="On this page"[^>]*>(.*?)<\/nav>/gs)]
    assert.equal(contents.length, 2)
    const [phone, desktop] = contents.map((match) =>
      [...match[1].matchAll(/href="#([^"]+)"/g)].map((item) => item[1]),
    )
    assert.ok(phone.length >= 2, path)
    assert.deepEqual(phone, desktop)
    assert.equal(new Set(phone).size, phone.length)
    for (const id of phone) {
      assert.ok(html.includes('id="' + id + '" tabindex="-1"'), path + '#' + id)
    }
    minutes.push(Number(html.match(/(\d+) min read/)![1]))
  }
  assert.ok(minutes[0] > Math.min(...minutes.slice(1)))
})

test('focused guides are discoverable and describe their own article and breadcrumb', async () => {
  const hub = await (await get(publicPages.guide.path)).text()
  for (const [key, topic] of Object.entries(guideTopics)) {
    assert.ok(hub.includes(`href="${topic.path}"`), key)
    const html = await (await get(topic.path)).text()
    assert.ok(html.includes(`<h1>${topic.heading}</h1>`), key)
    const graph = JSON.parse(
      html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)![1],
    )['@graph']
    const article = graph.find((item: { '@type': string }) => item['@type'] === 'Article')
    assert.equal(article.headline, topic.heading)
    assert.equal(article.url, publicOrigin + topic.path)
    const breadcrumbs = graph.find(
      (item: { '@type': string }) => item['@type'] === 'BreadcrumbList',
    ).itemListElement
    assert.deepEqual(
      breadcrumbs.map((item: { item: string }) => item.item),
      [publicOrigin + '/', publicOrigin + publicPages.guide.path, publicOrigin + topic.path],
    )
    assert.ok(html.includes(`href="${publicPages.guide.path}"`))
    const variant = await get(topic.path + '?source=test')
    assert.match(variant.headers.get('x-robots-tag')!, /noindex/)
  }
})

test('the public notice reports only the newest completion minute and expires after a day', async () => {
  const env = await worker.getEnv()
  const read = async () => {
    const response = await get('/recent-stitch')
    assert.equal(response.headers.get('set-cookie'), null)
    return response.json()
  }
  assert.equal(await read(), null)
  const now = Date.now()
  await recordCompletion(env.RECENT_STITCHES, now - 25 * 3600000)
  assert.equal(await read(), null)
  await recordCompletion(env.RECENT_STITCHES, now - 12 * 60000)
  await recordCompletion(env.RECENT_STITCHES, now - 50 * 60000)
  const result = (await read()) as { minutesAgo: number }
  assert.deepEqual(Object.keys(result), ['minutesAgo'])
  assert.ok(result.minutesAgo === 12 || result.minutesAgo === 13)
})

test('the plugin download contains only the public manifests and matching skill', async () => {
  const response = await get('/stitch-plugin.zip')
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('set-cookie'), null)
  const files = unzipSync(new Uint8Array(await response.arrayBuffer()))
  assert.deepEqual(Object.keys(files).sort(), [
    'mcp.json',
    'plugin.json',
    'skills/merge-activities/SKILL.md',
  ])
  for (const [name, bytes] of Object.entries(files))
    assert.equal(new TextDecoder().decode(bytes), readFileSync('agents/stitch/' + name, 'utf8'))
})
test('assistant links and schema are visible to web search and contain no private context', async () => {
  for (const bot of [
    'OAI-SearchBot',
    'Claude-SearchBot',
    'Googlebot',
    'ChatGPT-User',
    'Claude-User',
  ]) {
    const response = await worker.fetch(publicOrigin + '/', { headers: { 'User-Agent': bot } })
    assert.equal(response.status, 200)
    assert.match(response.headers.get('link')!, /api-catalog/)
    const html = await response.text()
    assert.match(html, /"@type":"WebApplication"/)
    assert.match(html, /href="\/agents"/)
    assert.match(html, /href="\/merge-gpx"/)
  }
  const page = await (await get('/agents')).text()
  for (const name of ['Claude', 'Codex', 'ChatGPT', 'Gemini'])
    assert.ok(page.includes('<summary>' + name + '</summary>'))
  assert.match(page, /https:\/\/stravastitch.com\/api\/mcp/)
  assert.match(page, /\/client\/sample-ride\.js/)
  assert.match(page, /Sample ride/)
})
test('public services have no session, no user context and reject private or duplicate parameters', async () => {
  const headers = {
    Cookie: 'stitch_session=private-marker',
    Authorization: 'Bearer private-marker',
  }
  for (const path of [
    '/llms.txt',
    '/openapi.json',
    '/server.json',
    '/.well-known/mcp-registry-auth',
    '/.well-known/ard.json',
    '/.well-known/api-catalog',
    '/.well-known/agent-skills/index.json',
    '/.well-known/agent-skills/merge-activities/SKILL.md',
    '/api/v1/capabilities',
    '/api/v1/requirements',
    '/api/v1/merge-plan?scenario=local_gpx',
    '/api/v1/sample-merge',
    '/api/v1/sample.gpx',
  ]) {
    const response = await worker.fetch(publicOrigin + path, { headers })
    assert.equal(response.status, 200, path)
    assert.equal(response.headers.get('set-cookie'), null)
    assert.equal(response.headers.get('access-control-allow-origin'), '*')
    assert.equal(response.headers.get('access-control-allow-credentials'), null)
    assert.match(response.headers.get('x-robots-tag')!, /noindex/)
    const body = await response.text()
    assert.doesNotMatch(body, /private-marker|client_secret|stitch_session|localhost|staging\./)
    if (path.endsWith('/mcp-registry-auth')) {
      assert.match(response.headers.get('content-type')!, /^text\/plain/)
      assert.match(body, /^v=MCPv1; k=ed25519; p=[A-Za-z0-9+/]{43}=$/)
    }
    if (path.endsWith('.gpx')) assert.equal(body.match(/<trkseg>/g)?.length, 2)
    if (path.includes('merge-plan'))
      assert.equal(JSON.parse(body).nextUrl, publicOrigin + '/merge-gpx')
    if (path.includes('sample-merge')) assert.equal(JSON.parse(body).gapSeconds, 188)
    const head = await get(path, 'HEAD')
    assert.equal(head.status, 200)
    assert.equal(await head.text(), '')
    assert.equal((await get(path, 'POST')).status, 405)
  }
  for (const path of [
    '/api/v1/merge-plan',
    '/api/v1/merge-plan?scenario=running&scenario=indoor',
    '/api/v1/merge-plan?scenario=private-marker',
    '/api/v1/merge-plan?scenario=general&id=private-marker',
    '/api/v1/sample-merge?token=private-marker',
    '/api/mcp?id=private-marker',
  ]) {
    const response = await get(path)
    assert.equal(response.status, 400)
    assert.doesNotMatch(await response.text(), /private-marker/)
  }
})
test('Worker serves real MCP without account credentials and enforces method, origin and size limits', async () => {
  const send = (body: string, origin = publicOrigin, mime = 'application/json') =>
    worker.fetch(publicOrigin + '/api/mcp', {
      method: 'POST',
      headers: {
        Origin: origin,
        'Content-Type': mime,
        Accept: 'application/json, text/event-stream',
      },
      body,
    })
  assert.equal((await get('/api/mcp')).status, 405)
  assert.equal((await send('{}', 'https://untrusted.example')).status, 403)
  assert.equal((await send('{}', publicOrigin, 'text/plain')).status, 415)
  assert.equal((await send('1'.repeat(16385))).status, 413)
  const response = await send(
    JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: 'preview_sample_merge', arguments: {} },
    }),
  )
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('set-cookie'), null)
  const result = await response.text()
  assert.match(result, /"synthetic":true/)
  assert.match(result, /"gapSeconds":188/)
  assert.doesNotMatch(result, /coordinates|latlng|stitch_session|access_token/)
})

test('anonymous calculations reject extra fields and overlarge bodies before reading account data', async () => {
  const url = publicOrigin + '/api/v1/gap'
  const send = (body: string, type = 'application/json') =>
    worker.fetch(url, { method: 'POST', headers: { 'Content-Type': type }, body })
  assert.equal((await worker.fetch(url, { method: 'OPTIONS' })).status, 204)
  assert.equal((await worker.fetch(url)).status, 405)
  assert.equal((await send('{}', 'text/plain')).status, 415)
  assert.equal((await send(' '.repeat(65537))).status, 413)
  for (const body of [
    '{',
    '{"endSeconds":12,"startSeconds":15,"url":"private-marker"}',
    '{"endSeconds":1,"startSeconds":"private-marker"}',
  ]) {
    const res = await send(body)
    assert.equal(res.status, 400)
    assert.equal(res.headers.get('set-cookie'), null)
    assert.doesNotMatch(await res.text(), /private-marker/)
  }
  const res = await send('{"endSeconds":5,"startSeconds":25}')
  assert.equal(res.status, 200)
  assert.equal(((await res.json()) as { seconds: number }).seconds, 20)
})

test('visitors and directory reviewers can reach the terms without signing in', async () => {
  const response = await get('/terms')
  assert.equal(response.status, 200)
  assert.equal((await get('/terms', 'HEAD')).status, 200)
  const html = await response.text()
  assert.match(html, /<h1>Terms of service<\/h1>/)
  assert.match(html, /Barksoft Ltd/)
  assert.ok(html.includes(publicPages.terms.updated))
  assert.ok(html.includes('href="/privacy#disconnect"'))
  assert.match(await (await get('/privacy')).text(), /id="disconnect"/)
  for (const link of ['backups', 'assistants', 'contact']) {
    assert.ok(html.includes('href="#' + link + '"'))
    assert.ok(html.includes('<h2 id="' + link + '"'))
  }
  for (const path of ['/', '/privacy', '/agents', '/merge-gpx']) {
    assert.ok((await (await get(path)).text()).includes('href="/terms"'), path)
  }
  const api = (await (await get('/openapi.json')).json()) as { info: { termsOfService: string } }
  assert.equal(api.info.termsOfService, publicOrigin + '/terms')
})

test('a download records only the preview outcome flag and excluded previews stay out of expiry counts', async () => {
  const { exampleMerge } = await import('./example.ts')
  const env = await worker.getEnv()
  const owner = 712345
  const repo = env.ATHLETES.getByName(String(owner))
  const session = createSession()
  session.set('athleteId', owner)
  session.set('connectionId', 'download')
  await env.SESSIONS.getByName(createHash('sha256').update(session.id).digest('hex')).save(
    session.data,
  )
  const Cookie = await sessionCookie(session)
  await repo.saveAccount({
    id: owner,
    connectionId: 'download',
    firstname: 'Tester',
    scope: ['activity:read_all'],
    access_token: 'test-access',
    refresh_token: 'test-refresh',
    expires_at: Date.now() / 1000 + 3600,
  })
  const saved = await repo.newJob(owner, exampleMerge, false, {
    channel: 'google',
    guide: 'rideGuide',
    format: 'gpx',
  })
  const path = publicOrigin + '/stitches/' + saved.id
  const download = await worker.fetch(path + '/download', { headers: { Cookie } })
  assert.equal(download.status, 200)
  await download.arrayBuffer()
  assert.equal((await repo.job(saved.id, owner))?.downloaded, true)
  const preview = await worker.fetch(path, { headers: { Cookie } })
  assert.equal(preview.status, 200)
  assert.doesNotMatch(await preview.text(), /rideGuide|uploadStartedAt|"downloaded":true/)
  const excluded = await worker.fetch(path, { headers: { Cookie, 'Sec-GPC': '1' } })
  assert.equal(excluded.status, 200)
  assert.equal((await repo.job(saved.id, owner))?.metrics, undefined)
  await repo.newJob(owner, exampleMerge, true, { channel: 'assistant', format: 'gpx' })
  const sql = await server.getWorker().getDurableObjectStorage('ATHLETES', { name: String(owner) })
  await sql.exec('UPDATE jobs SET created=0')
  assert.equal((await repo.jobs(owner)).length, 0)
  assert.equal((await sql.exec('SELECT job FROM chunks')).length, 0)
})

test('App Store links provide public support and privacy choices without signing in', async () => {
  const support = await (await get('/support')).text()
  const privacy = await (await get('/app-privacy')).text()
  for (const path of ['/support', '/app-privacy']) {
    assert.equal((await get(path, 'HEAD')).status, 200)
  }
  for (const html of [support, privacy]) {
    assert.match(html, /href="mailto:admin@danbarclay\.dev"/)
    assert.doesNotMatch(html, /href="tel:|<address\b/)
    for (const [, anchor] of html.matchAll(/href="#([\w-]+)"/g)) {
      assert.ok(html.includes('id="' + anchor + '"'), anchor)
    }
  }
  assert.ok(
    support.includes('https://find-and-update.company-information.service.gov.uk/company/16059631'),
  )
  assert.ok(support.includes('href="/app-privacy"'))
  assert.ok(privacy.includes('id="disconnect"'))
  assert.match(privacy, /Exclude this device from interaction counts/)
  assert.match(privacy, /Anonymous analytics/)
  assert.ok(privacy.includes('href="/privacy#disconnect"'))
  assert.ok(privacy.includes('href="/privacy#analytics"'))
  const policy = await (await get('/privacy')).text()
  for (const id of ['analytics', 'disconnect', 'support'])
    assert.ok(policy.includes('id="' + id + '"'))
  assert.ok(policy.includes('href="/app-privacy"'))
  assert.ok((await (await get('/')).text()).includes('href="/support"'))
})

test('guide samples use the matching synthetic recordings and offer no real upload', async () => {
  for (const [key, sport, gap, size, format] of [
    ['runGuide', 'run', '0:03:00', '10.0', 'GPX'],
    ['batteryGuide', 'ride', '0:03:45', '49.6', 'GPX'],
    ['indoorGuide', 'swim', '0:05:00', '1.6', 'FIT'],
    ['indoorGuide', 'indoor', '0:04:00', '19.0', 'FIT'],
  ] as const) {
    const guide = await (await get(guideTopics[key].path)).text()
    const path = '/example?sport=' + sport
    assert.ok(guide.includes('href="' + path + '"'))
    const response = await get(path + '&private-query=do-not-forward')
    assert.match(response.headers.get('x-robots-tag')!, /noindex/)
    const html = await response.text()
    assert.ok(html.includes(gap + ' between activities'))
    assert.ok(html.includes(size + '<small> km</small>'))
    assert.ok(html.includes('Download sample ' + format))
    assert.match(
      html,
      /Continue to upload.*Save your files and photos.*Confirm originals removed.*Verify and upload to Strava/s,
    )
    assert.doesNotMatch(
      html,
      /I’ve deleted these originals|action="\/stitches|do-not-forward|action="\/example/,
    )
    const download = '/example/download?sport=' + sport
    assert.ok(html.includes('href="' + download + '" download'))
    const file = await get(download)
    assert.equal(file.status, 200)
    assert.equal(
      file.headers.get('content-disposition'),
      'attachment; filename="stitch-example.' + format.toLowerCase() + '"',
    )
    if (format === 'GPX') {
      const gpx = await file.text()
      assert.equal(gpx.match(/<trkseg>/g)?.length, 2)
      const times = [...gpx.matchAll(/<time>([^<]+)<\/time>/g)].map((m) => m[1].slice(11, 19))
      assert.ok(times.includes(sport === 'run' ? '08:30:00' : '10:42:18'))
      assert.ok(times.includes(sport === 'run' ? '08:33:00' : '10:46:03'))
    } else {
      assert.match(html, /Recorded without GPS/)
      assert.doesNotMatch(html, /Endpoints are|class="route-map"|View map fullscreen/)
      const { Decoder, Stream } = await import('@garmin/fitsdk')
      const decoder = new Decoder(Stream.fromByteArray(new Uint8Array(await file.arrayBuffer())))
      assert.ok(decoder.checkIntegrity())
      const { messages, errors } = decoder.read()
      assert.deepEqual(errors, [])
      assert.equal(messages.lapMesgs?.length, 2)
      const session = messages.sessionMesgs![0]
      assert.equal(session.sport, sport === 'swim' ? 'swimming' : 'cycling')
      assert.equal(session.totalTimerTime, 2400)
      assert.equal(session.totalElapsedTime, sport === 'swim' ? 2700 : 2640)
      assert.equal(session.totalDistance, Number(size) * 1000)
      assert.ok(
        messages.recordMesgs?.every(
          (r) => r.positionLat === undefined && r.positionLong === undefined,
        ),
      )
    }
  }
  for (const query of ['sport=run&sport=ride', 'sport=__proto__', 'sport=unknown']) {
    for (const path of ['/example', '/example/download']) {
      assert.equal((await get(path + '?' + query)).status, 404)
    }
  }
})
test('the comparison documents the alternatives and the limits of the connected workflow', async () => {
  const html = await (await get(guideTopics.compareGuide.path)).text()
  for (const site of [
    'www.fitfiletools.com',
    'gotoes.org',
    'www.sporttrackmerger.com',
    'support.strava.com',
  ])
    assert.ok(html.includes('href="https://' + site + '/'))
  assert.match(html, /Stitch rejects overlaps/)
  assert.match(html, /direct Strava import/)
  assert.match(html, /local GPX merger/)
})

test('each translated public page is server-rendered, self-canonical, and reciprocal', async () => {
  for (const language of languages) {
    for (const [key, { path, title }] of Object.entries(publicPages)) {
      const local = pageLink(path, language)
      const response = await get(local)
      assert.equal(response.status, 200, local)
      assert.equal(response.headers.get('Content-Language'), language)
      assert.match(response.headers.get('X-Robots-Tag')!, /^index, follow/)
      const html = await response.text()
      assert.ok(html.includes('<html lang="' + language + '-'), local)
      assert.ok(html.includes('rel="canonical" href="' + publicOrigin + local + '"'), local)
      assert.ok(html.includes('hreflang="x-default" href="' + publicOrigin + path + '"'), local)
      for (const code of languages)
        assert.ok(
          html.includes(
            'rel="alternate" hreflang="' +
              code +
              '" href="' +
              publicOrigin +
              pageLink(path, code) +
              '"',
          ),
          local + ' ' + code,
        )
      if (language !== 'en') assert.ok(!html.includes('>' + title + '</title>'), local)
      if (key.endsWith('Guide') || key === 'guide') {
        assert.ok(html.includes('href="' + pageLink('/example', language)), local)
        const graph = JSON.parse(
          html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)![1],
        )['@graph']
        const article = graph.find((node: { headline?: string }) => node.headline)
        assert.equal(article.inLanguage.split('-')[0], language)
        assert.equal(article.url, publicOrigin + local)
        const images = publicOrigin + '/images/' + (language === 'en' ? '' : language + '/')
        assert.equal(article.image.url, images + 'merge-guide.png')
        assert.ok(
          html.includes(images + 'merge-guide-social.png') ||
            html.includes(images + 'stitch-social.png'),
        )
        if (key === 'guide')
          assert.ok(
            html.includes(
              'src="' + images.slice(publicOrigin.length) + 'guide-select-activities.webp"',
            ),
          )
      }
    }
  }
})
test('language hints do not force navigation, alter OAuth targets or expose browser headers', async () => {
  const response = await worker.fetch(publicOrigin + '/', {
    headers: { 'Accept-Language': 'es-MX,fr;q=0.3' },
  })
  const html = await response.text()
  assert.equal(response.status, 200)
  assert.match(html, /Continuar en español/)
  assert.doesNotMatch(html, /es-MX/)
  const page = await get('/es/')
  const body = await page.text()
  assert.match(body, /action="\/auth\/strava"/)
  assert.match(body, /Combina tus/)
  assert.match(body, /13,53/)
  assert.ok(page.headers.getSetCookie().some((c) => c.startsWith('stitch_language=es;')))
  assert.doesNotMatch(body, /stitch_language=es|Continuar en español/)
})

test('a unit preference overrides browser defaults without changing the language', async () => {
  for (const [locale, cookie, unit] of [
    ['en-US', '', 'mi'],
    ['fr-FR', 'stitch_units=mi', 'mi'],
    ['en-US', 'stitch_units=km', 'km'],
    ['en-GB', '', 'km'],
  ]) {
    const response = await worker.fetch(publicOrigin + '/fr/', {
      headers: { 'Accept-Language': locale, cookie },
    })
    const html = await response.text()
    assert.equal(response.headers.get('Content-Language'), 'fr')
    assert.equal(html.includes('data-units="mi"'), unit === 'mi')
    assert.ok(
      html.includes('<small>' + unit + '</small>') || html.includes('<small> ' + unit + '</small>'),
    )
  }
})
