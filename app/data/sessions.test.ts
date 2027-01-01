import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createTestHarness } from 'wrangler'
import { idleLifetime, signInLimit, sessionExpiry } from './session-lifetime.ts'
import { persistentSessions } from './sessions.ts'

test('90 days of inactivity or the anniversary of sign-in, whichever comes first', () => {
  const day = 86_400_000
  const start = Date.UTC(2027, 0, 1, 14)
  const limit = signInLimit(start)
  assert.equal(limit, Date.UTC(2028, 0, 1, 14))
  assert.equal(sessionExpiry(limit, start), start + 90 * day)
  assert.equal(sessionExpiry(limit, start + 89 * day), start + 179 * day)
  assert.equal(sessionExpiry(limit, start + 300 * day), limit)
  assert.equal(signInLimit(Date.UTC(2028, 1, 29, 14)), Date.UTC(2029, 1, 28, 14))
})

test('concurrent session saves stay readable and logout cannot be undone by an in-flight request', async () => {
  const server = createTestHarness({
    workers: [
      {
        configPath: './wrangler.jsonc',
        secrets: {
          STRAVA_CLIENT_SECRET: 'test',
          SESSION_SECRET: 's'.repeat(40),
          TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64'),
          STRAVA_WEBHOOK_VERIFY_TOKEN: 'test',
        },
      },
    ],
  })
  const worker = server.getWorker<Env>()
  await server.listen()
  const env = await worker.getEnv()
  try {
    const storage = persistentSessions({
        read: (id) => env.SESSIONS.getByName(id).read(),
        save: (id, data) => env.SESSIONS.getByName(id).save(data),
        renew: (id) => env.SESSIONS.getByName(id).renew(),
        revoke: (id) => env.SESSIONS.getByName(id).revoke(),
      }),
      initial = await storage.read(null)
    const now = Date.now()
    const limited = env.SESSIONS.getByName('limited')
    const deadline = now + 60_000
    assert.ok(await limited.save([{ absoluteExpires: deadline }, {}]))
    assert.equal(await limited.renew(), deadline)
    assert.equal(await limited.save([{ absoluteExpires: now - 1 }, {}]), false)
    const sql = await server.getWorker().getDurableObjectStorage('SESSIONS', { name: 'limited' })
    await sql.exec('UPDATE session SET expires=0')
    assert.equal(await limited.read(), undefined)
    assert.equal(await limited.renew(), undefined)
    assert.equal(await limited.save([{ absoluteExpires: signInLimit() }, {}]), false)

    const idle = env.SESSIONS.getByName('idle')
    await idle.save([{ absoluteExpires: signInLimit() }, {}])
    const idleSql = await server.getWorker().getDurableObjectStorage('SESSIONS', { name: 'idle' })
    await idleSql.exec('UPDATE session SET expires=' + deadline)
    assert.ok((await idle.renew())! >= now + idleLifetime)
    const handoff = env.SESSIONS.getByName('handoff')
    await handoff.save([{ code: 'single-use' }, {}], 'handoff')
    assert.equal(await handoff.renew(), undefined)
    assert.ok(await handoff.consume())
    assert.equal(await handoff.consume(), undefined)

    initial.set('athleteId', 123)
    initial.set('absoluteExpires', signInLimit())
    await storage.save(initial)
    const a = await storage.read(initial.id),
      b = await storage.read(initial.id)
    const reader = await storage.read(initial.id)
    a.flash('error', 'short')
    b.flash('error', 'a much longer message to exercise variable JSON length')
    await Promise.all([storage.save(a), storage.save(b)])
    assert.equal(await storage.save(reader, true), initial.id)
    const saved = await storage.read(initial.id)
    assert.equal(saved.get('athleteId'), 123)
    assert.ok(saved.has('error'))
    a.destroy()
    await storage.save(a)
    assert.equal(await storage.save(reader, true), null)
    b.set('late', 'data')
    await storage.save(b)
    assert.equal((await storage.read(initial.id)).get('athleteId'), undefined)
  } finally {
    await server.close()
  }
})
