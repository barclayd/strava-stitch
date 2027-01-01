import { createAnalytics } from '../data/analytics.ts'
import type { PreviewMetrics } from '../analytics.ts'
import { DurableObject } from 'cloudflare:workers'
import { visitorLifetime, handoffLifetime, sessionExpiry } from '../data/session-lifetime.ts'
import type { SessionData } from '../data/sessions.ts'
import { AthleteRepository, type SqlDatabase, type SqlValue } from '../data/athlete-repository.ts'
import { readConfig } from '../data/config.ts'
import { seal, unseal } from '../data/encryption.ts'
import { exchangeWithConfig, StravaError } from '../data/strava.ts'
import { applyBike } from '../data/upload-bike.ts'
import type { Account, Job, JobPatch } from '../data/store.ts'
import type { StoredMerge } from '../data/preview-storage.ts'

export class AthleteData extends DurableObject<Env> {
  private repository: AthleteRepository
  private refreshing?: Promise<Account | undefined>
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    const database: SqlDatabase = {
      query: <T extends Record<string, SqlValue>>(sql: string, ...values: SqlValue[]) =>
        this.ctx.storage.sql.exec<T>(sql, ...values).toArray(),
      transaction: (action) => this.ctx.storage.transactionSync(action),
    }
    this.repository = new AthleteRepository(
      database,
      readConfig(env).encryptionKey,
      createAnalytics(env),
    )
  }
  account() {
    return this.repository.account()
  }
  saveAccount(value: Account, expectedConnection?: string) {
    return this.repository.saveAccount(value, expectedConnection)
  }
  forgetAccount() {
    this.repository.forget()
  }
  invalidateAccount(accessToken: string) {
    if (this.repository.account()?.access_token === accessToken) this.repository.forget()
  }
  async verifyDeauthorization() {
    const current = await this.credentials()
    if (!current) return
    const response = await fetch('https://www.strava.com/api/v3/athlete', {
      headers: { Authorization: 'Bearer ' + current.access_token },
      redirect: 'manual',
      signal: AbortSignal.timeout(1500),
    })
    await response.body?.cancel()
    // Strava does not sign webhook notifications. Verify revoked access before erasing data.
    if (response.status === 401) this.invalidateAccount(current.access_token)
    else if (!response.ok) throw new Error('Strava could not verify deauthorization.')
  }
  async newJob(owner: number, merge: StoredMerge, assistant?: boolean, metrics?: PreviewMetrics) {
    const result = this.repository.newJob(owner, merge, assistant, metrics)
    if ((await this.ctx.storage.getAlarm()) === null)
      await this.ctx.storage.setAlarm(Date.now() + 3600000)
    return result
  }
  job(id: string, owner: number, exclude = false) {
    return this.repository.job(id, owner, exclude)
  }
  jobs(owner: number) {
    return this.repository.jobs(owner)
  }
  async patchJob(id: string, owner: number, patch: JobPatch, expectedState?: Job['state']) {
    const saved = this.repository.patchJob(id, owner, patch, expectedState)
    if (saved?.pendingBike && (patch.pendingBike || patch.state === 'complete'))
      await this.wakeBy(saved.pendingBike.checkAt)
    return saved
  }
  private async wakeBy(time: number) {
    const next = await this.ctx.storage.getAlarm()
    if (next === null || next > time) await this.ctx.storage.setAlarm(time)
  }
  claimUpload(id: string, owner: number, title: string, description?: string) {
    return this.repository.claimUpload(id, owner, title, description)
  }
  async alarm() {
    this.repository.expire()
    const check = this.repository.nextBikeCheck()
    if (check && check.due <= Date.now()) {
      const job = this.repository.metadata(check.job)
      if (job?.pendingBike)
        await applyBike(this.repository, job, () => this.credentials(), createAnalytics(this.env))
      else this.ctx.storage.sql.exec('DELETE FROM bike_checks WHERE job=?', check.job)
    }
    const remaining = this.ctx.storage.sql.exec('SELECT id FROM jobs LIMIT 1').toArray()
    if (remaining.length) {
      const next = this.repository.nextBikeCheck()
      await this.wakeBy(Math.min(Date.now() + 3600000, next?.due ?? Infinity))
    }
  }
  async credentials(): Promise<Account | undefined> {
    const current = this.repository.account()
    if (!current || current.expires_at > Date.now() / 1000 + 120) return current
    if (this.refreshing) return this.refreshing
    this.refreshing = (async () => {
      try {
        const data = await exchangeWithConfig(readConfig(this.env), {
          grant_type: 'refresh_token',
          refresh_token: current.refresh_token,
        })
        const latest = this.repository.account()
        // A disconnect or a newer OAuth grant must win over an in-flight refresh.
        if (
          !latest ||
          latest.refresh_token !== current.refresh_token ||
          latest.access_token !== current.access_token
        )
          return latest
        const next = {
          ...latest,
          access_token: data.access_token,
          refresh_token: data.refresh_token,
          expires_at: data.expires_at,
        }
        this.repository.saveAccount(next)
        return next
      } catch (error) {
        const latest = this.repository.account()
        if (
          !latest ||
          latest.refresh_token !== current.refresh_token ||
          latest.access_token !== current.access_token
        )
          return latest
        if (error instanceof StravaError && [400, 401].includes(error.status))
          this.repository.forget()
        throw error
      } finally {
        this.refreshing = undefined
      }
    })()
    return this.refreshing
  }
}

