import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { randomBytes } from 'node:crypto'
import { AthleteRepository, type SqlDatabase, type SqlValue } from './athlete-repository.ts'
import { createAnalytics } from './analytics.ts'
import { applyBike } from './upload-bike.ts'
import { withRuntime, type Runtime } from './runtime.ts'
import { updateStatus, refreshUpload } from '../actions/stitches/preview.ts'
import { exampleMerge } from '../actions/example.ts'
import type { Account } from './store.ts'

const owner = 42
const auth: Account = {
  id: owner,
  firstname: 'Private',
  scope: ['activity:write'],
  access_token: 'private',
  refresh_token: 'private',
  expires_at: 0,
}
function fixture() {
  const db = new DatabaseSync(':memory:')
  const database: SqlDatabase = {
    query: <T extends Record<string, SqlValue>>(sql: string, ...params: SqlValue[]) =>
      db.prepare(sql).all(...params) as T[],
    transaction: (action) => {
      db.exec('BEGIN')
      try {
        const result = action()
        db.exec('COMMIT')
        return result
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    },
  }
  const points: AnalyticsEngineDataPoint[] = []
  const analytics = createAnalytics({
    ANALYTICS_ENABLED: 'true',
    FUNNEL: {
      writeDataPoint(point) {
        if (point) points.push(point)
      },
    },
  })
  const repo = new AthleteRepository(database, randomBytes(32), analytics)
  repo.saveAccount(auth)
  const create = () =>
    repo.newJob(owner, exampleMerge, false, {
      channel: 'youtube',
      guide: 'rideGuide',
      format: 'gpx',
    })
  return { repo, db, points, analytics, create }
}

test('expiry classifies the final state once, including retries and downloads, without reading activity chunks', (t) => {
  const { repo, db, points, create } = fixture()
  t.after(() => db.close())
  const started = Date.now()
  t.mock.method(Date, 'now', () => started)
  const archived = repo.newJob(owner, exampleMerge)
  const excluded = create()
  assert.equal(repo.job(excluded.id, owner, true)?.metrics, undefined)
  assert.equal(repo.metadata(excluded.id)?.metrics, undefined)
  for (const state of [
    'ready',
    'complete',
    'duplicate',
    'failed',
    'processing',
    'unknown',
    'submitting',
  ] as const) {
    const { id } = create()
    repo.patchJob(id, owner, { downloaded: true, state })
  }
  const expired = create()
  assert.equal(repo.job(expired.id, owner)?.downloaded, undefined)
  db.exec("UPDATE chunks SET payload='invalid'")
  repo.expire()
  assert.equal(points.length, 0)
  t.mock.method(Date, 'now', () => started + 86400001)
  repo.expire()
  repo.expire()
  assert.equal(repo.metadata(archived.id), undefined)
  assert.equal(db.prepare('SELECT * FROM chunks').all().length, 0)
  assert.deepEqual(points.map((p) => p.blobs?.[0]).sort(), [
    'outcome_download_only',
    'outcome_duplicate',
    'outcome_expired',
    'outcome_failed',
    'outcome_unresolved',
    'outcome_unresolved',
    'outcome_unresolved',
    'outcome_uploaded',
  ])
  for (const point of points)
    assert.deepEqual(point.blobs?.slice(6), ['youtube', 'rideGuide', 'gpx', ''])
  assert.doesNotMatch(JSON.stringify(points), /Private|private/)
})

test('only the winning upload transition gets a timed completion and polling errors leave the job unchanged', async (t) => {
  const { repo, db, analytics, points, create } = fixture()
  t.after(() => db.close())
  const { id } = create()
  repo.patchJob(id, owner, { removalConfirmed: true })
  const start = Date.now()
  let now = start
  t.mock.method(Date, 'now', () => now)
  const claimed = repo.claimUpload(id, owner, 'private')!
  assert.equal(repo.claimUpload(id, owner, 'duplicate'), undefined)
  const context = {
    analytics,
    store: {
      patchJob: async (...args: Parameters<typeof repo.patchJob>) => repo.patchJob(...args),
      job: async (id: string, owner: number) => repo.job(id, owner),
      credentials: async () => auth,
    },
  } as unknown as Runtime
  t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('private network issue')
  })
  await withRuntime(context, async () => {
    await updateStatus(claimed, { id: 23 })
    now += 31000
    await assert.rejects(refreshUpload(claimed))
    assert.equal(repo.metadata(id)?.state, 'processing')
    await Promise.all([
      updateStatus({ ...claimed }, { id: 23, activity_id: 90 }),
      updateStatus({ ...claimed }, { id: 23, activity_id: 90 }),
    ])
  })
  assert.deepEqual(
    points.map((p) => p.blobs?.[0]),
    ['upload_accepted', 'upload_poll_failed', 'upload_completed'],
  )
  assert.deepEqual(points[2].blobs?.slice(6), ['youtube', 'rideGuide', 'gpx', '30_60s'])
  assert.ok(!JSON.stringify(points).includes(id))
})

test('bike retries produce only the final result with no private bike or activity labels', async (t) => {
  const { repo, db, analytics, points, create } = fixture()
  t.after(() => db.close())
  let status = 503
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status }))
  const { id } = create()
  const pendingBike = { id: 'private-bike', attempts: 0, sourceIds: [1, 2], checkAt: 0 }
  const job = repo.patchJob(id, owner, {
    removalConfirmed: true,
    uploadId: 23,
    activityId: 90,
    state: 'complete',
    pendingBike,
  })!
  await applyBike(repo, job, async () => auth, analytics)
  assert.equal(points.length, 0)
  status = 200
  await applyBike(repo, repo.metadata(id)!, async () => auth, analytics)
  assert.equal(repo.metadata(id)?.pendingBike, undefined)
  assert.deepEqual(
    points.map((p) => p.blobs?.[0]),
    ['bike_assigned'],
  )
  assert.doesNotMatch(JSON.stringify(points), /private-bike/)
})
