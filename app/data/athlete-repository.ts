import type { Analytics } from './analytics.ts'
import type { PreviewMetrics, ServerEvent } from '../analytics.ts'
import { randomUUID } from 'node:crypto'
import { seal, unseal } from './encryption.ts'
import type { Account, Job, JobMetadata, JobPatch, JobSummary } from './store.ts'
import type { StoredMerge, StoredJob } from './preview-storage.ts'
import { mergedTitle, mergedDescription } from '../actions/stitches/merge.ts'

export type SqlValue = string | number | null
export interface SqlDatabase {
  query<T extends Record<string, SqlValue>>(sql: string, ...values: SqlValue[]): T[]
  transaction<T>(action: () => T): T
}
function previewOutcome(job: JobMetadata): ServerEvent {
  switch (job.state) {
    case 'ready':
      return job.downloaded ? 'outcome_download_only' : 'outcome_expired'
    case 'complete':
      return 'outcome_uploaded'
    case 'duplicate':
      return 'outcome_duplicate'
    case 'failed':
      return 'outcome_failed'
    default:
      return 'outcome_unresolved'
  }
}
const ttl = 86400000
const chunkSize = 250000

// One repository per athlete. Split encrypted payloads to stay below SQLite row limits.
export class AthleteRepository {
  constructor(
    private db: SqlDatabase,
    private key: Uint8Array,
    private analytics?: Analytics,
  ) {
    db.query('CREATE TABLE IF NOT EXISTS account (id INTEGER PRIMARY KEY, payload TEXT NOT NULL)')
    db.query(
      'CREATE TABLE IF NOT EXISTS jobs (id TEXT PRIMARY KEY, created INTEGER NOT NULL, metadata TEXT NOT NULL)',
    )
    db.query(
      'CREATE TABLE IF NOT EXISTS chunks (job TEXT NOT NULL, part INTEGER NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(job, part))',
    )
    // Keep the bike and source IDs encrypted with the job.
    db.query(
      'CREATE TABLE IF NOT EXISTS bike_checks (job TEXT PRIMARY KEY REFERENCES jobs(id) ON DELETE CASCADE, due INTEGER NOT NULL)',
    )
  }
  account(): Account | undefined {
    const value = this.db.query<{ payload: string }>('SELECT payload FROM account LIMIT 1')[0]
    return value ? unseal<Account>(value.payload, this.key) : undefined
  }
  saveAccount(value: Account, expectedConnection?: string) {
    const existing = this.account()
    if (expectedConnection && existing?.connectionId !== expectedConnection)
      throw new Error('Your Strava connection changed.')
    if (existing && existing.id !== value.id) throw new Error('Account ownership mismatch.')
    const connectionId = existing?.connectionId ?? value.connectionId ?? randomUUID()
    const requiresConnectionId = existing ? existing.requiresConnectionId : true
    this.db.query(
      'INSERT INTO account VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload',
      value.id,
      seal({ ...value, connectionId, requiresConnectionId }, this.key),
    )
    return connectionId
  }
  forget() {
    this.db.transaction(() => {
      this.db.query('DELETE FROM account')
      this.db.query('DELETE FROM jobs')
      this.db.query('DELETE FROM chunks')
    })
  }
  expire() {
    const cutoff = Date.now() - ttl
    const expired = this.db.transaction(() => {
      this.db.query('DELETE FROM chunks WHERE job IN (SELECT id FROM jobs WHERE created<?)', cutoff)
      if (this.analytics?.enabled)
        return this.db.query<{ metadata: string }>(
          'DELETE FROM jobs WHERE created<? RETURNING metadata',
          cutoff,
        )
      this.db.query('DELETE FROM jobs WHERE created<?', cutoff)
      return []
    })
    // Count the final state once, after deletion. Never reopen recordings for reporting.
    for (const row of expired) {
      try {
        const job = unseal<JobMetadata>(row.metadata, this.key)
        if (job.metrics)
          this.analytics?.track(
            previewOutcome(job),
            'preview',
            job.assistant ? 'assistant' : undefined,
            undefined,
            job.metrics,
          )
      } catch {
        /* Even unreadable previews must expire. */
      }
    }
  }
  newJob(
    owner: number,
    merge: StoredMerge,
    assistant?: boolean,
    metrics?: PreviewMetrics,
  ): JobMetadata {
    if (this.account()?.id !== owner) throw new Error('Connect Strava to continue.')
    this.expire()
    const j: JobMetadata = {
      ...(assistant ? { assistant: true as const } : {}),
      ...(metrics ? { metrics } : {}),
      id: randomUUID(),
      owner,
      created: Date.now(),
      title: mergedTitle(merge),
      description: mergedDescription(merge),
      state: 'ready',
    }
    const payload = seal(merge, this.key)
    if (payload.length > 24000000)
      throw new Error('This activity is too large to preview. Try fewer activities.')
    this.db.transaction(() => {
      this.db.query('INSERT INTO jobs VALUES (?, ?, ?)', j.id, j.created, seal(j, this.key))
      for (let i = 0; i < payload.length; i += chunkSize)
        this.db.query(
          'INSERT INTO chunks VALUES (?, ?, ?)',
          j.id,
          i / chunkSize,
          payload.slice(i, i + chunkSize),
        )
    })
    return j
  }
  metadata(id: string): JobMetadata | undefined {
    const row = this.db.query<{ metadata: string }>(
      'SELECT metadata FROM jobs WHERE id=? AND created>=?',
      id,
      Date.now() - ttl,
    )[0]
    return row ? unseal<JobMetadata>(row.metadata, this.key) : undefined
  }
  job(id: string, owner: number, exclude = false): StoredJob | undefined {
    const metadata = this.metadata(id)
    if (!metadata || metadata.owner !== owner || this.account()?.id !== owner) return undefined
    if (exclude && metadata.metrics) {
      delete metadata.metrics
      delete metadata.uploadStartedAt
      delete metadata.downloaded
      this.updateMetadata(metadata)
    }
    const bytes = this.db
      .query<{ payload: string }>('SELECT payload FROM chunks WHERE job=? ORDER BY part', id)
      .map((r) => r.payload)
      .join('')
    return { ...metadata, merge: unseal<StoredMerge>(bytes, this.key) }
  }
  jobs(owner: number): JobSummary[] {
    if (this.account()?.id !== owner) return []
    this.expire()
    return this.db
      .query<{ metadata: string }>('SELECT metadata FROM jobs ORDER BY created DESC LIMIT 12')
      .map((row) => {
        const { id, title, state } = unseal<JobMetadata>(row.metadata, this.key)
        return { id, title, state }
      })
  }
  nextBikeCheck() {
    return this.db.query<{ job: string; due: number }>(
      'SELECT job, due FROM bike_checks ORDER BY due LIMIT 1',
    )[0]
  }
  patchJob(
    id: string,
    owner: number,
    patch: JobPatch,
    expectedState?: Job['state'],
  ): JobMetadata | undefined {
    const metadata = this.metadata(id)
    if (!metadata || metadata.owner !== owner || this.account()?.id !== owner) return undefined
    if (expectedState !== undefined && metadata.state !== expectedState) return undefined
    if (
      expectedState === 'processing' &&
      patch.uploadId !== undefined &&
      metadata.uploadId !== patch.uploadId
    )
      return undefined
    // Late status polls must never move a completed upload backwards.
    if (metadata.state === 'complete' && patch.state && patch.state !== 'complete') return metadata
    const updated = { ...metadata, ...patch }
    if (updated.pendingBike && patch.state === 'complete') updated.pendingBike.checkAt = Date.now()
    if (updated.state !== 'processing' && updated.state !== 'complete')
      updated.pendingBike = undefined
    return this.db.transaction(() => {
      if (updated.pendingBike && (patch.pendingBike || patch.state === 'complete'))
        this.db.query(
          'INSERT OR REPLACE INTO bike_checks (job, due) VALUES (?, ?)',
          id,
          updated.pendingBike.checkAt,
        )
      else if (metadata.pendingBike && !updated.pendingBike)
        this.db.query('DELETE FROM bike_checks WHERE job=?', id)
      return this.updateMetadata(updated)
    })
  }
  private updateMetadata(updated: JobMetadata) {
    this.db.query('UPDATE jobs SET metadata=? WHERE id=?', seal(updated, this.key), updated.id)
    return updated
  }
  claimUpload(
    id: string,
    owner: number,
    title: string,
    description?: string,
  ): JobMetadata | undefined {
    return this.db.transaction(() => {
      const metadata = this.metadata(id)
      if (!metadata || metadata.owner !== owner || this.account()?.id !== owner) return undefined
      if (!['ready', 'duplicate', 'failed'].includes(metadata.state)) return undefined
      if (!metadata.removalConfirmed) return undefined
      return this.updateMetadata({
        ...metadata,
        title,
        description: description ?? metadata.description,
        state: 'submitting',
        ...(metadata.metrics ? { uploadStartedAt: Date.now() } : {}),
        pendingBike: undefined,
        uploadId: undefined,
        activityId: undefined,
        error: undefined,
      })
    })
  }
}
