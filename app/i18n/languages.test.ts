import { test } from 'node:test'
import assert from 'node:assert/strict'
import { english } from './en.ts'
import { messages } from './messages.ts'
import { languages, preferredLanguage } from './languages.ts'
import { resolvePage, pageLink } from './routes.ts'
import { webLanguage } from './request.ts'
import { publicPages } from '../seo.ts'
import { guideTopics } from '../guide-topics.ts'
import { mergeVideo } from '../merge-video.ts'
import { readFileSync, readdirSync } from 'node:fs'

test('browser hints respect language order, region, explicit exclusions and quality', () => {
  assert.equal(preferredLanguage('en-GB,fr;q=0.7'), 'en')
  assert.equal(preferredLanguage('ja, it;q=0.4, fr-CA;q=0.9, es;q=0.8'), 'fr')
  assert.equal(preferredLanguage('DE-at, en-US'), 'de')
  assert.equal(preferredLanguage('*, es;q=0,nl;q=nonsense'), undefined)
  assert.equal(preferredLanguage(null), undefined)
})

test('translated paths round trip without changing private endpoints or anchors', () => {
  for (const lang of languages) {
    for (const { path } of [...Object.values(publicPages), { path: '/example' }]) {
      const local = pageLink(path, lang)
      assert.deepEqual(resolvePage(local), { language: lang, path })
      assert.equal(pageLink(path + '?sport=run#choice', lang), local + '?sport=run#choice')
    }
    for (const path of [
      '/auth/connect',
      '/stitches',
      '/example/download',
      '/api/mcp',
      '/unknown',
      'https://www.strava.com',
    ])
      assert.equal(pageLink(path, lang), path)
  }
})
test('explicit page language wins, private requests use the session language, and only the homepage suggests', () => {
  const req = (path: string, cookie = '') =>
    webLanguage(
      new Request('https://stravastitch.com' + path, {
        headers: { cookie, 'accept-language': 'de-DE' },
      }),
    )
  const page = (path: string, cookie?: string) => {
    const result = req(path, cookie)
    assert.ok(!(result instanceof Response))
    return result
  }
  assert.equal(page('/').context.suggestion, 'de')
  assert.equal(page('/', 'stitch_preference=en').context.suggestion, undefined)
  assert.equal(page('/fr/', 'stitch_preference=de').context.language, 'fr')
  assert.equal(page('/support', 'stitch_preference=de').context.language, 'en')
  assert.equal(page('/stitches/private', 'stitch_language=nl').context.language, 'nl')
  assert.equal(page('/it/esempio?sport=swim&token=private').context.query, '?sport=swim')
  const redirect = req('/', 'stitch_preference=it')
  assert.ok(redirect instanceof Response)
  assert.equal(redirect.headers.get('Location'), '/it/')
  const response = new Response(null, { status: 303, headers: { Location: '/#connect' } })
  page('/auth/callback', 'stitch_language=es').finish(response)
  assert.equal(response.headers.get('Location'), '/es/#connect')
})
test('every language covers the same messages, numbers and format slots', () => {
  const slots = (s: string) => (s.match(/\{\d+\}/g) ?? []).sort()
  const numbers = (s: string) => (s.match(/\d+/g) ?? []).map(Number).sort()
  for (const language of languages) {
    const locale = messages[language]
    if (!locale) continue
    for (const group of ['ui', 'pages'] as const) {
      const labels: Record<string, string> = locale[group]
      assert.deepEqual(Object.keys(labels).sort(), [...english[group]].sort())
      for (const key of english[group]) {
        const value = labels[key]
        assert.ok(value.trim() && !/[⁇�]/u.test(value), language + ' ' + key)
        assert.deepEqual(slots(value), slots(key), language + ' ' + key)
        assert.deepEqual(numbers(value), numbers(key), language + ' ' + key)
        if (key.length > 32) assert.notEqual(value, key)
      }
    }
  }
})
test('UI literals, SEO, chapters and guide introductions are present in the catalogue', () => {
  const ui = new Set<string>(english.ui),
    all = new Set<string>([...english.ui, ...english.pages])
  for (const { title, description, imageAlt } of Object.values(publicPages))
    for (const k of [title, description, imageAlt]) assert.ok(all.has(k), k)
  for (const { heading, intro, label } of Object.values(guideTopics))
    for (const k of [heading, intro, label]) assert.ok(all.has(k), k)
  for (const { heading, text } of mergeVideo.chapters)
    for (const k of [heading, text]) assert.ok(all.has(k), k)
  for (const file of readdirSync('app', { recursive: true, encoding: 'utf8' })) {
    if (!file.endsWith('.tsx') || file.includes('.test.')) continue
    const source = readFileSync('app/' + file, 'utf8')
    const catalogue = file.includes('/public/') ? ui : all
    for (const match of source.matchAll(/\bt\(\s*(['"])((?:\\.|(?!\1)[^\\])*)\1/g)) {
      const key = match[2].replace(/\\(['"\\])/g, '$1')
      assert.ok(catalogue.has(key), file + ' ' + key)
    }
  }
})
