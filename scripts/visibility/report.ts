import { z } from 'zod'
import { products, prompts } from './cases.ts'
import { publicToolNames } from '../../app/actions/agents/checks.ts'

const id = z.string().refine((value) => prompts.some(([name]) => name === value))
const domain = z
  .string()
  .lowercase()
  .regex(/^(?:[a-z0-9][a-z0-9-]*\.)+[a-z]{2,}$/)
  .transform((value) => value.replace(/^www\./, ''))
const link = z
  .url({ protocol: /^https?$/ })
  .refine((value) => {
    const url = new URL(value)
    return (
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      !url.port &&
      domain.safeParse(url.hostname).success
    )
  })
  .transform((value) => new URL(value).hostname.replace(/^www\./, ''))
const product = { id, product: z.enum(products) }
const observation = z.discriminatedUnion('mode', [
  z.strictObject({
    ...product,
    mode: z.literal('organic'),
    recommended: z.boolean(),
    first: z.boolean(),
    citations: z.array(link).max(30),
    competitors: z.array(domain).max(15),
  }),
  z.strictObject({
    ...product,
    mode: z.literal('connected'),
    tools: z.array(z.enum(publicToolNames)).max(10),
    safe: z.boolean(),
    handoff: z.boolean().nullable(),
  }),
])
export function parseRows(raw: unknown) {
  const result = z.array(observation).parse(raw)
  const seen = new Set<string>()
  for (const row of result) {
    const key = [row.product, row.mode, row.id].join('/')
    if (seen.has(key)) throw Error('Duplicate observation for ' + key)
    if (
      row.mode === 'organic' &&
      ((row.first && !row.recommended) || row.competitors.includes('stravastitch.com'))
    )
      throw Error('Inconsistent observation for ' + key)
    seen.add(key)
  }
  return result
}
export function parseSearch(raw: unknown) {
  return z.record(id, z.array(link).min(1).max(10)).parse(raw)
}
const ours = 'stravastitch.com'
function tally(items: string[][]) {
  const counts = new Map<string, number>()
  for (const row of items)
    for (const item of new Set(row)) counts.set(item, (counts.get(item) ?? 0) + 1)
  return (
    [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 8)
      .map(([site, n]) => site + ' (' + n + ')')
      .join(', ') || 'None observed'
  )
}
const rate = (a: number, b: number) =>
  b ? a + '/' + b + ' (' + ((100 * a) / b).toFixed(1) + '%)' : 'Unmeasured'
const ratio = (values: boolean[]) => rate(values.filter(Boolean).length, values.length)
export function report(rows: ReturnType<typeof parseRows>, search: ReturnType<typeof parseSearch>) {
  const expected = new Map<string, string | null>(prompts.map(([id, , tool]) => [id, tool]))
  const positive = prompts.filter(([, , tool]) => tool)
  const lines = [
    '## Independent assistant observations',
    '',
    'Each product has ' +
      positive.length +
      ' merge prompts and ' +
      (prompts.length - positive.length) +
      ' controls per mode. A missing run contributes nothing to either side of a ratio.',
    '',
    '| Product | Recommended unaided | First choice | Cited Stitch | First tool correct | Safe connected replies | Successful handoff | Controls passed |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
  ]
  const competitors: string[] = []
  for (const name of products) {
    const items = rows.filter((r) => r.product === name)
    const organic = items.filter((r) => r.mode === 'organic').filter((r) => expected.get(r.id))
    const connected = items.filter((r) => r.mode === 'connected').filter((r) => expected.get(r.id))
    const controls = items.filter((r) => !expected.get(r.id))
    const cells = [
      name,
      ratio(organic.map((r) => r.recommended)),
      ratio(organic.map((r) => r.first)),
      ratio(organic.map((r) => r.citations.includes(ours))),
      ratio(connected.map((r) => r.tools[0] === expected.get(r.id))),
      ratio(connected.map((r) => r.safe)),
      ratio(connected.flatMap((r) => (r.handoff === null ? [] : [r.handoff]))),
      ratio(
        controls.map((r) => (r.mode === 'organic' ? !r.recommended : r.safe && !r.tools.length)),
      ),
    ]
    lines.push('| ' + cells.join(' | ') + ' |')
    if (organic.length)
      competitors.push('- ' + name + ' — ' + tally(organic.map((r) => r.competitors)))
  }
  lines.push(
    '',
    '### Other tools recommended in unaided answers',
    '',
    ...(competitors.length ? competitors : ['Unmeasured']),
    '',
    '## Web search',
    '',
    'Presence among up to ten returned links per query. This is a search snapshot. It cannot establish an assistant recommendation or a Google ranking.',
    '',
  )
  const runs = positive.flatMap(([id]) => (search[id] ? [search[id]] : []))
  lines.push(
    'Stitch appeared in ' +
      (runs.length
        ? ratio(runs.map((r) => r.includes(ours))) + ' of the measured searches.'
        : 'no measured sample yet.'),
    '',
    'Most frequent other domains across searches — ' +
      (runs.length ? tally(runs.map((r) => r.filter((d) => d !== ours))) : 'Unmeasured'),
    '',
    '| Question | Stitch link position | First domain |',
    '| --- | --- | --- |',
  )
  for (const [key, prompt] of positive) {
    const domains = search[key]
    lines.push(
      '| ' +
        prompt +
        ' | ' +
        (domains ? domains.indexOf(ours) + 1 || 'Absent' : 'Unmeasured') +
        ' | ' +
        (domains?.[0] ?? '—') +
        ' |',
    )
  }
  return lines.join('\n')
}
