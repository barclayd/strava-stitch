import { createHash } from 'node:crypto'
import { createSession, type Session, type SessionStorage } from 'remix/session'

export type SessionData = Session['data']

export interface BrowserSessions extends SessionStorage {
  save(session: Session, renew?: boolean): Promise<string | null>
}

export interface SessionBackend {
  read(id: string): Promise<SessionData | undefined>
  save(id: string, data: SessionData): Promise<boolean>
  renew(id: string): Promise<number | undefined>
  revoke(id: string): Promise<void>
}
export function persistentSessions(backend: SessionBackend): BrowserSessions {
  const key = (id: string) => createHash('sha256').update(id).digest('hex')
  return {
    async read(cookie) {
      if (cookie && /^[a-zA-Z0-9_-]{20,128}$/.test(cookie)) {
        const data = await backend.read(key(cookie))
        if (data) return createSession(cookie, data)
      }
      return createSession()
    },
    async save(session, renew = false) {
      if (session.deleteId) await backend.revoke(key(session.deleteId))
      if (session.destroyed) {
        await backend.revoke(key(session.id))
        return ''
      }
      if (!session.dirty) {
        if (!renew) return null
        // A renewal failure must not mask a successful upload response.
        const expires = await backend.renew(key(session.id)).catch(() => undefined)
        return expires ? session.id : null
      }
      return (await backend.save(key(session.id), session.data)) ? session.id : null
    },
  }
}
