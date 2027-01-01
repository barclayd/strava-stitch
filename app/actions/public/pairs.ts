import type { ActivitySummary } from './format.ts'
// The hint never changes eligibility, ordering or selection.
export function pairHint(rows: ActivitySummary[], chosen: ActivitySummary[]) {
  if (chosen.length > 1) return []
  const ordered = [...rows].sort((a, b) => Date.parse(b.startUtc) - Date.parse(a.startUtc))
  for (let i = 0; i + 1 < ordered.length; i++) {
    const later = ordered[i],
      earlier = ordered[i + 1]
    if (chosen.length && ![earlier.id, later.id].includes(chosen[0].id)) continue
    if (
      earlier.unavailable ||
      later.unavailable ||
      earlier.sport !== later.sport ||
      !(earlier.elapsed > 0 && later.elapsed > 0)
    )
      continue
    const gap = (Date.parse(later.startUtc) - Date.parse(earlier.startUtc)) / 1000 - earlier.elapsed
    if (!(gap > 0 && gap <= 900)) continue
    const a = earlier.coordinates.at(-1),
      b = later.coordinates[0]
    if (a && b && Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.02) continue
    return [earlier.id, later.id]
  }
  return []
}
