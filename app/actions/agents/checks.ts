import { z } from 'zod'
import { publicOrigin, publicPages, type PublicPage } from '../../seo.ts'
import { sports } from '../../data/sports.ts'
import { maxPoints } from '../stitches/merge.ts'
import { routes } from '../../routes.ts'

const link = (page: PublicPage) => publicOrigin + publicPages[page].path
const maxSeconds = 31 * 86400
const readings = z.enum(['yes', 'no', 'unknown'])
const selection = z.strictObject({
  recordings: z
    .int()
    .min(0)
    .max(100)
    .describe('Number of distinct recordings under consideration.'),
  sameSport: readings.describe(
    'Do all recordings have the exact same supported sport type? Run and Trail Run differ.',
  ),
  timed: readings.describe(
    'Does every part have at least two increasing timed samples? Manual entries do not.',
  ),
  consecutive: readings.describe(
    'Does each part start strictly after the previous one ends? Simultaneous or touching samples count as no.',
  ),
  points: z
    .int()
    .min(0)
    .max(10000000)
    .optional()
    .describe('Total sample count if known. Omit if unknown.'),
})
const gap = z.strictObject({
  endSeconds: z
    .int()
    .min(0)
    .max(maxSeconds)
    .describe('Offset of the first part’s last sample in seconds from an arbitrary common start.'),
  startSeconds: z
    .int()
    .min(0)
    .max(maxSeconds)
    .describe(
      'Offset of the next part’s first sample from that same start, including any day change.',
    ),
})
const issues = {
  overlap: [
    'Use consecutive recordings',
    'Two devices tracking the same stretch produce overlapping samples. Keep both originals and check the times before choosing parts.',
    'stopGuide',
  ],
  duplicate: [
    'Check Strava before retrying',
    'Check the upload status and your activity list. Keep the originals while you investigate. Never delete or resubmit a pending or uncertain upload.',
    'duplicateGuide',
  ],
  pending: [
    'Wait for a confirmed result',
    'Check the activity list and the existing preview. Avoid a second upload or any removal while processing is unresolved.',
    'duplicateGuide',
  ],
  missing_gps: [
    'Check the timeline',
    'A timed indoor recording can use FIT without a map. Stitch cannot reconstruct missing positions.',
    'fitGuide',
  ],
  missing_samples: [
    'Find the recorded version',
    'A manual entry or a route without timestamps cannot be joined. Check whether the device finished syncing.',
    'stopGuide',
  ],
  mixed_sports: [
    'Check the exact sport types',
    'Choose one sport type across all parts. A Ride and a Virtual Ride are different types.',
    'compareGuide',
  ],
  sample_limit: [
    'Select fewer recordings',
    'Choose parts with at most ' +
      maxPoints.toLocaleString('en-GB') +
      ' timed samples in total. Stitch does not silently thin the tracks.',
    'guide',
  ],
  missing_heart_rate: [
    'Check the source recordings',
    'Stitch can only include available heart rate samples. The local GPX merger drops sensor extensions. Keep your original device files.',
    'heartGuide',
  ],
} as const
const issue = z.strictObject({
  issue: z.enum(Object.keys(issues) as [keyof typeof issues, ...(keyof typeof issues)[]]),
})
const exportAnswer = z.strictObject({
  answer: z.string(),
  guideUrl: z.url(),
  format: z.enum(['gpx', 'fit', 'check', 'unsupported']),
})
const format = z.strictObject({
  source: z.enum(['strava', 'local_gpx', 'local_fit']),
  gps: z
    .enum(['complete', 'partial', 'none', 'unknown'])
    .describe('Whether every timed sample has a position.'),
})
const base = { answer: z.string(), guideUrl: z.url() }
const requirements = {
  minRecordings: 2,
  maxRecordings: 8,
  maxPoints,
  minSamplesPerPart: 2,
  sports: Object.keys(sports),
  sameSport: true,
  overlap: false,
  manualEntries: false,
  answer:
    'Use two to eight distinct recordings of one supported sport with at most ' +
    maxPoints.toLocaleString('en-GB') +
    ' samples in total. Each part needs at least two increasing timestamps. Supported sports include ' +
    Object.keys(sports).join(', ') +
    '. The next part must start after the last sample of the previous part. A private preview checks the recordings before any upload.',
  guideUrl: link('guide'),
}

