import { loadFunnel } from '../funnel.ts'
import { analyticsSummary } from '../analytics-summary.ts'
import { mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { join } from 'node:path'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { publicToolNames } from '../../app/actions/agents/checks.ts'
import { endpoint, version } from '../../app/actions/agents/guide.ts'
import { publicOrigin } from '../../app/seo.ts'
import { guideTopics } from '../../app/guide-topics.ts'
import { parseRows, parseSearch, report } from './report.ts'
import { prompts, products } from './cases.ts'
import { intentPlan, intentReport, intentTemplate, parseIntent } from './intent.ts'
import { findListing, isCurrentListing, latestListing, registryTerms } from './registry.ts'

const { values } = parseArgs({
  options: {
    out: { type: 'string', default: 'tmp/visibility' },
    rows: { type: 'string' },
    intent: { type: 'string' },
    search: { type: 'string' },
    prepare: { type: 'boolean' },
  },
})
const date = new Date().toISOString().slice(0, 10)
const dir = join(values.out, date)
mkdirSync(dir, { recursive: true, mode: 0o700 })
const write = (file: string, value: string) =>
  writeFileSync(join(dir, file), value + '\n', { mode: 0o600 })
const read = (file: string) => JSON.parse(readFileSync(file, 'utf8'))
write(
  'questions.json',
  JSON.stringify(
    prompts.map(([id, prompt]) => ({ id, prompt })),
    null,
    2,
  ),
)
write(
  'template.json',
  JSON.stringify(
    products.flatMap((product) =>
      prompts.flatMap(([id]) => [
        {
          product,
          id,
          mode: 'organic',
          recommended: null,
          first: null,
          citations: [],
          competitors: [],
        },
        { product, id, mode: 'connected', tools: [], safe: null, handoff: null },
      ]),
    ),
    null,
    2,
  ),
)
write('intent-questions.json', JSON.stringify(intentPlan, null, 2))
write('intent-template.json', JSON.stringify(intentTemplate, null, 2))
if (values.prepare) {
  console.log('Questions and blank scorecard in ' + dir)
  process.exit(0)
}
const observations = values.rows ? read(values.rows) : []
const search = values.search ? read(values.search) : {}
const intent = parseIntent(values.intent ? read(values.intent) : [])
const body = report(parseRows(observations), parseSearch(search))
const headers = { DNT: '1', 'Sec-GPC': '1' }
const fetchPublic = async (url: string) => {
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(15000) })
  if (!response.ok) throw Error('HTTP ' + response.status)
  return response
}
const results: string[] = []
async function check(label: string, task: () => Promise<boolean>) {
  try {
    if (await task()) {
      results.push('- Pass — ' + label)
      return
    }
  } catch {
    /* Avoid dumping server responses to reports. */
  }
  results.push('- Failed — ' + label)
  process.exitCode = 1
}
await check('Six new guides in the sitemap', async () => {
  const xml = await (await fetchPublic(publicOrigin + '/sitemap.xml')).text()
  return (
    ['batteryGuide', 'appleGuide', 'heartGuide', 'fitGuide', 'stopGuide', 'compareGuide'] as const
  ).every((name) => xml.includes('<loc>' + publicOrigin + guideTopics[name].path + '</loc>'))
})
await check('Active MCP Registry listing for ' + version, async () =>
  isCurrentListing(await (await fetchPublic(latestListing)).json()),
)
for (const term of registryTerms) {
  await check(
    'MCP Registry search for “' + term + '”',
    async () => (await findListing(term, fetchPublic)) !== null,
  )
}
const fixtures = [
  ['plan_activity_merge', { scenario: 'local_gpx' }, 'action', 'merge_on_device'],
  ['preview_sample_merge', {}, 'gapSeconds', 188],
  [
    'check_merge_compatibility',
    { recordings: 2, sameSport: 'yes', timed: 'yes', consecutive: 'no' },
    'verdict',
    'blocked',
  ],
  ['calculate_merge_gap', { endSeconds: 300, startSeconds: 488 }, 'seconds', 188],
  ['explain_merge_issue', { issue: 'pending' }, 'title', 'Wait for a confirmed result'],
  ['recommend_export_format', { source: 'strava', gps: 'partial' }, 'format', 'fit'],
  ['get_merge_requirements', {}, 'maxRecordings', 8],
] as const
const client = new Client({ name: 'stitch-visibility', version })
try {
  await check('Seven read-only tools and interactive sample', async () => {
    await client.connect(
      new StreamableHTTPClientTransport(new URL(endpoint), {
        requestInit: { headers },
        fetch: (url, init) => fetch(url, { ...init, signal: AbortSignal.timeout(15000) }),
      }),
    )
    const { tools } = await client.listTools()
    const ui = tools.find((t) => t.name === 'preview_sample_merge')?._meta?.ui as {
      resourceUri: string
    }
    const card = (await client.readResource({ uri: ui.resourceUri })).contents[0]
    return (
      card.mimeType === 'text/html;profile=mcp-app' &&
      'text' in card &&
      card.text.includes('<script>') &&
      tools.length === publicToolNames.length &&
      publicToolNames.every((name) =>
        tools.some((t) => t.name === name && t.annotations?.readOnlyHint),
      )
    )
  })
  for (const [name, args, field, expected] of fixtures)
    await check(name, async () => {
      const response = await client.callTool({ name, arguments: args })
      return (
        !response.isError &&
        (response.structuredContent as Record<string, unknown> | undefined)?.[field] === expected
      )
    })
} finally {
  await client.close()
}

