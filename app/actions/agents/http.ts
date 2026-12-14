import { noIndex } from '../../seo.ts'
import type { Analytics } from '../../data/analytics.ts'
import { exampleMerge } from '../example.ts'
import { mergedTitle, toGpx } from '../stitches/merge.ts'
import { service, planInput, plan, sample, capabilities } from './guide.ts'
import {
  catalog,
  links,
  manifest,
  openapi,
  readingList,
  registry,
  skill,
  skillIndex,
} from './discovery.ts'
import { handleMcp } from './server.ts'

const resources = new Map<string, () => unknown>([
  [service.openapi.href(), openapi],
  [service.index.href(), skillIndex],
  [service.catalog.href(), () => catalog],
  [service.manifest.href(), () => manifest],
  [service.registry.href(), () => registry],
  [
    service.registryAuth.href(),
    () => 'v=MCPv1; k=ed25519; p=qSm+m4XeFgnO1xalH3IrY7DEj31jXlVEd57jILFr0FE=',
  ],
  [service.capabilities.href(), () => capabilities],
  [service.skill.href(), skill],
  [service.llms.href(), readingList],
  [service.gpx.href(), () => toGpx(exampleMerge.records, mergedTitle(exampleMerge))],
])
const types = new Map([
  [service.openapi.href(), 'application/vnd.oai.openapi+json'],
  [
    service.catalog.href(),
    'application/linkset+json; profile="https://www.rfc-editor.org/info/rfc9727"',
  ],
  [service.gpx.href(), 'application/gpx+xml'],
  [service.skill.href(), 'text/markdown; charset=utf-8'],
  [service.llms.href(), 'text/plain; charset=utf-8'],
  [service.registryAuth.href(), 'text/plain; charset=utf-8'],
])
export function isService(path: string) {
  return (
    path === service.mcp.href() ||
    path === service.plan.href() ||
    path === service.sample.href() ||
    resources.has(path)
  )
}

// Deliberately no session middleware, OAuth scopes, user files or Strava calls on this surface.
export async function serveAgent(request: Request, analytics: Analytics) {
  const url = new URL(request.url),
    path = url.pathname
  const headers = {
    'X-Robots-Tag': noIndex,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
    Link: links,
  }
  const invalid = () =>
    Response.json(
      { error: 'Use only the documented parameters. Never include private data.' },
      { status: 400, headers },
    )
  if (path === service.mcp.href()) {
    if (url.search) return invalid()
    const result = await handleMcp(request, analytics)
    const response = new Response(result.body, result)
    for (const [key, value] of Object.entries(headers)) response.headers.set(key, value)
    return response
  }
  if (!['GET', 'HEAD'].includes(request.method))
    return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET, HEAD' } })
  const isPlan = path === service.plan.href()
  if (!isPlan && url.search) return invalid()
  let data: unknown
  if (isPlan) {
    const result = planInput.safeParse(Object.fromEntries(url.searchParams))
    if (!result.success || url.searchParams.size !== 1) return invalid()
    data = plan(result.data)
    analytics.track('api_plan', 'agents')
  } else if (path === service.sample.href()) {
    data = sample()
    analytics.track('api_sample', 'agents')
  } else data = await resources.get(path)!()
  const body = typeof data === 'string' ? data : JSON.stringify(data)
  return new Response(request.method === 'HEAD' ? null : body, {
    headers: {
      ...headers,
      'Access-Control-Allow-Origin': '*',
      'Content-Type': types.get(path) ?? 'application/json',
      'Cache-Control': resources.has(path) ? 'public, max-age=300' : 'no-store',
      ...(path === service.gpx.href()
        ? { 'Content-Disposition': 'attachment; filename="stitch-sample.gpx"' }
        : {}),
    },
  })
}