export class BrowserSession extends DurableObject<Env> {
  private key: Uint8Array
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    this.key = readConfig(env).encryptionKey
    this.ctx.storage.sql.exec(
      'CREATE TABLE IF NOT EXISTS session (id INTEGER PRIMARY KEY, payload TEXT, expires INTEGER NOT NULL, revoked INTEGER NOT NULL DEFAULT 0)',
    )
  }
  read(): SessionData | undefined {
    const row = this.ctx.storage.sql
      .exec<{ payload: string; expires: number; revoked: number }>(
        'SELECT payload, expires, revoked FROM session WHERE id=1',
      )
      .toArray()[0]
    return row && !row.revoked && row.expires > Date.now()
      ? unseal<SessionData>(row.payload, this.key)
      : undefined
  }
  // Synchronous read and removal in one Durable Object transaction. The existing
  // expiry alarm also cleans up codes whose clients never finished sign-in.
  consume(): SessionData | undefined {
    return this.ctx.storage.transactionSync(() => {
      const data = this.read()
      if (data) this.ctx.storage.sql.exec('DELETE FROM session WHERE id=1')
      return data
    })
  }
  async save(data: SessionData, lifetime: 'session' | 'handoff' = 'session'): Promise<boolean> {
    const existing = this.ctx.storage.sql
      .exec<{ revoked: number; expires: number }>('SELECT revoked, expires FROM session WHERE id=1')
      .toArray()[0]
    if (existing && (existing.revoked || existing.expires <= Date.now())) return false
    const { absoluteExpires } = data[0]
    const now = Date.now()
    const expires =
      lifetime === 'handoff'
        ? now + handoffLifetime
        : typeof absoluteExpires === 'number'
          ? sessionExpiry(absoluteExpires, now)
          : now + visitorLifetime
    if (!(expires > now)) return false
    this.ctx.storage.sql.exec(
      'INSERT INTO session VALUES (1, ?, ?, 0) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload, expires=excluded.expires',
      seal(data, this.key),
      expires,
    )
    await this.ctx.storage.setAlarm(expires)
    return true
  }
  // Renew only the existing row. A concurrent sign-out must win, and a read-only
  // visit must never write an older copy of the CSRF, flash or OAuth data.
  async renew(): Promise<number | undefined> {
    const data = this.read()
    const limit = data?.[0].absoluteExpires
    if (typeof limit !== 'number') return
    const now = Date.now()
    const expires = sessionExpiry(limit, now)
    if (expires <= now) return
    this.ctx.storage.sql.exec('UPDATE session SET expires=? WHERE id=1', expires)
    await this.ctx.storage.setAlarm(expires)
    return expires
  }
  async revoke() {
    const expires = Date.now() + visitorLifetime
    this.ctx.storage.sql.exec(
      'INSERT INTO session VALUES (1, NULL, ?, 1) ON CONFLICT(id) DO UPDATE SET payload=NULL, expires=excluded.expires, revoked=1',
      expires,
    )
    await this.ctx.storage.setAlarm(expires)
  }
  async alarm() {
    const row = this.ctx.storage.sql
      .exec<{ expires: number }>('SELECT expires FROM session WHERE id=1')
      .toArray()[0]
    if (row && row.expires > Date.now()) {
      await this.ctx.storage.setAlarm(row.expires)
      return
    }
    await this.ctx.storage.deleteAll()
  }
}