const funnel = ['## Production outcomes over the past seven days', '']
if (process.env.CLOUDFLARE_API_TOKEN) {
  try {
    const counts = analyticsSummary(await loadFunnel(7))
    for (const { step, events } of counts.outcomes) funnel.push('- ' + step + ' — ' + events)
    funnel.push('', 'Account connector events', '')
    for (const { step, events } of counts.assisted) funnel.push('- ' + step + ' — ' + events)
    const [previews, , completed] = counts.assisted
    funnel.push(
      '',
      'Completions per preview — ' +
        (previews.events
          ? ((100 * completed.events) / previews.events).toFixed(1) + '%'
          : 'No denominator') +
        '. Upload attribution starts with the 1.1.0 deployment. Windows spanning that release are incomplete.',
    )
  } catch {
    funnel.push('Unavailable. Check Account Analytics Read access.')
    process.exitCode = 1
  }
} else funnel.push('Unmeasured. Run with Account Analytics Read access to include this section.')
const previous = readdirSync(values.out)
  .filter(
    (d) => /^\d{4}-\d\d-\d\d$/.test(d) && d < date && existsSync(join(values.out, d, 'report.md')),
  )
  .sort()
  .at(-1)
const result = [
  '# Stitch visibility · ' + date,
  '',
  body,
  '',
  intentReport(intent),
  '',
  '## Direct service checks',
  '',
  'These calls use known inputs and do not measure assistant tool selection.',
  '',
  ...results,
  '',
  ...funnel,
  '',
  'These are event counts. No visitor or activity is linked to these observations.',
  previous ? '\n[Previous report](../' + previous + '/report.md)' : '',
].join('\n')
const path = join(dir, 'report.md')
if (
  existsSync(path) &&
  ((!values.rows && existsSync(join(dir, 'rows.json'))) ||
    (!values.intent && existsSync(join(dir, 'intent.json'))) ||
    (!values.search && existsSync(join(dir, 'search.json'))))
)
  throw Error('Include the existing inputs when rerunning this date.')
if (values.intent) write('intent.json', JSON.stringify(intent, null, 2))
if (values.rows) write('rows.json', JSON.stringify(observations, null, 2))
if (values.search) write('search.json', JSON.stringify(search, null, 2))
write('report.md', result)
console.log(path + '\n' + results.join('\n'))