// One strict contract drives MCP, HTTP and the published API reference.
function define<I extends z.ZodObject, O extends z.ZodObject>(
  name: string,
  path: string,
  title: string,
  description: string,
  input: I,
  output: O,
  run: (args: z.infer<I>) => NoInfer<z.input<O>>,
) {
  return {
    name,
    path,
    title,
    description,
    input,
    output,
    run: (args: unknown) => output.parse(run(input.parse(args))),
  }
}
export const checks = [
  define(
    'check_merge_compatibility',
    routes.services.compatibility.href(),
    'Check a proposed merge',
    'Check general conditions for consecutive Strava recordings. Use only counts and categories. Never supply activity IDs, files, locations or exact times. This cannot validate an account.',
    selection,
    z.strictObject({
      ...base,
      verdict: z.enum(['blocked', 'check', 'likely']),
      reasons: z.array(z.string()),
    }),
    (args) => {
      const reasons: string[] = []
      if (args.recordings < 2 || args.recordings > 8)
        reasons.push('Choose two to eight different recordings.')
      if (args.sameSport === 'no') reasons.push('Choose one exact supported sport type.')
      if (args.timed === 'no') reasons.push('Each part needs at least two timed samples.')
      if (args.consecutive === 'no') reasons.push('Parts must not overlap or share an endpoint.')
      if (args.points !== undefined && args.points > maxPoints)
        reasons.push('The total exceeds ' + maxPoints.toLocaleString('en-GB') + ' samples.')
      if (args.points !== undefined && args.points < args.recordings * 2)
        reasons.push('Too few samples for the number of parts.')
      const blocked = reasons.length > 0
      if (args.sameSport === 'unknown') reasons.push('Check the sport type on each part.')
      if (args.timed === 'unknown') reasons.push('Check that every part has timed samples.')
      if (args.consecutive === 'unknown') reasons.push('Check the start and end of each part.')
      const verdict: 'blocked' | 'check' | 'likely' = blocked
        ? 'blocked'
        : reasons.length
          ? 'check'
          : 'likely'
      const answer =
        verdict === 'likely'
          ? 'Likely compatible. Preview in Stitch to verify the samples and export before changing anything.'
          : (blocked
              ? 'These parts cannot be joined as described. '
              : 'More information is needed. ') + reasons.join(' ')
      return {
        verdict,
        reasons,
        answer,
        guideUrl: link(args.consecutive === 'no' ? 'stopGuide' : 'compareGuide'),
      }
    },
  ),
  define(
    'calculate_merge_gap',
    routes.services.gap.href(),
    'Calculate a recording gap',
    'Subtract two relative offsets to distinguish a pause, identical timestamps and overlap. Use whole seconds from the same reference, up to 31 days. Never use dates, GPS or Unix timestamps.',
    gap,
    z.strictObject({
      ...base,
      seconds: z.int(),
      relation: z.enum(['gap', 'same_time', 'overlap']),
    }),
    ({ endSeconds, startSeconds }) => {
      const seconds = startSeconds - endSeconds
      const relation: 'gap' | 'overlap' | 'same_time' =
        seconds > 0 ? 'gap' : seconds < 0 ? 'overlap' : 'same_time'
      return {
        seconds,
        relation,
        answer:
          seconds > 0
            ? 'The ' +
              seconds +
              ' second gap counts towards elapsed time. No distance or movement is invented.'
            : seconds === 0
              ? 'Both samples share a timestamp. Stitch requires the next part to start later.'
              : 'The recordings overlap by ' +
                -seconds +
                ' seconds. Keep the originals and check your selection.',
        guideUrl: link('stopGuide'),
      }
    },
  ),
  define(
    'explain_merge_issue',
    routes.services.issue.href(),
    'Explain a merge problem',
    'Choose a known merge or upload issue to get safe next steps. Do not paste error logs, links, or activity data.',
    issue,
    z.strictObject({ ...base, title: z.string() }),
    ({ issue }) => {
      const [title, answer, page] = issues[issue]
      return { title, answer, guideUrl: link(page) }
    },
  ),
  define(
    'recommend_export_format',
    routes.services.format.href(),
    'Choose GPX or FIT',
    'Explain which format Stitch can produce based on the source and GPS coverage. No files, device identifiers or locations.',
    format,
    exportAnswer,
    ({ source, gps }): z.infer<typeof exportAnswer> => {
      const guideUrl = link('fitGuide')
      if (source === 'local_fit')
        return {
          format: 'unsupported',
          answer:
            'Stitch cannot open raw FIT files. Sync the recordings to Strava first and use the account workflow.',
          guideUrl,
        }
      if (source === 'local_gpx') {
        const full = gps === 'complete'
        return {
          format: full ? 'gpx' : gps === 'unknown' ? 'check' : 'unsupported',
          answer: full
            ? 'Use the local GPX merger. It keeps timed positions and elevation but drops sensors.'
            : 'Check that every point has a position and time. The local tool accepts timed GPX tracks only.',
          guideUrl: link('files'),
        }
      }
      return gps === 'unknown'
        ? {
            format: 'check',
            answer:
              'Stitch selects GPX for complete GPS and FIT otherwise. Check the private preview.',
            guideUrl,
          }
        : gps === 'complete'
          ? {
              format: 'gpx',
              answer:
                'Stitch generates GPX when all timed samples have a position. Available heart rate and cadence can be included as extensions.',
              guideUrl: link('heartGuide'),
            }
          : {
              format: 'fit',
              answer:
                'Stitch generates FIT when any part lacks complete GPS. Timed samples are still required.',
              guideUrl,
            }
    },
  ),
  define(
    'get_merge_requirements',
    routes.services.requirements.href(),
    'Get merge requirements',
    'List supported Strava sport types, sample requirements, recording limits and timing rules. No personal inputs.',
    z.strictObject({}),
    z.strictObject({
      ...base,
      minRecordings: z.int(),
      maxRecordings: z.int(),
      maxPoints: z.int(),
      minSamplesPerPart: z.int(),
      sports: z.array(z.string()),
      sameSport: z.boolean(),
      overlap: z.boolean(),
      manualEntries: z.boolean(),
    }),
    () => requirements,
  ),
] as const
export const publicToolNames = [
  'plan_activity_merge',
  'preview_sample_merge',
  ...checks.map((check) => check.name),
]
