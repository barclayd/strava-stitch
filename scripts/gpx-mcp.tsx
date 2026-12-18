import { McpServer } from '@modelcontextprotocol/server'
import { serveStdio } from '@modelcontextprotocol/server/stdio'
import { randomUUID } from 'node:crypto'
import { constants } from 'node:fs'
import { open, readdir, realpath, stat } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { z } from 'zod'
import { renderToString } from 'remix/component/server'
import type { Handle } from 'remix/component'
import {
  activityTypes,
  combineFiles,
  maxBytes,
  type ActivityType,
} from '../app/actions/agents/gpx.ts'
import { sportLabel } from '../app/data/sports.ts'
import { km } from '../app/actions/public/format.ts'
import { reviewServer } from './agent-demo/review-server.ts'

const input = process.argv[2]
if (!input || !isAbsolute(input))
  throw new Error('Configure a dedicated absolute directory for the original device GPX files.')
const directory = await realpath(input)
const folder = await open(directory, constants.O_RDONLY | constants.O_DIRECTORY)
const identity = await folder.stat()
async function checkFolder() {
  const now = await realpath(directory)
  const info = await stat(now)
  if (now !== directory || info.dev !== identity.dev || info.ino !== identity.ino)
    throw new Error('Folder changed.')
}
const output = 'stitch-merged.gpx'
async function recordings() {
  await checkFolder()
  const candidates = (await readdir(directory, { withFileTypes: true })).filter(
    (f) => /\.gpx$/i.test(f.name) && f.name.toLowerCase() !== output,
  )
  if (candidates.some((f) => !f.isFile())) throw new Error('Choose regular files only.')
  const names = candidates.map((f) => f.name)
  if (names.length < 2 || names.length > 8)
    throw new Error('Choose two to eight recordings in the configured folder.')
  const files: Blob[] = []
  let remaining = maxBytes
  for (const name of names) {
    const handle = await open(
      join(directory, name),
      constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
    )
    try {
      const info = await handle.stat()
      if (!info.isFile() || info.nlink !== 1 || info.size > remaining)
        throw new Error('Unsupported file.')
      remaining -= info.size
      const buffer = new Uint8Array(info.size)
      let offset = 0
      while (offset < buffer.length) {
        const { bytesRead } = await handle.read(buffer, offset)
        if (!bytesRead) throw new Error('Incomplete GPX.')
        offset += bytesRead
      }
      const after = await handle.stat()
      if (after.size !== info.size || after.mtimeMs !== info.mtimeMs)
        throw new Error('The file changed.')
      files.push(new Blob([buffer]))
    } finally {
      await handle.close()
    }
  }
  return { names, files }
}
type Result = Awaited<ReturnType<typeof combineFiles>>
class Review {
  readonly id = randomUUID()
  readonly csrf = randomUUID()
  phase: 'review' | 'saving' | 'saved' | 'cancelled' | 'failed' = 'review'
  readonly names: string[]
  readonly result: Result
  readonly sport: ActivityType
  constructor(names: string[], result: Result, sport: ActivityType) {
    this.names = names
    this.result = result
    this.sport = sport
  }
  async decide(decision: 'approve' | 'cancel') {
    if (this.phase !== 'review') return false
    if (decision === 'cancel') {
      this.phase = 'cancelled'
      return true
    }
    this.phase = 'saving'
    try {
      const bytes = await this.result.data.bytes()
      await checkFolder()
      const file = await open(join(directory, output), 'wx', 0o600)
      try {
        await file.writeFile(bytes)
      } finally {
        await file.close()
      }
      this.phase = 'saved'
    } catch {
      this.phase = 'failed'
    }
    return true
  }
}
function ReviewPage(handle: Handle<{ job: Review }>) {
  return () => {
    const { job } = handle.props
    const { result, phase } = job
    return (
      <html lang="en-GB">
        <head>
          <meta charSet="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <title>Stitch · Local GPX review</title>
          <link rel="stylesheet" href="/review.css" />
        </head>
        <body>
          <header>
            <strong>
              <img alt="" src="/favicon.svg" width="30" height="30" />
              stitch
            </strong>
            <span>On this device</span>
          </header>
          <main>
            {phase === 'review' ? (
              <>
                <h1>Check your {sportLabel(job.sport).toLowerCase()}</h1>
                <p>Save a new GPX in the folder with these original recordings?</p>
                <section>
                  <div>
                    <strong>
                      {km(result.distanceMetres)} <small>km</small>
                    </strong>
                    <span>
                      {result.segments} segments · {result.points.toLocaleString('en-GB')} points
                    </span>
                  </div>
                </section>
                <details open>
                  <summary>Selected files</summary>
                  {job.names.map((name) => (
                    <div key={name}>{name}</div>
                  ))}
                </details>
                <h2>Gaps in time order</h2>
                {result.gaps.map(({ seconds, metres }, i) => (
                  <p key={i}>
                    Parts {i + 1} and {i + 2} · {seconds} s apart · {metres} m unrecorded
                  </p>
                ))}
                <p>
                  Coordinates, timestamps and elevation stay in the file. Sensor extensions and
                  metadata are left out. Keep your originals.
                </p>
                <form method="post" data-rmx-document>
                  <input type="hidden" name="csrf" value={job.csrf} />
                  <button type="submit" name="decision" value="approve">
                    Save {output}
                  </button>
                  <button type="submit" name="decision" value="cancel">
                    Cancel
                  </button>
                </form>
              </>
            ) : (
              <h1>
                {phase === 'saved'
                  ? 'Merged GPX saved'
                  : phase === 'cancelled'
                    ? 'Merge cancelled'
                    : phase === 'failed'
                      ? 'Could not save. Check the folder and make sure the output name is free.'
                      : 'Review closed'}
              </h1>
            )}
          </main>
          <footer>Your original files are unchanged. Nothing is uploaded.</footer>
        </body>
      </html>
    )
  }
}

