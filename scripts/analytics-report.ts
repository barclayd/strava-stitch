import { loadFunnel } from './funnel.ts'
import {
  analyticsDeviceSummary,
  analyticsSummary,
  languageCounts,
  clientCounts,
} from './analytics-summary.ts'

if (process.argv.includes('--help')) {
  console.log(
    'Usage: npm run analytics -- [days]\nDefaults to 7 days (1–90 supported). Set CLOUDFLARE_API_TOKEN with Account Analytics Read permission. Account and dataset come from wrangler.jsonc; CLOUDFLARE_ACCOUNT_ID can override the account.',
  )
} else {
  try {
    const days = Number(process.argv[2] ?? 7)
    const rows = await loadFunnel(days),
      summary = analyticsSummary(rows),
      devices = analyticsDeviceSummary(rows)
    console.log(`Stitch funnel — last ${days} days (event counts, not unique people)`)
    console.log('Website by language')
    console.table(languageCounts(rows))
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
    console.log('Homepage video (connections are included in acquisition above)')
    console.table(summary.video)
    console.log('Demo exploration (separate from real outcomes):')
    console.table(summary.demo)
    console.log('Client event counts')
    console.table(clientCounts(rows))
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
      'Device categories are approximate. The mobile category includes both native apps. Some tablets report as desktops.',
    )
    console.log(
      'Downloads count files served, not confirmed saves. Earlier testing traffic cannot be removed retrospectively.',
    )
    console.log('All events by page, placement, reason, device and platform')
    console.table(rows)
    if (!rows.length) console.log('No recorded events in this period.')
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Unable to load analytics.')
    process.exitCode = 1
  }
}
