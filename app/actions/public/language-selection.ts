import type { ActivitySummary } from './format.ts'

// Transfer positions once, in this tab, only if the entire ordered list still matches.
// Never store names, activity IDs, routes, tokens or upload confirmations.
export async function restoreSelection(
  activities: ActivitySummary[],
  signal: AbortSignal,
  read: () => Set<number>,
  restore: (selection: Set<number>) => void,
) {
  const key = 'stitch-language-selection'
  try {
    const raw = sessionStorage.getItem(key)
    sessionStorage.removeItem(key)
    const bytes = new TextEncoder().encode(
      JSON.stringify(activities.map((a) => [a.id, a.sport, a.unavailable, a.startUtc, a.elapsed])),
    )
    const signature = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))).join(
      '.',
    )
    if (signal.aborted) return
    window.addEventListener(
      'stitch-language-change',
      () => {
        try {
          const selected = read()
          const positions = activities.flatMap((a, i) => (selected.has(a.id) ? [i] : []))
          if (positions.length && positions.length === selected.size)
            sessionStorage.setItem(
              key,
              JSON.stringify({ signature, positions, expires: Date.now() + 30000 }),
            )
        } catch {
          /* Session storage may be disabled. */
        }
      },
      { signal },
    )
    if (!raw) return
    const saved = JSON.parse(raw)
    if (
      saved.signature !== signature ||
      !(saved.expires > Date.now()) ||
      !Array.isArray(saved.positions) ||
      saved.positions.length > 8
    )
      return
    const selected = activities.filter((a, i) => !a.unavailable && saved.positions.includes(i))
    if (
      selected.length !== saved.positions.length ||
      new Set(selected.map((a) => a.sport)).size !== 1
    )
      return
    restore(new Set(selected.map((a) => a.id)))
  } catch {
    /* The picker always works without a selection handoff. */
  }
}
