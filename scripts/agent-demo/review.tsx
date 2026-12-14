import { createServer } from 'node:http'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { createRequestListener } from 'remix/node-fetch-server'
import { renderToString } from 'remix/ui/server'
import type { Handle } from 'remix/ui'
import { colours, duration, km, time } from '../../app/actions/public/format.ts'
import type { Merge } from '../../app/actions/stitches/merge.ts'
import type { Preview } from './preview.ts'

// Draw only the recorded segments. The two lines stop on either side of the gap.
function Course(handle: Handle<{ ride: Merge }>) {
  return () => {
    const { records } = handle.props.ride
    const points = records.flatMap((record) => record.points)
    const west = Math.min(...points.map((p) => p.lon!))
    const north = Math.max(...points.map((p) => p.lat!))
    const east = Math.max(...points.map((p) => p.lon!))
    const south = Math.min(...points.map((p) => p.lat!))
    const correction = Math.cos(((north + south) * Math.PI) / 360)
    const scale = Math.min(84 / ((east - west) * correction), 106 / (north - south))
    const x = (lon: number) => 50 + (lon - (west + east) / 2) * scale * correction
    const y = (lat: number) => 61 + ((north + south) / 2 - lat) * scale
    return (
      <svg viewBox="0 0 100 122" aria-label="Two parts of the sample ride" role="img">
        {records.map(({ activity, points }, i) => (
          <polyline
            key={activity.id}
            points={points.map((p) => `${x(p.lon!).toFixed(2)},${y(p.lat!).toFixed(2)}`).join(' ')}
            stroke={colours[i]}
            stroke-width="3.5"
            stroke-linecap="round"
            stroke-linejoin="round"
            fill="none"
          />
        ))}
        <circle
          cx={x(points[0].lon!)}
          cy={y(points[0].lat!)}
          r="4"
          stroke="#fff"
          stroke-width="2"
          fill={colours[0]}
        />
      </svg>
    )
  }
}

const headings = {
  review: 'Review your ride',
  approved: 'Upload approved',
  simulated: 'Your ride is ready',
  cancelled: 'Merge cancelled',
  expired: 'Review expired',
}

function ReviewPage(handle: Handle<{ preview: Preview }>) {
  return () => {
    const { preview } = handle.props
    const { ride, phase } = preview
    const gap = ride.joins[0]
    const receipt = preview.status()
    return (
      <html lang="en-GB">
        <head>
          <meta charSet="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          {phase === 'approved' && <meta httpEquiv="refresh" content="2" />}
          <title>Stitch · {headings[phase]}</title>
          <link rel="stylesheet" href="/review.css" />
        </head>
        <body>
          <header>
            <strong>
              <img alt="" width="30" height="30" src="/favicon.svg" /> stitch
            </strong>
            <span>Local MCP demo</span>
          </header>
          <main>
            <h1>{headings[phase]}</h1>
            {phase === 'cancelled' || phase === 'expired' ? (
              <p>No upload was made. Run the demo again for a fresh preview.</p>
            ) : (
              <>
                <p>
                  {phase === 'review'
                    ? 'Two recordings, one ride. Check the gap before approving the simulated upload.'
                    : phase === 'approved'
                      ? 'Waiting for the MCP client to send the merged GPX to the simulator.'
                      : 'The simulator received one merged GPX. Both original recordings are unchanged.'}
                </p>
                <section aria-label="Merged ride">
                  <div>
                    <strong>
                      {km(ride.distance)} <small>km</small>
                    </strong>
                    <span>{duration(ride.moving)} moving</span>
                    <span>{ride.pointCount} recorded points</span>
                  </div>
                  <Course ride={ride} />
                </section>
                <ol>
                  {ride.records.map(({ activity }, i) => (
                    <li key={activity.id}>
                      <div class="part">
                        <b>{i + 1}</b>
                        <div>
                          <strong>{activity.name}</strong>
                          <span>{time(activity.start_date)} UTC</span>
                        </div>
                        <strong>{km(activity.distance)} km</strong>
                      </div>
                      {i === 0 && (
                        <p class="gap">
                          {Math.floor(gap.seconds / 60)} min {gap.seconds % 60} sec pause ·{' '}
                          {Math.round(gap.metres!)} m unrecorded
                        </p>
                      )}
                    </li>
                  ))}
                </ol>
                {phase === 'review' && (
                  <form data-rmx-document method="post">
                    <input type="hidden" name="csrf" value={preview.csrf} />
                    <button type="submit" name="decision" value="approve">
                      Approve simulated upload
                    </button>
                    <button type="submit" name="decision" value="cancel">
                      Cancel
                    </button>
                  </form>
                )}
                {phase === 'simulated' && (
                  <a href={`/${preview.id}/ride.gpx`} download="sample-ride.gpx">
                    Download sample GPX · {Math.round(receipt.bytes! / 1024)} KB
                  </a>
                )}
                <details>
                  <summary>
                    {phase === 'simulated' ? 'View simulator receipt' : 'How this demo works'}
                  </summary>
                  <dl>
                    <dt>Sample MCP server</dt>
                    <dd>
                      Supplies two synthetic rides with {ride.records[0].points.length} points each.
                    </dd>
                    <dt>Stitch MCP server</dt>
                    <dd>Combines the recordings in time order and keeps both track segments.</dd>
                    <dt>Upload simulator</dt>
                    <dd>
                      {phase === 'simulated' ? (
                        <>
                          Received {receipt.bytes?.toLocaleString('en-GB')} bytes in memory.
                          <code>
                            SHA-256
                            <br />
                            {receipt.sha256}
                          </code>
                        </>
                      ) : phase === 'review' ? (
                        'Waiting for your approval.'
                      ) : (
                        'Waiting for the merged file.'
                      )}
                    </dd>
                  </dl>
                </details>
              </>
            )}
          </main>
          <footer>Synthetic rides only. Nothing is sent to Strava.</footer>
        </body>
      </html>
    )
  }
}

