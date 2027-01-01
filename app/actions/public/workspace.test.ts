import assert from 'node:assert/strict'
import { test } from 'node:test'
import { jsx } from 'remix/component/jsx-runtime'
import { renderToString } from 'remix/component/server'
import { examplePreview } from '../example.ts'
import { pairHint } from './pairs.ts'
import { WorkspaceContent } from './workspace.tsx'
import type { ActivitySummary } from './format.ts'

const [out, back] = examplePreview.activities
const virtual = { ...out, id: 3, name: 'Indoor session', sport: 'VirtualRide' }
const manual = { ...out, id: 4, name: 'Manual ride', unavailable: 'Manual entry' }

async function picker(
  selected: number[],
  activities: ActivitySummary[] = [out, virtual, back, manual],
) {
  const html = await renderToString(
    jsx(WorkspaceContent, {
      activities,
      connected: true,
      csrf: 'test',
      page: 1,
      hasMore: false,
      example: { selected, onSelection() {}, onPreview() {} },
    }),
  )
  const rows: string[] = html.match(/<label class="ride-row.*?<\/label>/gs) ?? []
  assert.equal(rows.length, activities.length)
  return { html, rows }
}

test('one preview button submits the selection form once a pair is chosen', async () => {
  for (const selected of [[], [out.id], [back.id, out.id]]) {
    const { html } = await picker(selected)
    const form = html.match(/<form\b[^>]*>.*?<\/form>/s)![0]
    const buttons = html.match(/<button\b[^>]*data-funnel="preview_click"[^>]*>/g) ?? []
    assert.equal(buttons.length, 1)
    assert.match(buttons[0], /type="submit"/)
    assert.equal(buttons[0].includes('disabled'), selected.length < 2)
    assert.match(form, /id="stitch-selection"/)
    assert.match(buttons[0], /form="stitch-selection"/)
    assert.match(form, /name="_csrf" value="test"/)
    assert.equal(form.match(/name="activities"/g)?.length ?? 0, selected.length)
    assert.doesNotMatch(html, /route summaries/)
  }
})

test('overlap locks use elapsed time and include shared endpoints in either direction', async () => {
  const ride = { ...out, elapsed: 600, moving: 120 }
  const at = (offset: number, elapsed: number) => ({
    ...ride,
    id: offset + 1000,
    elapsed,
    startUtc: new Date(Date.parse(ride.startUtc) + offset * 1000).toISOString(),
  })
  for (const other of [at(-60, 60), at(-60, 700), at(0, 50), at(300, 10), at(600, 2)]) {
    for (const [selected, locked] of [
      [ride, other],
      [other, ride],
    ]) {
      const { rows, html } = await picker([selected.id], [selected, locked])
      assert.match(rows[0], /checked/)
      assert.doesNotMatch(rows[0], /disabled/)
      assert.match(rows[1], /ride-row unavailable/)
      assert.match(rows[1], /disabled/)
      assert.match(rows[1], /selection-lock/)
      assert.doesNotMatch(rows[1], /checked|selection-box/)
      assert.ok(rows[1].includes(`aria-describedby="activity-${locked.id}-reason"`))
      assert.ok(rows[1].includes(`id="activity-${locked.id}-reason"`))
      assert.match(rows[1], /Overlaps with Part 1\./)
      assert.equal(html.match(/name="activities"/g)?.length, 1)
    }
  }
  const { rows } = await picker([ride.id], [ride, at(-61, 60), at(601, 10), at(10, NaN)])
  for (const row of rows.slice(1)) assert.doesNotMatch(row, /disabled|checked/)
})

test('overlap reasons follow the selected parts in UTC order and clear on deselection', async () => {
  const later = { ...back, start: '2026-09-06T07:00:00Z' }
  const sameTime = { ...later, id: 5, name: 'Second device' }
  const activities = [later, sameTime, out, virtual, manual]
  const { rows } = await picker([later.id, out.id], activities)
  assert.match(rows[0], /PART 2/)
  assert.match(rows[1], /Overlaps with Part 2/)
  assert.match(rows[2], /PART 1/)
  assert.doesNotMatch(rows[3] + rows[4], /Overlaps/)
  const earlierOnly = await picker([out.id], activities)
  assert.doesNotMatch(earlierOnly.rows[1], /disabled|Overlaps/)
  const cleared = await picker([], activities)
  assert.doesNotMatch(cleared.rows[1], /disabled|Overlaps/)
})

test('a ride selection locks virtual rides and explains how to change sports once', async () => {
  const { html, rows } = await picker([out.id])
  assert.match(rows[0], /checked/)
  assert.match(rows[1], /disabled/)
  assert.match(rows[1], /aria-describedby="activity-3-sport activity-instructions"/)
  assert.match(rows[1], /id="activity-3-sport"[^>]*>Virtual ride/)
  assert.match(rows[1], /selection-lock/)
  assert.doesNotMatch(rows[1], /selection-box|checked/)
  assert.doesNotMatch(rows[2], /disabled|checked/)
  assert.match(rows[3], /aria-describedby="activity-4-reason"/)
  assert.match(html, /id="activity-instructions"[^>]*>Only <strong>Ride<\/strong>/)
  assert.equal(html.match(/switch sports/g)?.length, 1)
})

test('switching to a virtual ride locks rides until the selection is cleared', async () => {
  const { html, rows } = await picker([virtual.id])
  assert.match(html, /Only <strong>Virtual ride<\/strong>/)
  assert.match(rows[0], /selection-lock/)
  assert.match(rows[2], /selection-lock/)
  assert.match(rows[3], /id="activity-4-reason"[^>]*>Manual entry/)

  const cleared = await picker([])
  assert.doesNotMatch(cleared.html, /switch sports/)
  for (const row of cleared.rows.slice(0, 3)) assert.doesNotMatch(row, /disabled|selection-lock/)
  assert.match(cleared.rows[3], /selection-lock/)
})

test('suggest a nearby split without selecting incompatible, overlapping or distant activities', () => {
  const first = {
    ...out,
    startUtc: '2026-09-06T10:00:00Z',
    elapsed: 60,
    coordinates: [[51, 0]] as [number, number][],
  }
  const second = { ...first, id: 101, startUtc: '2026-09-06T10:01:03Z' }
  assert.deepEqual(pairHint([second, first], []), [first.id, second.id])
  assert.deepEqual(pairHint([first, second], [first]), [first.id, second.id])
  assert.deepEqual(pairHint([first, second], [first, second]), [])
  for (const other of [
    { sport: 'VirtualRide' },
    { unavailable: 'manual' },
    { startUtc: '2026-09-06T10:01:00Z' },
    { startUtc: '2026-09-06T10:20:00Z' },
    { coordinates: [[49, 0]] as [number, number][] },
  ]) {
    assert.deepEqual(pairHint([first, { ...second, ...other }], []), [])
  }
})
