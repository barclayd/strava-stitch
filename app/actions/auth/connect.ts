import type { AnalyticsPlacement } from '../../analytics.ts'
import { redirect } from 'remix/response/redirect'
import { getConfig } from '../../data/config.ts'
import { bikeScope, exchange, SCOPES } from '../../data/strava.ts'
import { saveAccount } from '../../data/store.ts'
import type { ConnectionStage } from './connection-failure.ts'

export type BikeAccess = { athleteId: number; connectionId: string }

export function requestAccess(
  state: string,
  callback: string,
  source: AnalyticsPlacement,
  bikes?: BikeAccess,
) {
  // People returning from a read-only preview need a chance to allow uploads.
  const requestPermissions = !!bikes || source === 'preview'
  const params = new URLSearchParams({
    client_id: getConfig().clientId,
    redirect_uri: getConfig().origin + callback,
    response_type: 'code',
    approval_prompt: requestPermissions ? 'force' : 'auto',
    scope: (bikes ? [...SCOPES, bikeScope] : SCOPES).join(','),
    state,
  })
  return redirect('https://www.strava.com/oauth/authorize?' + params, 303)
}

export async function connectAccount(
  code: string,
  url: URL,
  stage: (step: ConnectionStage) => void,
  bikes?: BikeAccess,
) {
  const data = await exchange({ grant_type: 'authorization_code', code })
  stage('invalid_athlete')
  const scope = String(data.scope ?? url.searchParams.get('scope') ?? '')
    .split(/[ ,]+/)
    .filter(Boolean)
  if (!data.athlete || !Number.isSafeInteger(data.athlete.id))
    throw new Error('Strava did not return an athlete account.')
  if (bikes && (data.athlete.id !== bikes.athleteId || !scope.includes('activity:write')))
    throw new Error('Keep the same Strava account and upload permission to choose a bike.')
  stage('missing_activity_permission')
  if (!scope.includes('activity:read_all'))
    throw new Error(
      'Allow access to your activities, including Only You activities, to use Stitch.',
    )
  stage('save_failed')
  const connectionId = await saveAccount(
    {
      id: data.athlete.id,
      firstname: String(data.athlete.firstname ?? 'Athlete'),
      scope,
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_at: data.expires_at,
    },
    bikes?.connectionId,
  )
  stage('session_failed')
  return { athleteId: data.athlete.id, connectionId, scope }
}
