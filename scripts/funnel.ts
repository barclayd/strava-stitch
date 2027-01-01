import { unstable_readConfig } from 'wrangler'
import type { AnalyticsRow } from './analytics-summary.ts'

export async function loadFunnel(days: number, token = process.env.CLOUDFLARE_API_TOKEN) {
  if (!Number.isInteger(days) || days < 1 || days > 90)
    throw new Error('Choose a whole number of days from 1 to 90.')

  return queryFunnel(`timestamp >= NOW() - INTERVAL '${days}' DAY`, token)
}

export function loadPeriod(start: Date, end: Date, token = process.env.CLOUDFLARE_API_TOKEN) {
  const sqlDate = (date: Date) => date.toISOString().slice(0, 19).replace('T', ' ')
  return queryFunnel(
    `timestamp >= toDateTime('${sqlDate(start)}') AND timestamp < toDateTime('${sqlDate(end)}')`,
    token,
    true,
  )
}

async function queryFunnel(period: string, token: string | undefined, details = false) {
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
  const extra = details ? ', blob8 AS guide, blob9 AS encoding, blob10 AS timing' : ''
  const group =
    'event, page, placement, reason, device, platform, language, channel' +
    (details ? ', guide, encoding, timing' : '')
  const response = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${account}/analytics_engine/sql`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(30000),
      body: `SELECT blob1 AS event, blob2 AS page, blob3 AS placement, blob5 AS reason, blob6 AS device, blob11 AS platform, blob12 AS language, blob7 AS channel${extra}, SUM(_sample_interval * double1) AS total
FROM ${dataset}
WHERE ${period} AND blob4 = 'v1'
GROUP BY ${group}
ORDER BY ${group}
LIMIT 10000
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

  if (result.data.length >= 10000)
    throw new Error(
      'Analytics row limit reached. Split the reporting window before comparing totals.',
    )
  return result.data
}
