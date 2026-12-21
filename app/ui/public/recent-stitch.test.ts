import assert from 'node:assert/strict'
import { test } from 'node:test'
import { unseenCompletionMinute } from './recent-stitch.tsx'

test('a tab can show a newer stitch without replaying an older or cached notice', () => {
  const first = 'Mon, 21 Dec 2026 12:42:59 GMT'
  const next = 'Mon, 21 Dec 2026 12:43:00 GMT'
  const minute = Date.UTC(2026, 11, 21, 12, 30) / 60000
  assert.equal(unseenCompletionMinute(first, 12, null), minute)
  assert.equal(unseenCompletionMinute(first, 12, '1'), minute) // Previous per-tab flag
  const seen = String(minute)
  assert.equal(unseenCompletionMinute(first, 12, seen), null)
  assert.equal(unseenCompletionMinute(next, 13, seen), null)
  assert.equal(unseenCompletionMinute(next, 14, seen), null)
  assert.equal(unseenCompletionMinute(next, 12, seen), minute + 1)
})
