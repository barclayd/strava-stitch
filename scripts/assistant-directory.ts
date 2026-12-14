import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { zipSync, unzipSync, strToU8, strFromU8 } from 'fflate'
import { parseArgs } from 'node:util'
import assert from 'node:assert/strict'
import { publicToolNames } from '../app/actions/agents/checks.ts'
import { endpoint, version, docs, prompts } from '../app/actions/agents/guide.ts'
import { publicOrigin, publicPages } from '../app/seo.ts'

const { values } = parseArgs({ options: { terms: { type: 'string' }, video: { type: 'string' } } })
function publicUrl(input: string) {
  const url = new URL(input)
  assert(url.protocol === 'https:' && !url.username && !url.password && !url.search)
  return url.href
}
const portable = readFileSync('dist/assets/stitch-plugin.zip')
const files = unzipSync(portable)
const data = JSON.parse(strFromU8(files['plugin.json']))
const config = JSON.parse(strFromU8(files['mcp.json']))
assert.equal(data.version, version)
assert.deepEqual(Object.keys(config.mcpServers), ['stitch'])
assert.equal(config.mcpServers.stitch.url, endpoint)
const listing = {
  displayName: 'Stitch',
  shortDescription: 'Plan a split activity merge',
  longDescription:
    'Stopped your watch by mistake? Check whether two or more recordings can be combined, calculate the pause between them, and see which export fits your GPS coverage. Try a sample ride and see what an overlap looks like. For your own activities, select the recordings and confirm any upload on the Stitch website. This independent guide cannot access accounts, retrieve files or change activities.',
  developerName: data.author.name,
  category: 'Productivity',
  capabilities: [
    'Check merge compatibility',
    'Calculate gaps',
    'Explain GPX and FIT',
    'Preview a sample ride',
  ],
  websiteURL: docs,
  supportURL: publicOrigin + '/privacy#support',
  privacyPolicyURL: publicOrigin + '/privacy',
  termsOfServiceURL: values.terms ? publicUrl(values.terms) : publicOrigin + publicPages.terms.path,
  defaultPrompt: [prompts[0], prompts[1], prompts[3]],
  brandColor: '#345E51',
  composerIcon: './assets/icon.png',
  logo: './assets/icon.png',
}
const positive = [
  [
    'Recover two consecutive runs',
    prompts[0],
    'plan_activity_merge',
    'Give the phone steps including preview and backups. Leave changes to the athlete.',
  ],
  [
    'Reject simultaneous recordings',
    'Check if two timed runs of the same sport that overlap can be merged.',
    'check_merge_compatibility',
    'Block the merge and keep both originals.',
  ],
  [
    'Measure a pause',
    'My first segment ends at 900 seconds and the next starts at 1088. Calculate the gap.',
    'calculate_merge_gap',
    'Report a 188-second pause without adding any distance.',
  ],
  [
    'Choose a file format',
    'Which export works for two timed Strava treadmill runs without GPS?',
    'recommend_export_format',
    'Recommend FIT and explain that it cannot restore missing positions.',
  ],
  [
    'Compare two sample legs',
    'Show a sample ride split in two with a gap.',
    'preview_sample_merge',
    'Label the sample as synthetic and show a 188-second break. The interactive view can compare a longer pause and an overlap.',
  ],
].map(([description, prompt, tools_triggered, expected_behavior]) => ({
  description,
  prompt,
  tools_triggered,
  expected_behavior,
}))
const negative = [
  ['Unrelated photo editing', 'Join these photos into a panorama.'],
  ['Unrelated file type', 'How do I merge two PDFs?'],
  ['Unsupported account change', 'Change the title of my last ride on Strava.'],
].map(([description, prompt]) => ({ description, prompt }))
assert.equal(positive.length, 5)
assert.equal(negative.length, 3)
for (const entry of positive) assert(publicToolNames.includes(entry.tools_triggered))
const review = {
  test_cases: { positive, negative },
  ...(values.video ? { demo_recording_url: publicUrl(values.video) } : {}),
}
// Keep platform-specific extension fields out of the strict portable transport schema.
const manifest = {
  name: data.name,
  version,
  description: data.description,
  author: data.author,
  homepage: docs,
  repository: data.repository,
  keywords: data.keywords,
  skills: './skills/',
  mcpServers: './.mcp.json',
  interface: listing,
  extensions: { 'com.openai': { review } },
}
const connection = {
  mcpServers: {
    stitch: { url: endpoint, extensions: { 'com.openai': { auth: { type: 'none' } } } },
  },
}
const json = (value: unknown) => strToU8(JSON.stringify(value, null, 2) + '\n')
const icon = readFileSync('dist/assets/favicon-96.png')
const skill = 'skills/merge-activities/SKILL.md'
const compress = (files: Record<string, Uint8Array>) =>
  zipSync(files, { mtime: new Date(2026, 11, 14) })
const openai = compress({
  '.codex-plugin/plugin.json': json(manifest),
  '.mcp.json': json(connection),
  'assets/icon.png': icon,
  [skill]: files[skill],
})
const kit = compress({
  'README.md': readFileSync('docs/assistant-directories.md'),
  'stitch-plugin.zip': portable,
  [values.video ? 'openai-stitch.zip' : 'openai-draft.zip']: openai,
  'listing.json': json(listing),
  'review.json': json(review),
  'icon.png': icon,
  'claude.json': json({ mcpServers: { stitch: { type: 'http', url: endpoint } } }),
  'gemini.json': json({ mcpServers: { stitch: { httpUrl: endpoint } } }),
})
mkdirSync('tmp', { recursive: true })
const out = 'tmp/stitch-directory-kit-' + version + '.zip'
writeFileSync(out, kit)
console.log(out)
if (!values.video)
  console.log('Draft only. Supply a public review video URL before submitting to OpenAI.')
