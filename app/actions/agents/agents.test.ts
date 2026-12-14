import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { createHash } from 'node:crypto'
import { serveAgent } from './http.ts'
import { endpoint, plan, sample, topics, version, service } from './guide.ts'
import { registry, skill, skillIndex, manifest, openapi } from './discovery.ts'
import { publicOrigin } from '../../seo.ts'
import type { Analytics } from '../../data/analytics.ts'

for (const mode of ['legacy', { pin: '2026-07-28' }] as const) {
  test('MCP transport ' + JSON.stringify(mode) + ' exposes only the public tools', async (t) => {
    const events: unknown[] = []
    const analytics: Analytics = {
      enabled: true,
      track(...args) {
        events.push(args)
      },
    }
    const client = new Client({ name: 'test', version: '1.0.0' }, { versionNegotiation: { mode } })
    const transport = new StreamableHTTPClientTransport(new URL(endpoint), {
      fetch: async (input, init) => serveAgent(new Request(input, init), analytics),
    })
    await client.connect(transport)
    t.after(() => client.close())
    assert.equal(client.getServerVersion()?.version, version)
    const { tools } = await client.listTools()
    assert.deepEqual(tools.map((item) => item.name).sort(), [
      'plan_activity_merge',
      'preview_sample_merge',
    ])
    assert.ok(
      tools.every((t) => t.annotations?.readOnlyHint && t.annotations?.openWorldHint === false),
    )
    assert.deepEqual(
      (await client.listPrompts()).prompts.map((p) => p.name),
      ['merge_split_activity'],
    )
    const { resources } = await client.listResources()
    const { contents } = await client.readResource({ uri: resources[0].uri })
    assert.ok('text' in contents[0])
    assert.match(contents[0].text, /GPX/)
    const example = await client.callTool({ name: 'preview_sample_merge', arguments: {} })
    assert.deepEqual(example.structuredContent, sample())
    for (const scenario of topics) {
      const result = await client.callTool({ name: 'plan_activity_merge', arguments: { scenario } })
      assert.deepEqual(result.structuredContent, plan({ scenario }))
    }
    for (const args of [{ scenario: 'indoor', id: 'private-label' }, { scenario: 'unknown' }, {}]) {
      const invalid = await client
        .callTool({ name: 'plan_activity_merge', arguments: args })
        .catch((error: unknown) => {
          assert.match(String(error), /invalid|validation|parameter/i)
          return undefined
        })
      if (invalid) assert.equal(invalid.isError, true)
    }
    assert.deepEqual(events, [
      ['mcp_sample', 'agents'],
      ...topics.map(() => ['mcp_plan', 'agents']),
    ])
  })
}
test('published plugin, skill and MCP discovery documents match the public contract', async () => {
  const root = 'agents/stitch/'
  const json = (path: string) => JSON.parse(readFileSync(root + path, 'utf8'))
  assert.equal(json('plugin.json').version, version)
  assert.equal(json('mcp.json').mcpServers.stitch.url, endpoint)
  assert.equal(registry.remotes[0].url, endpoint)
  assert.equal(manifest.entries[0].url, publicOrigin + service.registry.href())
  const body = readFileSync(root + 'skills/merge-activities/SKILL.md', 'utf8')
  assert.equal(body, skill())
  assert.equal(
    (await skillIndex()).skills[0].digest,
    'sha256:' + createHash('sha256').update(body).digest('hex'),
  )
  assert.deepEqual(
    Object.keys(openapi().paths).sort(),
    [service.plan, service.capabilities, service.sample, service.gpx].map((r) => r.href()).sort(),
  )
})
test('plans guide unsupported cases away from an upload and route GPX files to the browser', () => {
  for (const scenario of ['manual', 'mixed_sports', 'overlap', 'duplicate'] as const) {
    const result = plan({ scenario })
    assert.equal(result.action, 'check_recordings')
    assert.match(result.nextUrl, /\/guides\//)
  }
  assert.equal(plan({ scenario: 'local_gpx' }).nextUrl, publicOrigin + '/merge-gpx')
  assert.match(plan({ scenario: 'running' }).guideUrl, /combine-strava-runs/)
})
