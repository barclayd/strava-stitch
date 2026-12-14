import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, writeFile, readFile, rm, symlink, unlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Client } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { exampleRecords } from '../app/actions/example.ts'
import { toGpx } from '../app/actions/stitches/merge.ts'

test('local MCP keeps GPX out of chat, requires browser confirmation and never replaces files', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'stitch-local-'))
  const output = join(directory, 'stitch-merged.gpx')
  const files = exampleRecords.map((r) => toGpx([r], 'Original title'))
  const client = new Client(
    { name: 'file-test', version: '1.0.0' },
    { versionNegotiation: { mode: { pin: '2026-07-28' } } },
  )
  t.after(async () => {
    await client.close()
    await rm(directory, { recursive: true, force: true })
  })
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ['--import', 'remix/node-tsx', 'scripts/gpx-mcp.tsx', directory],
    }),
  )
  assert.deepEqual((await client.listTools()).tools.map((tool) => tool.name).sort(), [
    'local_gpx_status',
    'prepare_local_gpx_merge',
  ])
  const run = async (
    name = 'prepare_local_gpx_merge',
    args: Record<string, unknown> = { sport: 'Ride' },
  ) => {
    const result = await client.callTool({ name, arguments: args })
    assert.doesNotMatch(
      JSON.stringify(result),
      /private-file|Original title|<trk|coordinates|\.gpx<|2026-09-06/,
    )
    return result.content[0].type === 'text' ? result.content[0].text : ''
  }
  const path = join(directory, 'private-file.gpx')
  await writeFile(path, files[0])
  const second = join(directory, 'part-b.gpx')
  await symlink(path, second)
  assert.match(await run(), /Nothing saved/)
  await unlink(second)
  await writeFile(second, files[1])
  const review = async () => {
    const url = (await run()).match(/http:\/\/127\.0\.0\.1:\d+\/[a-f\d-]+/)![0]
    const page = await (await fetch(url)).text()
    assert.match(page, /188 s apart/)
    const csrf = page.match(/name="csrf" value="([^"]+)"/)![1]
    assert.equal((await fetch(url + '/ride.gpx')).status, 403)
    return (decision: string, token = csrf) =>
      fetch(url, {
        method: 'POST',
        headers: {
          Origin: new URL(url).origin,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        redirect: 'manual',
        body: new URLSearchParams({ csrf: token, decision }),
      })
  }
  const first = await review()
  assert.equal((await first('approve', 'invalid')).status, 403)
  assert.equal((await first('cancel')).status, 303)
  assert.equal((await first('approve')).status, 409)
  const accept = await review()
  await assert.rejects(readFile(output), { code: 'ENOENT' })
  assert.equal((await accept('approve')).status, 303)
  assert.equal(await run('local_gpx_status', {}), 'saved')
  const data = await readFile(output, 'utf8')
  assert.equal(data.match(/<trkseg>/g)?.length, 2)
  assert.equal(data.match(/<trkpt /g)?.length, 280)
  assert.equal(await readFile(path, 'utf8'), files[0])
  await writeFile(output, 'existing output')
  const again = await review()
  await again('approve')
  assert.equal(await run('local_gpx_status', {}), 'failed')
  assert.equal(await readFile(output, 'utf8'), 'existing output')
})
