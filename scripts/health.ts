import { execFileSync } from 'node:child_process'
import { loadPeriod } from './funnel.ts'
import { completedWeeks, healthReport } from './health-report.ts'

function credential() {
  if (process.env.CLOUDFLARE_API_TOKEN || !process.argv.includes('--wrangler'))
    return process.env.CLOUDFLARE_API_TOKEN
  try {
    const raw = execFileSync('./node_modules/.bin/wrangler', ['auth', 'token', '--json'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 30000,
    })
    const { token } = JSON.parse(raw)
    if (typeof token === 'string' && token) return token
  } catch {
    /* Wrangler output may contain credentials. */
  }
  throw new Error(
    'Sign in with Wrangler or supply CLOUDFLARE_API_TOKEN with Account Analytics Read access.',
  )
}

try {
  const token = credential()
  const { previous, start, end, label } = completedWeeks()
  const [current, prior] = await Promise.all([
    loadPeriod(start, end, token),
    loadPeriod(previous, start, token),
  ])
  console.log(healthReport(current, prior, label))
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Unable to load the Stitch health report.')
  process.exitCode = 1
}
