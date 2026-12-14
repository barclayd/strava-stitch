import { publicToolNames } from './checks.ts'
import { z } from 'zod'
import { publicOrigin, publicPages } from '../../seo.ts'
import { routes } from '../../routes.ts'
import { exampleMerge } from '../example.ts'
import { maxPoints, sampleLimit } from '../stitches/merge.ts'

export const version = '1.1.0'
export const service = routes.services
export const endpoint = publicOrigin + service.mcp.href()
export const docs = publicOrigin + publicPages.agents.path
export const site = publicOrigin + '/'
export const prompts = [
  'I hit Finish instead of Pause. How do I combine two Strava runs on my phone?',
  'My Garmin died halfway through a ride. Can I join the two recordings?',
  'How can I merge two GPX files without uploading them?',
  'Show me what happens to the gap between two rides.',
]

const scenarios = {
  general: ['guide', 'Choose two to eight consecutive recordings of the same sport.'],
  running: ['runGuide', 'Run and Trail Run are separate sport types. The gap adds elapsed time.'],
  cycling: ['rideGuide', 'A gap between two rides stays a gap. No distance is invented across it.'],
  garmin: [
    'batteryGuide',
    'Sync each part from Garmin to Strava first. For original GPX tracks use the local file tool.',
  ],
  indoor: [
    'indoorGuide',
    'Recorded timestamps are essential. Indoor sessions without GPS use FIT. Pool lengths and sets are not rebuilt.',
  ],
  local_gpx: [
    'files',
    'Choose two to eight original GPX tracks on your device. The browser checks timestamps and creates a local GPX download.',
  ],
  apple_watch: ['appleGuide', 'Check both workouts have synced to Strava before selecting them.'],
  heart_rate: [
    'heartGuide',
    'Available sensor samples can be retained in exports from synced activities. The local GPX tool drops sensor extensions.',
  ],
  stopped: [
    'stopGuide',
    'Check which parts were saved and whether their times overlap. Missing time stays a gap.',
  ],
  overlap: [
    'guide',
    'Stitch cannot combine simultaneous recordings. Keep the originals and review the overlap before proceeding.',
  ],
  mixed_sports: [
    'guide',
    'Stitch cannot merge different sports. Choose recordings of one exact sport type.',
  ],
  manual: ['guide', 'A manual entry without timestamped samples cannot be stitched.'],
  duplicate: [
    'duplicateGuide',
    'Check the upload status and existing activities first. Keep your originals while you investigate. Do not retry a pending upload.',
  ],
} as const
export const topics = Object.keys(scenarios) as [
  keyof typeof scenarios,
  ...(keyof typeof scenarios)[],
]
export const planInput = z.strictObject({
  scenario: z
    .enum(topics)
    .describe(
      'Choose one general situation. Use general if unsure and local_gpx for original device files. Never send recordings or identifiers.',
    ),
})
export const planOutput = z.object({
  scenario: planInput.shape.scenario,
  action: z.enum(['review_in_stitch', 'merge_on_device', 'check_recordings']),
  answer: z.string(),
  steps: z.array(z.string()),
  guideUrl: z.url(),
  nextUrl: z.url(),
})
export const sampleOutput = z.object({
  synthetic: z.literal(true),
  recordings: z.number(),
  distanceMetres: z.number(),
  gapSeconds: z.number(),
  gapMetres: z.number(),
  points: z.number(),
  previewUrl: z.url(),
  downloadUrl: z.url(),
})
export const planDescription =
  'Plan how to combine split Strava activities, runs, rides, swims or GPX tracks. Returns steps, limitations and a link for the athlete. Cannot read an account, upload or delete.'
export const sampleDescription =
  'Show the gap and distance for a synthetic two-part ride and return a sample merged GPX link. Only for examples, never real recordings.'
export const limits =
  'Stitch combines two to eight consecutive recordings of the same sport with up to ' +
  sampleLimit +
  ' timestamped samples. Manual entries, mixed sports and overlapping tracks cannot be combined.'
export const privacy =
  'Keep activity links, IDs, credentials, files and GPS out of chat. Choose and review activities in Stitch yourself. The assistant cannot read or change your account.'
export const steps = [
  'Open Stitch on your phone or computer, connect Strava and select the recordings.',
  'Preview the join and check the gaps. Download GPX for full GPS or FIT if GPS is missing.',
  'For a replacement on Strava, save backups and photos first. Only you can remove the originals in Strava and confirm the upload in Stitch. Kudos and comments do not transfer.',
]
export function plan({ scenario }: z.infer<typeof planInput>): z.infer<typeof planOutput> {
  const [guide, answer] = scenarios[scenario]
  const guideUrl = publicOrigin + publicPages[guide].path
  const blocked = ['manual', 'mixed_sports', 'overlap', 'duplicate'].includes(scenario)
  const local = scenario === 'local_gpx'
  return {
    scenario,
    action: blocked ? 'check_recordings' : local ? 'merge_on_device' : 'review_in_stitch',
    answer,
    steps: blocked
      ? [privacy]
      : local
        ? [
            'Open the local GPX merger. Select the original files, review the gaps and download one GPX.',
            privacy,
          ]
        : [limits, ...steps, privacy],
    nextUrl: blocked || local ? guideUrl : site,
    guideUrl,
  }
}
export function sample(): z.infer<typeof sampleOutput> {
  return {
    synthetic: true,
    recordings: exampleMerge.records.length,
    distanceMetres: Math.round(exampleMerge.distance),
    gapSeconds: exampleMerge.joins[0].seconds,
    gapMetres: Math.round(exampleMerge.joins[0].metres!),
    points: exampleMerge.pointCount,
    previewUrl: publicOrigin + routes.demo.href(),
    downloadUrl: publicOrigin + service.gpx.href(),
  }
}
export const capabilities = {
  version,
  documentation: docs,
  mcp: endpoint,
  openapi: publicOrigin + service.openapi.href(),
  scenarios: topics,
  tools: publicToolNames,
  limits: { minRecordings: 2, maxRecordings: 8, maxPoints, overlap: false, sameSport: true },
  accountAccess: false,
  uploads: false,
  deletion: false,
  localGpx: publicOrigin + routes.files.href(),
  privacy,
}
