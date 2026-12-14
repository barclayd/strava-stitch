import { unstable_readConfig } from 'wrangler'
import type { AnalyticsRow } from './analytics-summary.ts'

export async function loadFunnel(days: number, token = process.env.CLOUDFLARE_API_TOKEN) {
  if (!Number.isInteger(days) || days < 1 || days > 90)
    throw new Error('Choose a whole number of days from 1 to 90.')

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

  return result.data
}
