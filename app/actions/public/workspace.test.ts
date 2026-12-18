import assert from 'node:assert/strict'
import { test } from 'node:test'
import { jsx } from 'remix/component/jsx-runtime'
import { renderToString } from 'remix/component/server'
import { examplePreview } from '../example.ts'
import { WorkspaceContent } from './workspace.tsx'

const [out, back] = examplePreview.activities
const virtual = { ...out, id: 3, name: 'Indoor session', sport: 'VirtualRide' }
const manual = { ...out, id: 4, name: 'Manual ride', unavailable: 'Manual entry' }

async function picker(selected: number[]) {
  const html = await renderToString(
    jsx(WorkspaceContent, {
      activities: [out, virtual, back, manual],
      connected: true,
      csrf: 'test',
      page: 1,
      hasMore: false,
      example: { selected, onSelection() {}, onPreview() {} },
    }),
  )
  const rows = html.match(/<label class="ride-row.*?<\/label>/gs) ?? []
  assert.equal(rows.length, 4)
  return { html, rows }
}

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
