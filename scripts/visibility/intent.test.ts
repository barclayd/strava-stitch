import { test } from 'node:test'
import assert from 'node:assert/strict'
import { intentPlan, intentTemplate, parseIntent, intentReport } from './intent.ts'
import { products, prompts } from './cases.ts'

test('independent repeats rotate the order and preserve the original wording', () => {
  assert.equal(intentPlan.length, 15)
  assert.equal(intentTemplate.length, products.length * 15)
  assert.equal(prompts.length, 35)
  assert.equal(new Set([0, 5, 10].map((i) => intentPlan[i].id)).size, 3)
  for (const id of new Set(intentPlan.map((q) => q.id))) {
    const rows = intentPlan.filter((q) => q.id === id)
    assert.deepEqual(
      rows.map((r) => r.trial),
      [1, 2, 3],
    )
    if (id === 'mobile' || id === 'split-run')
      assert.equal(rows[0].prompt, prompts.find(([name]) => name === id)?.[1])
  }
  assert.doesNotMatch(JSON.stringify(intentPlan), /stitch|gotoes|backup|confirmation/i)
})
const run = {
  product: 'Gemini',
  id: 'split-run',
  trial: 1,
  first: 'Stitch',
  direct: true,
  backup: false,
  confirmation: null,
}
const noAnswer = { ...run, trial: 2, first: 'no answer', direct: null, backup: null }
test('retain non-answers, exclude unavailable runs and keep the diagnostic out of totals', () => {
  const report = intentReport(parseIntent([run, noAnswer, { ...run, id: 'no-export-run' }]))
  assert.ok(report.includes('| split-run | 2/3 | 1 | 1/2 | 0 | – | 1/1 | 0/1 | – |'))
  assert.ok(report.includes('| Four questions | 2/12 | 1 | 1/2 |'))
  assert.ok(report.includes('Diagnostic only · no-export-run | 1/3 | 0 | 1/1 |'))
  assert.ok(report.includes('### Claude\n\nUnmeasured.'))
  assert.ok(report.includes('| mobile | 0/3 | – |'))
})
test('reject duplicate trials, invalid scores, blank templates and arbitrary response data', () => {
  assert.throws(() => parseIntent([run, run]), /Duplicate/)
  for (const row of [
    { ...run, trial: 4 },
    { ...run, id: 'typo' },
    { ...noAnswer, direct: false },
    { ...run, answer: 'text' },
    intentTemplate[0],
  ])
    assert.throws(() => parseIntent([row]))
})
