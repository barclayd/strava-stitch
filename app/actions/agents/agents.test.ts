import { checks, publicToolNames } from './checks.ts'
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
      fetch: async (input, init) =>
        serveAgent(new Request(input, init), analytics, async () => '/* </script> */'),
    })
    await client.connect(transport)
    t.after(() => client.close())
    assert.equal(client.getServerVersion()?.version, version)
    assert.equal(client.getServerVersion()?.title, registry.title)
    const { tools } = await client.listTools()
    assert.deepEqual(tools.map((item) => item.name).sort(), [...publicToolNames].sort())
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

    const uri = resources.find((r) => r.uri.startsWith('ui://'))!.uri
    const viewer = tools.find((t) => t.name === 'preview_sample_merge')
    assert.deepEqual(viewer?._meta?.ui, { resourceUri: uri })
    const card = (await client.readResource({ uri })).contents[0]
    assert.equal(card.mimeType, 'text/html;profile=mcp-app')
    assert.ok('text' in card)
    assert.equal(card.text.match(/<\/script>/gi)?.length, 1)
    assert.deepEqual((card._meta?.ui as { csp: unknown }).csp, {
      connectDomains: [],
      resourceDomains: [],
      redirectDomains: [publicOrigin],
    })
    const inputs = [
      { recordings: 2, timed: 'yes', sameSport: 'yes', consecutive: 'unknown' },
      { endSeconds: 4, startSeconds: 12 },
      { issue: 'pending' },
      { source: 'strava', gps: 'partial' },
      {},
    ]
    for (const [index, check] of checks.entries()) {
      const args = inputs[index] as Record<string, unknown>
      const result = await client.callTool({ name: check.name, arguments: args })
      assert.deepEqual(result.structuredContent, check.run(args))
      const response = await serveAgent(
        new Request(
          publicOrigin + check.path,
          check.path === service.requirements.href()
            ? {}
            : {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(args),
              },
        ),
        analytics,
      )
      assert.equal(response.status, 200)
      assert.deepEqual(await response.json(), result.structuredContent)
      const bad = await client
        .callTool({ name: check.name, arguments: { ...args, id: 'private-marker' } })
        .catch(() => ({ isError: true }))
      assert.ok(bad.isError)
    }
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
      ...checks.flatMap(() => [
        ['mcp_check', 'agents'],
        ['api_check', 'agents'],
      ]),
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
  assert.deepEqual(registry.remotes, [{ type: 'streamable-http', url: endpoint }])
  assert.equal(manifest.entries[0].url, publicOrigin + service.registry.href())
  const body = readFileSync(root + 'skills/merge-activities/SKILL.md', 'utf8')
  assert.equal(body, skill())
  assert.equal(
    (await skillIndex()).skills[0].digest,
    'sha256:' + createHash('sha256').update(body).digest('hex'),
  )
  assert.deepEqual(
    Object.keys(openapi().paths).sort(),
    [service.plan, service.capabilities, service.sample, service.gpx]
      .map((r) => r.href())
      .concat(checks.map((c) => c.path))
      .sort(),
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

test('anonymous checks expose limits and distinguish pauses, overlaps and missing data', () => {
  const [compatibility, gap, issue, format, requirements] = checks
  const selection = {
    recordings: 8,
    sameSport: 'yes',
    timed: 'yes',
    consecutive: 'yes',
    points: 200000,
  }
  assert.equal(compatibility.run(selection).verdict, 'likely')
  for (const change of [
    { recordings: 1 },
    { recordings: 9 },
    { points: 200001 },
    { points: 15 },
    { timed: 'no' },
    { sameSport: 'no' },
    { consecutive: 'no' },
  ])
    assert.equal(compatibility.run({ ...selection, ...change }).verdict, 'blocked')
  assert.equal(compatibility.run({ ...selection, timed: 'unknown' }).verdict, 'check')
  for (const [startSeconds, relation] of [
    [86415, 'gap'],
    [86390, 'same_time'],
    [86380, 'overlap'],
  ] as const) {
    const result = gap.run({ endSeconds: 86390, startSeconds })
    assert.equal(result.seconds, startSeconds - 86390)
    assert.equal(result.relation, relation)
  }
  for (const value of [-1, 0.5, 31 * 86400 + 1, 1700000000, '2026-12-14'])
    assert.throws(() => gap.run({ endSeconds: 0, startSeconds: value }))
  assert.match(issue.run({ issue: 'pending' }).answer, /Avoid a second/)
  assert.equal(format.run({ source: 'strava', gps: 'none' }).format, 'fit')
  assert.equal(format.run({ source: 'strava', gps: 'complete' }).format, 'gpx')
  assert.equal(format.run({ source: 'local_fit', gps: 'complete' }).format, 'unsupported')
  assert.equal(requirements.run({}).maxPoints, 200000)
  assert.ok(requirements.run({}).sports.includes('Run'))
})
