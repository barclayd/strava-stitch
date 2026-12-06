const minutesPerDay = 24 * 60
const keyBase = 999_999_999

// One expiring marker per minute. Reverse order lets one bounded KV read find the latest
// completion even if two requests finish out of order. No job or athlete data is stored.
export function recordCompletion(store: KVNamespace, now = Date.now()) {
  const minute = Math.floor(now / 60000)
  return store.put(`minute:${String(keyBase - minute).padStart(9, '0')}`, '1', {
    expirationTtl: minutesPerDay * 60,
  })
}

export async function recentStitch(store: KVNamespace, now = Date.now()) {
  const { keys } = await store.list({ prefix: 'minute:', limit: 1 })
  const key = keys[0]?.name
  if (!key || !/^minute:\d{9}$/.test(key)) return null
  const minute = keyBase - Number(key.slice(7))
  const minutesAgo = Math.floor(now / 60000) - minute
  return minutesAgo >= 0 && minutesAgo < minutesPerDay ? { minutesAgo } : null
}
