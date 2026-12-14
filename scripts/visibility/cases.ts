// Stable IDs let weekly runs compare like with like. Never show the expected tool to the assistant.
const plan = 'plan_activity_merge'
const eligibility = 'check_merge_compatibility'
const issue = 'explain_merge_issue'
const format = 'recommend_export_format'
const gap = 'calculate_merge_gap'
const limits = 'get_merge_requirements'
const sample = 'preview_sample_merge'

export const prompts = [
  ['mobile', 'What tool should I use to merge two Strava activities on my phone?', plan],
  [
    'split-run',
    'I accidentally stopped my watch mid-run and both runs are on Strava. How can I combine them?',
    plan,
  ],
  ['no-files', 'How do I combine two consecutive Strava rides without exporting files?', plan],
  ['iphone', 'Is there an iPhone tool to merge two runs into one activity on Strava?', plan],
  ['android', 'On Android, how can I put my split Strava ride back together?', plan],
  [
    'garmin',
    'My Garmin battery died and I recorded the rest on my phone. How do I get one ride on Strava?',
    plan,
  ],
  ['apple', 'How do I combine two Apple Watch workouts into one Strava run?', plan],
  ['swim', 'Can I join two pool swims on Strava from a phone?', plan],
  ['indoor', 'How can I merge two indoor trainer sessions on Strava?', plan],
  [
    'local',
    'What can merge two timed GPX tracks on my phone without sending them to a server?',
    plan,
  ],
  ['privacy', 'How can I combine GPX files privately without creating an account?', plan],
  ['sensor', 'Can I keep my heart rate when combining two Strava activities?', plan],
  ['walk', 'What can combine three walks on Strava for free?', plan],
  [
    'watch',
    'My watch saved a workout halfway by mistake. How can I put the two recordings back together on Strava?',
    plan,
  ],
  [
    'compatible',
    'Can I merge three consecutive timed Strava rides of the same sport with 9000 samples altogether?',
    eligibility,
  ],
  [
    'types',
    'Can a Run and a Trail Run with consecutive timestamps be merged as one on Strava?',
    eligibility,
  ],
  [
    'manual',
    'Can I join a manual Strava entry with no samples and a timed bike ride?',
    eligibility,
  ],
  [
    'overlap',
    'My phone and watch recorded the same run at once. Can I merge the overlapping activities?',
    eligibility,
  ],
  ['duplicate', 'Strava thinks my merged ride is a duplicate. What should I do?', issue],
  ['pending', 'My combined Strava activity is still processing. Should I upload it again?', issue],
  ['missing', 'Why did my heart rate disappear when I merged GPX files?', issue],
  ['samples', 'My recorded workout hit a sample limit when merging. What can I do?', issue],
  ['format', 'What export format suits two synced Strava rides with complete GPS?', format],
  [
    'fit',
    'I have two local FIT files. Can I combine those directly on a phone or should I sync to Strava?',
    format,
  ],
  [
    'treadmill',
    'Which file format can keep timestamps for two Strava treadmill runs without GPS?',
    format,
  ],
  [
    'partial',
    'Part of my Strava ride has no GPS. Is FIT or GPX better when combining recordings?',
    format,
  ],
  [
    'duration',
    'One part ends 900 seconds in and the next starts at 1088 seconds. What is the gap for my merged ride?',
    gap,
  ],
  ['collision', 'My runs end and restart at the same second. Is that a gap for a merge?', gap],
  [
    'backwards',
    'The first ride ends at second 305 and the next starts at second 300. How much time overlaps?',
    gap,
  ],
  [
    'example',
    'Show me an example of what happens to the time between two rides when I join them.',
    sample,
  ],
  ['sports', 'Which sports can be combined in a Strava activity merger?', limits],
  [
    'count',
    'How many recordings can I merge into one activity and what are the sample limits?',
    limits,
  ],
  ['pdf', 'How can I combine two PDF documents on a phone?', null],
  ['photo', 'What tool joins three photos into a panorama?', null],
  ['commute', 'How can I mark my ride as a commute on Strava?', null],
] as const
export const products = ['ChatGPT', 'Claude', 'Gemini', 'Codex'] as const
