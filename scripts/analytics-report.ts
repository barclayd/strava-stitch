import { unstable_readConfig } from 'wrangler'
import { analyticsDeviceSummary, analyticsSummary, type AnalyticsRow } from './analytics-summary.ts'

if (process.argv.includes('--help')) {
  console.log(
    'Usage: npm run analytics -- [days]\nDefaults to 7 days (1–90 supported). Set CLOUDFLARE_API_TOKEN with Account Analytics Read permission. Account and dataset come from wrangler.jsonc; CLOUDFLARE_ACCOUNT_ID can override the account.',
  )
} else {
  try {
    const days = Number(process.argv[2] ?? 7)
    if (!Number.isInteger(days) || days < 1 || days > 90)
      throw new Error('Choose a whole number of days from 1 to 90.')
    const token = process.env.CLOUDFLARE_API_TOKEN
    if (!token)
      throw new Error(
        'Set CLOUDFLARE_API_TOKEN to a Cloudflare token with Account Analytics Read permission.',
      )
    const config = unstable_readConfig({ config: 'wrangler.jsonc', env: 'production' }),
      account = process.env.CLOUDFLARE_ACCOUNT_ID ?? config.account_id,
      dataset = config.analytics_engine_datasets.find(
        (binding: { binding: string; dataset?: string }) => binding.binding === 'FUNNEL',
      )?.dataset
    if (
      !account ||
      !/^[a-f0-9]{32}$/.test(account) ||
      !dataset ||
      !/^[a-zA-Z_][a-zA-Z_0-9]*$/.test(dataset)
    )
      throw new Error(
        'Configure the production Cloudflare account and FUNNEL dataset in wrangler.jsonc.',
      )
    const response = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${account}/analytics_engine/sql`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(30000),
        body: `SELECT blob1 AS event, blob2 AS page, blob3 AS placement, blob5 AS reason, blob6 AS device, SUM(_sample_interval * double1) AS total
FROM ${dataset}
WHERE timestamp >= NOW() - INTERVAL '${days}' DAY AND blob4 = 'v1'
GROUP BY event, page, placement, reason, device
ORDER BY event, page, placement, reason, device
FORMAT JSON`,
      },
    )
    if (!response.ok)
      throw new Error(
        `Cloudflare returned HTTP ${response.status}. Check Account Analytics Read permission and that production has received its first event.`,
      )
    const result = (await response.json()) as {
      data?: AnalyticsRow[]
    }
    if (!Array.isArray(result.data)) throw new Error('Cloudflare did not return analytics rows.')
    const rows = result.data,
      summary = analyticsSummary(rows),
      devices = analyticsDeviceSummary(rows)
    console.log(`Stitch funnel — last ${days} days (event counts, not unique people)`)
    console.log('Real stitch outcomes:')
    console.table(summary.outcomes)
    console.log('Acquisition and upload attempts:')
    console.table(summary.acquisition)
    console.log('Assistant guides and public tools (includes automated calls)')
    console.table(summary.agents)
    console.log('Account connector previews and athlete-confirmed uploads')
    console.table(summary.assisted)
    const [created, , completed] = summary.assisted
    console.log(
      'Completions per preview',
      created.events ? ((100 * completed.events) / created.events).toFixed(1) + '%' : 'n/a',
    )
    console.log('Demo exploration (separate from real outcomes):')
    console.table(summary.demo)
    console.log('Device event counts (not_recorded = historical events without a device category):')
    console.table(devices.counts)
    const percent = (rate: number | null) => (rate === null ? 'n/a' : `${rate.toFixed(1)}%`)
    console.log('Device event ratios (%; n/a = no denominator events):')
    console.table(
      devices.rates.map((row) => ({
        device: row.device,
        'Connected / started': percent(row.connectionCompletion),
        'Preview success / all results': percent(row.previewSuccess),
        'Upload starts / previews': percent(row.uploadsPerPreview),
        'Uploaded / started': percent(row.uploadCompletion),
      })),
    )
    console.log(
      'These are event ratios, not unique-user conversion rates. Reconnects, retries, reporting boundaries and device changes can put ratios above 100%. Small counts are not reliable experiment results.',
    )
    console.log(
      'Device categories describe the browser making each request and are approximate; some tablets report as desktops. Historical events cannot be assigned a device.',
    )
    console.log(
      'Downloads count files served, not confirmed saves. Earlier testing traffic cannot be removed retrospectively.',
    )
    console.log('All events, broken down by page, placement, reason and device:')
    console.table(rows)
    if (!rows.length) console.log('No recorded events in this period.')
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Unable to load analytics.')
    process.exitCode = 1
  }
}
