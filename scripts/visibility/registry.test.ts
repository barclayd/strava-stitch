import assert from 'node:assert/strict'
import { test } from 'node:test'
import { registry } from '../../app/actions/agents/discovery.ts'
import { findListing, isCurrentListing, latestListing, registryTerms } from './registry.ts'

const listing = {
  server: registry,
  _meta: { 'io.modelcontextprotocol.registry/official': { status: 'active', isLatest: true } },
}
const legacy = { ...listing, server: { ...registry, name: 'com.stravastitch/stitch' } }

test('the registry identifier covers all four name searches', () => {
  for (const term of registryTerms)
    assert.ok(registry.name.toLowerCase().includes(term.toLowerCase()))
  assert.ok(latestListing.endsWith('/' + encodeURIComponent(registry.name) + '/versions/latest'))
})

test('only the active public release counts, even when other listings share its endpoint', () => {
  assert.ok(isCurrentListing(listing))
  assert.ok(!isCurrentListing(legacy))
  assert.ok(!isCurrentListing({ ...listing, server: { ...registry, version: '0.0.1' } }))
  assert.ok(!isCurrentListing({ ...listing, server: { ...registry, remotes: [] } }))
  for (const [status, isLatest] of [
    ['deprecated', true],
    ['active', false],
  ]) {
    assert.ok(
      !isCurrentListing({
        ...listing,
        _meta: { 'io.modelcontextprotocol.registry/official': { status, isLatest } },
      }),
    )
  }
})

test('registry searches preserve filters across pages and reject cursor loops', async () => {
  const position = await findListing('GPX', async (url) => {
    const params = new URL(url).searchParams
    assert.equal(params.get('search'), 'GPX')
    assert.equal(params.get('version'), 'latest')
    if (!params.has('cursor'))
      return Response.json({ servers: [legacy], metadata: { nextCursor: 'a+b' } })
    assert.equal(params.get('cursor'), 'a+b')
    return Response.json({ servers: [listing], metadata: {} })
  })
  assert.equal(position, 2)
  assert.equal(
    await findListing('merge', async () => Response.json({ servers: [legacy], metadata: {} })),
    null,
  )
  await assert.rejects(
    findListing('merge', async () =>
      Response.json({
        servers: [legacy],
        metadata: { nextCursor: 'same' },
      }),
    ),
    /Repeated registry cursor/,
  )
})
