import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import sharp from 'sharp'
import type { StyleSpecification } from 'maplibre-gl'
import { stitchMark } from '../../app/brand.ts'
import { basemapPath } from '../../app/maps.ts'
import { colours, labelColours } from '../../app/actions/public/format.ts'
import { mapStyle } from '../../app/ui/public/map-style.ts'
import { generate } from './generate.ts'
import { labels, motion, palette, routes, sizes, typography, weights } from './tokens.ts'

const design = 'mobile/ios/Stitch/Design'
const res = 'mobile/android/app/src/main/res'

test('the native themes, assets and licences match their web sources', async () => {
  await generate(true)
})

test('mobile browsers keep the same text scale across orientation changes', () => {
  const css = readFileSync('public/styles.css', 'utf8')
  const root = css.match(/:root\s*\{([^}]+)\}/)?.[1] ?? ''
  assert.match(root, /^\s*-webkit-text-size-adjust:\s*100%;/m)
  assert.match(root, /^\s*text-size-adjust:\s*100%;/m)
  assert.doesNotMatch(root, /font-size:\s*[\d.]+px/)
})

test('the default phone tokens match the computed web layout at 390 CSS pixels', () => {
  assert.equal(sizes.gutter, 18)
  assert.equal(sizes.headerHeight, 80)
  assert.equal(sizes.mapHeight, 300)
  assert.equal(sizes.reviewMapHeight, 310)
  assert.equal(sizes.rowPadding, 18)
  assert.equal(typography.heroSize, 30)
  assert.equal(typography.introSize, 14)
  assert.equal(typography.stepFontSize, 13)
  assert.equal(typography.buttonSize, 14)
  assert.equal(typography.statisticSize, 24)
  assert.equal(typography.reviewStatisticSize, 24)
  assert.equal(typography.reviewSize, 30)
  assert.equal(typography.brandSize, 27)
  assert.equal(typography.rowTitleSize, 15)
  assert.equal(palette.intro, '#6b7562')
  assert.equal(palette.accent, '#6e8166')
  assert.equal(palette.selected, '#f6f8f2')
  assert.equal(palette.selectedBorder, '#dfe6d5')
  assert.equal(palette.toast, '#fcfdf8')
  assert.equal(motion.toastIn.duration, 380)
  assert.equal(motion.toastOut.duration, 220)
  assert.ok(weights.includes(650))
  assert.deepEqual(routes, colours)
  assert.deepEqual(labels, labelColours)
})

test('native maps retain the web layers, the first-party archive and bundled labels', () => {
  const origin = 'https://stravastitch.com'
  const source = readFileSync(design + '/basemap.json', 'utf8')
  assert.equal(source, readFileSync(res + '/raw/basemap.json', 'utf8'))
  const style = JSON.parse(source) as StyleSpecification
  assert.deepEqual(style.sources, {
    basemap: { type: 'vector', url: 'pmtiles://' + origin + basemapPath },
  })
  assert.equal(style.glyphs, undefined)
  assert.equal(style.sprite, undefined)
  assert.deepEqual(style['font-faces'], { 'DM Sans': 'asset://DMSans.ttf' })
  const web = mapStyle(origin)
  assert.deepEqual(
    style.layers.map((layer) => layer.id),
    web.layers.map((layer) => layer.id),
  )
  const labels = style.layers.filter((layer) => layer.type === 'symbol')
  assert.ok(labels.length > 0)
  for (const layer of labels) assert.deepEqual(layer.layout?.['text-font'], ['DM Sans'])
})

test('the two routes share one open seam on light and dark backgrounds', async () => {
  const header = res + '/drawable-xxxhdpi/stitch_mark.png'
  const icon = design + '/Assets.xcassets/AppIcon.appiconset/Stitch.png'
  for (const [file, variant] of [
    [header, 'fill'],
    [icon, 'onGreen'],
  ] as const) {
    const { data, info } = await sharp(file)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true })
    function pixel(x: number, y: number) {
      const col = Math.floor(info.width * x)
      const row = Math.floor(info.height * y)
      const i = (row * info.width + col) * info.channels
      return '#' + Buffer.from(data.subarray(i, i + 4)).toString('hex')
    }
    const background = file === icon ? palette.green + 'ff' : '#00000000'
    assert.equal(pixel(0.5, 0.5), background)
    // Sample the solid sections either side of the centre stitch.
    assert.equal(pixel(0.425, 0.5), stitchMark[0][variant] + 'ff')
    assert.equal(pixel(0.575, 0.5), stitchMark[1][variant] + 'ff')
  }
})

test('app icon is opaque and the Connect with Strava artwork retains its original proportions', async () => {
  const appIcon = await sharp(design + '/Assets.xcassets/AppIcon.appiconset/Stitch.png').metadata()
  assert.equal(appIcon.width, 1024)
  assert.equal(appIcon.height, 1024)
  assert.equal(appIcon.hasAlpha, false)
  const connect = await sharp(res + '/drawable-xxxhdpi/strava_connect.png').metadata()
  assert.equal(connect.width, 237 * 4)
  assert.equal(connect.height, 48 * 4)
})
