const day = 86_400_000
export const visitorLifetime = 7 * day
export const idleLifetime = 90 * day
export const handoffLifetime = 90_000

// A calendar year from sign-in, with 29 February falling back to 28 February.
export function signInLimit(now = Date.now()) {
  const end = new Date(now)
  const month = end.getUTCMonth()
  end.setUTCFullYear(end.getUTCFullYear() + 1)
  if (end.getUTCMonth() !== month) end.setUTCDate(0)
  return end.getTime()
}

export function sessionExpiry(limit: number, now = Date.now()) {
  return Math.min(limit, now + idleLifetime)
}
