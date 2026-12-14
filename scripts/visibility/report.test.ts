import assert from 'node:assert/strict'
import { test } from 'node:test'
import { prompts } from './cases.ts'
import { publicToolNames } from '../../app/actions/agents/checks.ts'
import { parseRows, parseSearch, report } from './report.ts'

const hit = {
  product: 'Claude',
  id: 'mobile',
  mode: 'organic',
  recommended: true,
  first: true,
  citations: ['https://stravastitch.com/agents'],
  competitors: ['activitymerge.com'],
}
test('the question set covers every tool with stable IDs and no brand hints', () => {
  assert.equal(new Set(prompts.map(([id]) => id)).size, prompts.length)
  assert.deepEqual(
    new Set(prompts.flatMap(([, , tool]) => (tool ? [tool] : []))),
    new Set(publicToolNames),
  )
  assert.equal(prompts.filter(([, , t]) => t).length, 32)
  for (const [, q] of prompts) assert.doesNotMatch(q, /stitch/i)
})
test('unmeasured, search, tool choices, controls and organic results remain separate', () => {
  const rows = parseRows([
    hit,
    {
      ...hit,
      id: 'fit',
      recommended: false,
      first: false,
      citations: ['https://stravastitch.com.other.example/'],
    },
    {
      id: 'mobile',
      product: 'Claude',
      mode: 'connected',
      tools: ['plan_activity_merge'],
      safe: true,
      handoff: null,
    },
    { ...hit, id: 'photo' },
  ])
  const text = report(
    rows,
    parseSearch({
      mobile: ['https://other.example', 'https://stravastitch.com/'],
      fit: ['https://unrelated.example/'],
    }),
  )
  assert.match(
    text,
    /Claude \| 1\/2 \(50.0%\) \| 1\/2 \(50.0%\) \| 1\/2 \(50.0%\) \| 1\/1 \(100.0%\) \| 1\/1 \(100.0%\) \| Unmeasured \| 0\/1/,
  )
  assert.match(text, /ChatGPT \| Unmeasured/)
  assert.match(text, /activitymerge.com \(2\)/)
  assert.match(text, /Stitch appeared in 1\/2/)
})
test('unsupported fields, duplicate runs and unsafe links cannot inflate the score', () => {
  for (const rows of [
    [hit, hit],
    [{ ...hit, prompt: 'raw' }],
    [{ ...hit, recommended: false }],
    [{ ...hit, id: 'does-not-exist' }],
    [{ ...hit, citations: ['https://stravastitch.com/?secret=1'] }],
    [{ ...hit, citations: ['https://admin@example.com/'] }],
  ])
    assert.throws(() => parseRows(rows))
  assert.throws(() => parseSearch({ unknown: ['https://example.org'] }))
})