let current: Review | undefined,
  pending = false
const review = await reviewServer(
  () => current,
  (job) => renderToString(<ReviewPage job={job} />),
)
process.stdin.once('end', () => {
  review.close()
  void folder.close()
})
function message(text: string, isError = false) {
  return { isError, content: [{ type: 'text' as const, text }] }
}
serveStdio(() => {
  const server = new McpServer({ name: 'stitch-local', version: '1.0.0' })
  server.registerTool(
    'prepare_local_gpx_merge',
    {
      title: 'Prepare original GPX files for review',
      description:
        'Combine all two to eight original device GPX files in the locally configured directory. Ask the user to open the private review URL themselves and save or cancel. Never open it on their behalf. No accounts or uploads.',
      inputSchema: z.strictObject({ sport: z.enum(activityTypes) }),
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    },
    async ({ sport }) => {
      if (pending || current?.phase === 'saving') return message('A merge is in progress.', true)
      if (current?.phase === 'review') {
        if (current.sport !== sport)
          return message('Cancel the active review before changing sport.', true)
        return message('Review on this computer: ' + review.url(current.id))
      }
      pending = true
      try {
        const { names, files } = await recordings()
        current = new Review(names, await combineFiles(files, sport), sport)
        const id = current.id
        setTimeout(() => {
          if (current?.id === id) current = undefined
        }, 600000).unref()
        return message('Review on this computer within ten minutes: ' + review.url(id))
      } catch {
        return message(
          'Check the configured folder for two to eight consecutive timed GPX tracks of one sport, up to 24 MB total. Nothing saved.',
          true,
        )
      } finally {
        pending = false
      }
    },
  )
  server.registerTool(
    'local_gpx_status',
    {
      title: 'Check local GPX status',
      description: 'Report only the status of the current local GPX review.',
      inputSchema: z.strictObject({}),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    () => message(current?.phase ?? 'No active review.'),
  )
  return server
})
