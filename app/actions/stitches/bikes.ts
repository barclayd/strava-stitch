import { getConfig } from '../../data/config.ts'
import { seal, unseal } from '../../data/encryption.ts'
import { isCyclingSport } from '../../data/sports.ts'
import { athleteBikes, bikeScope } from '../../data/strava.ts'
import { patchJob, type Account, type Job } from '../../data/store.ts'
import { mergedBikeId } from './merge.ts'

export type BikePicker = {
  access: 'request' | 'available' | 'unavailable' | 'empty'
  options: { value: string; label: string }[]
  selected: string
}

export function eligibleRide(j: Job, auth: Account) {
  return (
    auth.id === j.owner &&
    auth.scope.includes('activity:write') &&
    ['ready', 'duplicate', 'failed'].includes(j.state) &&
    isCyclingSport(j.merge.records[0].activity.sport_type)
  )
}

// Keep edited text in the encrypted preview. Never carry confirmations through OAuth.
export async function prepareBikeAccess(
  j: Job,
  auth: Account,
  title: unknown,
  description: unknown,
) {
  if (
    !eligibleRide(j, auth) ||
    !auth.connectionId ||
    auth.scope.includes(bikeScope) ||
    typeof title !== 'string' ||
    title.length > 100 ||
    typeof description !== 'string'
  )
    return
  if (await patchJob(j.id, j.owner, { title, description }, j.state))
    return { athleteId: auth.id, connectionId: auth.connectionId }
}

export async function bikePicker(
  j: Job,
  auth: Account,
  returning = false,
): Promise<BikePicker | undefined> {
  if (!eligibleRide(j, auth)) return
  const empty = { options: [], selected: 'auto' }
  if (!auth.scope.includes(bikeScope)) return { ...empty, access: 'request' }
  const bikes = await athleteBikes(auth.id).catch(() => undefined)
  if (!bikes || !auth.connectionId) return { ...empty, access: 'unavailable' }
  const shared = mergedBikeId(j.merge)
  if (
    !bikes.size ||
    (bikes.size === 1 && shared && bikes.has(shared) && j.bikeChoice !== 'default')
  )
    return returning ? { ...empty, access: 'empty' } : undefined
  const options = [{ value: 'default', label: 'Use Strava default' }]
  let selected = 'default'
  if (shared && !bikes.has(shared)) {
    options.push({ value: 'auto', label: 'Keep original bike' })
    selected = 'auto'
  }
  for (const [id, label] of bikes) {
    // Only a bike returned for this account, connection and preview can be chosen.
    // No profile cache or extra Strava call during the final upload.
    const value = seal(
      { purpose: 'bike', owner: j.owner, connection: auth.connectionId, job: j.id, id },
      getConfig().encryptionKey,
    )
    options.push({ value, label })
    if (id === (j.bikeChoice && bikes.has(j.bikeChoice) ? j.bikeChoice : shared)) selected = value
  }
  if (j.bikeChoice === 'default') selected = 'default'
  return { access: 'available', options, selected }
}

export function resolveBike(j: Job, auth: Account, input: FormDataEntryValue | null) {
  if (input === null || input === 'auto') return 'auto'
  if (!eligibleRide(j, auth) || !auth.scope.includes(bikeScope) || !auth.connectionId) return
  if (input === 'default') return input
  if (typeof input !== 'string' || input.length > 512) return
  try {
    const choice = unseal<{
      purpose: string
      owner: number
      job: string
      connection: string
      id: string
    }>(input, getConfig().encryptionKey)
    if (
      choice.purpose === 'bike' &&
      choice.owner === auth.id &&
      choice.job === j.id &&
      choice.connection === auth.connectionId &&
      typeof choice.id === 'string' &&
      /^b[1-9]\d{0,24}$/.test(choice.id)
    )
      return choice.id
  } catch {
    // Treat malformed and forged selections identically.
  }
}
