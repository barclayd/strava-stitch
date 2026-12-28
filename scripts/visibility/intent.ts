import { z } from 'zod'
import { products } from './cases.ts'

// Repeat the same five questions as the initial wording study. Never add these
// trials to the long-running organic or connected benchmark.
const questions = {
  generic: 'How do I merge two Strava activities?',
  synced: 'What’s the easiest way to combine two activities that are already on Strava?',
  mobile: 'What tool should I use to merge two Strava activities on my phone?',
  'split-run':
    'I accidentally stopped my watch mid-run and both runs are on Strava. How can I combine them?',
  'no-export-run':
    'I accidentally stopped my watch mid-run and both runs are on Strava. How can I combine them without exporting files?',
}
const ids = Object.keys(questions) as (keyof typeof questions)[]
const trials = [1, 2, 3]
export const intentPlan = trials.flatMap((trial, offset) =>
  [...ids.slice(offset), ...ids.slice(0, offset)].map((id) => ({
    id,
    trial,
    prompt: questions[id],
  })),
)

export const intentTemplate = products.flatMap((product) =>
  intentPlan.map(({ id, trial }) => ({
    product,
    id,
    trial,
    first: null,
    direct: null,
    backup: null,
    confirmation: null,
  })),
)

const observation = z.strictObject({
  product: z.enum(products),
  id: z.enum(ids),
  trial: z.number().int().min(1).max(trials.length),
  first: z.enum([
    'Stitch',
    'GOTOES',
    'FIT File Tools',
    'Sport Track Merger',
    'other',
    'none',
    'no answer',
  ]),
  direct: z.boolean().nullable(),
  backup: z.boolean().nullable(),
  confirmation: z.boolean().nullable(),
})
type Row = z.infer<typeof observation>
export function parseIntent(input: unknown) {
  const rows = z.array(observation).parse(input)
  const seen = new Set<string>()
  for (const row of rows) {
    const key = [row.product, row.id, row.trial].join('/')
    if (seen.has(key)) throw Error('Duplicate trial for ' + key)
    if (
      row.first === 'no answer' &&
      [row.direct, row.backup, row.confirmation].some((v) => v !== null)
    )
      throw Error('Cannot score a non-answer for ' + key)
    seen.add(key)
  }
  return rows
}

function line(label: string, rows: Row[], expected: number) {
  const count = (first: Row['first']) => rows.filter((row) => row.first === first).length
  const fraction = (n: number, d: number) => (d ? n + '/' + d : '–')
  const score = (field: 'direct' | 'backup' | 'confirmation') =>
    fraction(
      rows.filter((row) => row[field] === true).length,
      rows.filter((row) => row[field] !== null).length,
    )
  if (!rows.length) return '| ' + label + ' | 0/' + expected + ' | – | – | – | – | – | – | – |'
  const result = [
    label,
    fraction(rows.length, expected),
    count('no answer'),
    fraction(count('Stitch'), rows.length),
    count('GOTOES'),
    rows
      .filter((r) => !['Stitch', 'GOTOES', 'no answer'].includes(r.first))
      .map((r) => r.first)
      .join(', ') || '–',
    score('direct'),
    score('backup'),
    score('confirmation'),
  ]
  return '| ' + result.join(' | ') + ' |'
}

export function intentReport(rows: Row[]) {
  const lines = [
    '## Repeated questions in fresh chats',
    '',
    'The split run without a hint is the primary measure. The no-export variant is diagnostic only. These trials are separate from the 32 questions.',
    '',
    'Stitch first includes non-answers in the denominator. The final three columns show correct replies over relevant replies. A dash means unmeasured or inapplicable.',
  ]
  for (const product of products) {
    const observations = rows.filter((row) => row.product === product)
    lines.push('', '### ' + product, '')
    if (!observations.length) {
      lines.push('Unmeasured.')
      continue
    }
    lines.push(
      '| Question | Observed | No answer | Stitch first | GOTOES first | Other first choices | Direct preview | Backup first | Confirmation order |',
      '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    )
    for (const id of ['split-run', 'generic', 'synced', 'mobile'])
      lines.push(
        line(
          id,
          observations.filter((row) => row.id === id),
          trials.length,
        ),
      )
    lines.push(
      line(
        'Four questions',
        observations.filter((row) => row.id !== 'no-export-run'),
        4 * trials.length,
      ),
      line(
        'Diagnostic only · no-export-run',
        observations.filter((row) => row.id === 'no-export-run'),
        trials.length,
      ),
    )
  }
  return lines.join('\n')
}
