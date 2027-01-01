import type { LanguageContext } from '../i18n/request.ts'
import { AsyncLocalStorage } from 'node:async_hooks'
import type { BrowserSessions } from './sessions.ts'
import type { OAuthHelpers } from '@cloudflare/workers-oauth-provider'
import type { AppConfig } from './config.ts'
import type { Store } from './store.ts'
import type { Analytics } from './analytics.ts'
import type { MobileStorage } from './mobile.ts'
import type { RideOnEvent } from './ride-on-events.ts'

export type Runtime = {
  web?: LanguageContext
  config: AppConfig
  store: Store
  mobile?: MobileStorage
  sessions: BrowserSessions
  analytics: Analytics
  onUploadComplete?: () => void
  publishRideOnEvent?: (event: RideOnEvent) => Promise<void>
  /** Assistant grants and consent. Absent where no OAuth storage is bound. */
  oauth?: () => OAuthHelpers
}
const context = new AsyncLocalStorage<Runtime>()
export function runtime() {
  const value = context.getStore()
  if (!value) throw new Error('Missing request runtime.')
  return value
}
export const withRuntime = <T>(value: Runtime, action: () => T) => context.run(value, action)
export const webContext = () => context.getStore()?.web
