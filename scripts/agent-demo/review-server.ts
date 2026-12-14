import { createServer } from 'node:http'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { createRequestListener } from 'remix/node-fetch-server'
import type { Decision } from './preview.ts'
export interface ReviewJob {
  id: string
  csrf: string
  download?: Blob
  decide(decision: Decision): boolean | Promise<boolean>
}
export async function reviewServer<Job extends ReviewJob>(
  current: () => Job | undefined,
  render: (job: Job) => Promise<string>,
) {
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
      if (!(await job.decide(decision))) return new Response('Review closed', { status: 409 })
      return new Response(null, { status: 303, headers: { Location: url.pathname } })
    }
    if (request.method !== 'GET') return new Response('Unsupported method', { status: 405 })
    const html = await render(job)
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
