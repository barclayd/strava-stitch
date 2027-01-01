import { createHash, randomBytes } from 'node:crypto'
import type { NativePlatform } from '../analytics.ts'
import { signInLimit, sessionExpiry, handoffLifetime } from './session-lifetime.ts'
import type { SessionData } from './sessions.ts'
import { runtime } from './runtime.ts'
import { account, type Account } from './store.ts'

type Connection = { athleteId: number; connectionId: string; platform: NativePlatform }
type Grant = Connection & { expires?: number; absoluteExpires?: number; bikePreview?: string }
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
  renew(): Promise<number | undefined>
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

// Hand off an authenticated upgrade to the system browser without putting the app
// session, athlete ID or editable preview data in its URL.
type BikeRequest = Connection & { state: string; challenge: string; preview: string }
export async function bikeTicket(request: BikeRequest) {
  const ticket = nonce()
  if (await storage('mobile:bikes:' + digest(ticket)).save([request, {}], 'handoff')) return ticket
}
export async function takeBikeTicket(ticket: string, request: Omit<AppRequest, 'analytics'>) {
  if (!validNonce(ticket)) return
  const data = await storage('mobile:bikes:' + digest(ticket)).consume()
  const saved = data?.[0] as BikeRequest | undefined
  if (
    saved &&
    saved.platform === request.platform &&
    saved.state === request.state &&
    saved.challenge === request.challenge
  )
    return saved
}

export async function issueCode(
  athleteId: number,
  connectionId: string,
  request: AppRequest,
  bikePreview?: string,
) {
  const code = nonce()
  const grant: Grant = {
    athleteId,
    connectionId,
    platform: request.platform,
    expires: Date.now() + handoffLifetime,
    bikePreview,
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
    !((grant.absoluteExpires ?? grant.expires ?? 0) > Date.now())
  )
    return
  const auth = await account(grant.athleteId)
  if (auth?.connectionId === grant.connectionId && auth.id === grant.athleteId) return auth
}
async function redeemGrant(
  platform: NativePlatform,
  code: unknown,
  verifier: unknown,
  bikePreview?: string,
) {
  if (!validNonce(code) || !validNonce(verifier)) return
  const data = await storage(codeKey(platform, code, digest(verifier))).consume()
  if ((data?.[0] as Grant | undefined)?.bikePreview !== bikePreview) return
  return authorised(data, platform)
}

export async function redeemBikeCode(
  platform: NativePlatform,
  code: unknown,
  verifier: unknown,
  preview: string,
  auth: Account,
) {
  const grant = await redeemGrant(platform, code, verifier, preview)
  return grant && grant.id === auth.id && grant.connectionId === auth.connectionId
}

export async function redeemCode(platform: NativePlatform, code: unknown, verifier: unknown) {
  const auth = await redeemGrant(platform, code, verifier)
  if (!auth?.connectionId) return
  const token = nonce(),
    absoluteExpires = signInLimit()
  const grant: Grant = {
    athleteId: auth.id,
    connectionId: auth.connectionId,
    platform,
    absoluteExpires,
  }
  const expires = sessionExpiry(absoluteExpires)
  if (await storage(tokenKey(token)).save([grant, {}])) return { token, expires }
}
export async function appAccount(request: Request, platform: NativePlatform) {
  const token = request.headers.get('Authorization')?.match(/^Bearer ([a-zA-Z0-9_-]{43})$/)?.[1]
  if (!token) return
  const session = storage(tokenKey(token))
  const auth = await authorised(await session.read(), platform)
  if (auth) return { auth, renew: () => session.renew(), logout: () => session.revoke() }
}
