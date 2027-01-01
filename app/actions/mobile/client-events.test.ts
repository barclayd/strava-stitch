import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { clientEvents, type ClientEvent } from '../../analytics.ts'

// Browser-only navigation, homepage playback, legacy upload clicks and local ZIP handoff.
const webOnly = new Set<ClientEvent>([
  'language_shown',
  'vital_lcp_good',
  'vital_lcp_needs_improvement',
  'vital_lcp_poor',
  'vital_cls_good',
  'vital_cls_needs_improvement',
  'vital_cls_poor',
  'vital_inp_good',
  'vital_inp_needs_improvement',
  'vital_inp_poor',
  'language_changed',
  'language_accepted',
  'language_dismissed',
  'stitch_click',
  'video_play',
  'video_complete',
  'upload_click',
  'photo_zip_prepared',
])

// A source check catches new or renamed funnel events on hosts without either
// SDK. Look for Swift member accesses and Kotlin
// string values in application sources, excluding test code, comments and docs.
// Real delivery and per-screen counts still need device checks.
for (const [client, root, suffix, reference] of [
  ['SwiftUI', 'mobile/ios/Stitch', '.swift', /\.\s*(\w+)\b/g],
  ['Compose', 'mobile/android/app/src/main/java', '.kt', /"(\w+)"/g],
] as const) {
  test(`${client} references the web client events for all shared features`, () => {
    const references = new Set<string>()
    for (const path of readdirSync(root, { recursive: true, encoding: 'utf8' })) {
      if (!path.endsWith(suffix)) continue
      const source = readFileSync(join(root, path), 'utf8').replace(
        /"(?:\\.|[^"\\])*"|\/\/[^\n]*|\/\*[\s\S]*?\*\//g,
        (token) => (token.startsWith('/') || suffix === '.swift' ? '' : token),
      )
      for (const match of source.matchAll(reference)) references.add(match[1])
    }
    const missing = clientEvents.filter((name) => !webOnly.has(name) && !references.has(name))
    assert.deepEqual(missing, [], 'Review missing ' + client + ' events: ' + missing.join(', '))
  })
}
