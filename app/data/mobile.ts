import { createHash, randomBytes } from 'node:crypto'
import type { NativePlatform } from '../analytics.ts'
import type { SessionData } from './sessions.ts'
import { runtime } from './runtime.ts'
import { account } from './store.ts'

type Connection = { athleteId: number; connectionId: string; platform: NativePlatform }
type Grant = Connection & { expires: number }
export type AppRequest = {
  platform: NativePlatform
  state: string
  challenge: string
  analytics: boolean
}
export type MobileStorage = (key: string) => {
  read(): Promise<SessionData | undefined>
  save(data: SessionData, lifetime?: 'session' | 'handoff'): Promise<boolean>
  consume(): Promise<SessionData | undefined>
  revoke(): Promise<void>
}

export const validNonce = (s: unknown): s is string =>
  typeof s === 'string' && /^[a-zA-Z0-9_-]{43}$/.test(s)
export const nonce = () => Buffer.from(randomBytes(32)).toString('base64url')
export const digest = (value: string) => createHash('sha256').update(value).digest('base64url')

// The namespace, platform and PKCE challenge are part of the lookup. A wrong verifier
// cannot consume another login. Browser session keys never use either prefix.
const codeKey = (platform: NativePlatform, code: string, challenge: string) =>
  'mobile:code:' + digest([platform, code, challenge].join(':'))
const tokenKey = (token: string) => 'mobile:session:' + digest(token)
function storage(key: string) {
  const backend = runtime().mobile
  if (!backend) throw new Error('Mobile storage unavailable.')
  return backend(key)
}

export async function issueCode(athleteId: number, request: AppRequest) {
  const current = await account(athleteId)
  if (!current?.connectionId || current.id !== athleteId)
    throw new Error('Connect Strava to continue.')
  const code = nonce()
  const grant: Grant = {
    athleteId,
    connectionId: current.connectionId,
    platform: request.platform,
    expires: Date.now() + 90000,
  }
  if (
    !(await storage(codeKey(request.platform, code, request.challenge)).save(
      [grant, {}],
      'handoff',
    ))
  )
    throw new Error('Start again.')
  return code
}
async function authorised(data: SessionData | undefined, platform: NativePlatform) {
  const grant = data?.[0] as Grant | undefined
  if (
    !grant ||
    !Number.isSafeInteger(grant.athleteId) ||
    !grant.connectionId ||
    grant.platform !== platform ||
    !(grant.expires > Date.now())
  )
    return
  const auth = await account(grant.athleteId)
  if (auth?.connectionId === grant.connectionId && auth.id === grant.athleteId) return auth
}
export async function redeemCode(platform: NativePlatform, code: unknown, verifier: unknown) {
  if (!validNonce(code) || !validNonce(verifier)) return
  const data = await storage(codeKey(platform, code, digest(verifier))).consume()
  const auth = await authorised(data, platform)
  if (!auth?.connectionId) return
  const token = nonce(),
    expires = Date.now() + 604800000
  const grant: Grant = { athleteId: auth.id, connectionId: auth.connectionId, platform, expires }
  if (await storage(tokenKey(token)).save([grant, {}])) return { token, expires }
}
export async function appAccount(request: Request, platform: NativePlatform) {
  const token = request.headers.get('Authorization')?.match(/^Bearer ([a-zA-Z0-9_-]{43})$/)?.[1]
  if (!token) return
  const session = storage(tokenKey(token))
  const auth = await authorised(await session.read(), platform)
  if (auth) return { auth, logout: () => session.revoke() }
}
