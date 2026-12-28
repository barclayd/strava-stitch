import { z } from 'zod'
import { registry } from '../../app/actions/agents/discovery.ts'

const servers = 'https://registry.modelcontextprotocol.io/v0.1/servers'
export const latestListing = servers + '/' + encodeURIComponent(registry.name) + '/versions/latest'
export const registryTerms = ['Strava', 'Stitch', 'merge', 'GPX'] as const

// A deprecated name can still be returned for version=latest, even with the same remote.
const current = z.object({
  server: z.object({
    name: z.literal(registry.name),
    version: z.literal(registry.version),
    remotes: z.tuple([
      z.object({ type: z.literal('streamable-http'), url: z.literal(registry.remotes[0].url) }),
    ]),
  }),
  _meta: z.object({
    'io.modelcontextprotocol.registry/official': z.object({
      status: z.literal('active'),
      isLatest: z.literal(true),
    }),
  }),
})
export const isCurrentListing = (item: unknown) => current.safeParse(item).success

const page = z.object({
  servers: z.array(z.unknown()),
  metadata: z.object({ nextCursor: z.string().optional() }),
})

export async function findListing(term: string, fetchPublic: (url: string) => Promise<Response>) {
  const params = new URLSearchParams({ search: term, version: 'latest', limit: '100' })
  const seen = new Set<string>()
  let offset = 0
  while (true) {
    const response = await fetchPublic(servers + '?' + params)
    const { servers: items, metadata } = page.parse(await response.json())
    const index = items.findIndex(isCurrentListing)
    if (index >= 0) return offset + index + 1
    const cursor = metadata.nextCursor
    if (!cursor) return null
    if (seen.has(cursor)) throw new Error('Repeated registry cursor')
    seen.add(cursor)
    params.set('cursor', cursor)
    offset += items.length
  }
}