export async function startReview(current: () => Preview | undefined) {
  const files = new Map([
    ['/review.css', ['scripts/agent-demo/review.css', 'text/css']],
    ['/font.woff2', ['public/fonts/dm-sans.woff2', 'font/woff2']],
    ['/favicon.svg', ['public/favicon.svg', 'image/svg+xml']],
  ])
  let origin: string
  async function handle(request: Request) {
    const url = new URL(request.url)
    if (url.origin !== origin || request.headers.get('Host') !== url.host)
      return new Response('Invalid host', { status: 403 })
    const asset = files.get(url.pathname)
    if (asset && request.method === 'GET')
      return new Response(await readFile(asset[0]), { headers: { 'Content-Type': asset[1] } })
    const job = current()
    if (!job || !['/' + job.id, '/' + job.id + '/ride.gpx'].includes(url.pathname))
      return new Response('Preview not found', { status: 404 })
    if (url.pathname.endsWith('/ride.gpx')) {
      if (request.method !== 'GET' || !job.download)
        return new Response('Unavailable', { status: 403 })
      return new Response(job.download, {
        headers: { 'Content-Disposition': 'attachment; filename="sample-ride.gpx"' },
      })
    }
    if (request.method === 'POST') {
      if (
        request.headers.get('Origin') !== origin ||
        request.headers.get('Content-Type') !== 'application/x-www-form-urlencoded' ||
        Number(request.headers.get('Content-Length') ?? Infinity) > 256
      )
        return new Response('Invalid request', { status: 403 })
      const form = new URLSearchParams(await request.text())
      const decision = form.get('decision')
      if (form.get('csrf') !== job.csrf || (decision !== 'approve' && decision !== 'cancel'))
        return new Response('Invalid decision', { status: 403 })
      if (!job.decide(decision)) return new Response('Review closed', { status: 409 })
      return new Response(null, { status: 303, headers: { Location: url.pathname } })
    }
    if (request.method !== 'GET') return new Response('Unsupported method', { status: 405 })
    const html = await renderToString(<ReviewPage preview={job} />)
    return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
  }
  const server = createServer(
    createRequestListener(async (request) => {
      const response = await handle(request)
      response.headers.set('Cache-Control', 'no-store')
      response.headers.set('Referrer-Policy', 'same-origin')
      response.headers.set(
        'Content-Security-Policy',
        "default-src 'self'; script-src 'none'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'",
      )
      return response
    }),
  )
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('No local review address.')
  origin = 'http://127.0.0.1:' + address.port
  return { url: (id: string) => origin + '/' + id, close: () => server.close() }
}
