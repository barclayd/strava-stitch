import { readFileSync, mkdirSync, writeFileSync, existsSync } from 'node:fs'
import { dirname } from 'node:path'
import { createHash } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import sharp from 'sharp'
import { publicOrigin } from '../../app/seo.ts'
import { mapStyle } from '../../app/ui/public/map-style.ts'
import { palette, sizes } from './tokens.ts'
import { kotlin, swift } from './themes.ts'

const ios = 'mobile/ios/Stitch/Design'
const android = 'mobile/android/app/src/main'
const resources = android + '/res'
const assets = ios + '/Assets.xcassets'
const read = (path: string) => readFileSync(path, 'utf8')
const json = (value: unknown) => JSON.stringify(value, null, 2) + '\n'
const digest = (b: Buffer) => createHash('sha256').update(b).digest('hex')

function fontBytes() {
  const compressed = readFileSync('public/fonts/dm-sans.woff2')
  const ttf = ios + '/DMSans.ttf'
  // Avoid requiring a font toolchain in CI. The manifest pins both encodings.
  const stamp = JSON.parse(read('mobile/design/font.json')) as { woff2: string; ttf: string }
  if (digest(compressed) !== stamp.woff2)
    throw Error('Rebuild DM Sans and refresh mobile/design/font.json after a web font change.')
  if (existsSync(ttf)) {
    const bytes = readFileSync(ttf)
    if (digest(bytes) === stamp.ttf) return bytes
  }
  throw Error(
    'Restore DMSans.ttf from the website with the fonttools command in mobile/design/README.md.',
  )
}

export async function generate(check: boolean) {
  const mismatches: string[] = []
  function emit(file: string, contents: string | Buffer) {
    const data = Buffer.isBuffer(contents) ? contents : Buffer.from(contents)
    if (existsSync(file) && digest(readFileSync(file)) === digest(data)) return
    if (check) {
      mismatches.push(file)
      return
    }
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, data)
  }
  emit(ios + '/StitchDesign.swift', swift)
  emit(android + '/java/com/barksoft/stitch/Design.kt', kotlin)
  const font = fontBytes()
  const licence = read('public/fonts/LICENSE-dm-sans.txt')
  emit(ios + '/DMSans.ttf', font)
  emit(ios + '/LICENSE-dm-sans.txt', licence)
  emit(resources + '/font/dm_sans.ttf', font)
  emit(android + '/assets/DMSans.ttf', font)
  emit(resources + '/raw/license_dm_sans.txt', licence)

  // Both clients draw the selected activities above this identical base.
  // Native MapLibre resolves its font against the app bundle, which keeps
  // location-dependent glyph requests off the network.
  const style = mapStyle(publicOrigin)
  for (const layer of style.layers) {
    if (layer.type === 'symbol' && layer.layout) layer.layout['text-font'] = ['DM Sans']
  }
  const basemap =
    JSON.stringify({ ...style, 'font-faces': { 'DM Sans': 'asset://DMSans.ttf' } }) + '\n'
  emit(ios + '/basemap.json', basemap)
  emit(resources + '/raw/basemap.json', basemap)

  const info = { author: 'xcode', version: 1 }
  emit(assets + '/Contents.json', json({ info }))
  const brand = read('app/ui/shell.tsx').match(/<a class="brand"[^]*?(<svg [^]*?<\/svg>)/)?.[1]
  if (!brand) throw Error('No Stitch wordmark found')
  const svg = brand
    .replace('aria-hidden="true"', 'xmlns="http://www.w3.org/2000/svg"')
    .replace('currentColor', palette.brand)
    .replace(/\s+/g, ' ')
  const route = read('app/ui/public/recent-stitch.tsx').match(
    /class="toast-patch"[^]*?<svg [^>]+>([^]*?)<\/svg>/,
  )?.[1]
  if (!route) throw Error('No stitched route found')
  const patch = `<svg xmlns="http://www.w3.org/2000/svg" width="43" height="43" viewBox="0 0 43 43">
    <rect width="43" height="43" rx="${sizes.patchRadius}" fill="${palette.green}"/>
    <rect x="4.5" y="4.5" width="34" height="34" rx="8.5" fill="none" stroke="${palette.stitching}" stroke-dasharray="3 3"/>
    <g transform="translate(6.5 6.5) scale(0.833333)" fill="none">${route}</g>
  </svg>`.replace(/\s+/g, ' ')
  const images = [
    ['StitchMark', 'stitch_mark', svg],
    ['ToastPatch', 'toast_patch', patch],
    ['StravaConnect', 'strava_connect', read('public/strava-connect.svg')],
    ['StravaPoweredBy', 'strava_powered_by', read('public/strava-powered-by.svg')],
  ] as const
  for (const [name, id, src] of images) {
    const folder = assets + '/' + name + '.imageset/'
    emit(folder + name + '.svg', src)
    emit(
      folder + 'Contents.json',
      json({
        images: [{ filename: name + '.svg', idiom: 'universal' }],
        info,
        properties: {
          'preserves-vector-representation': true,
          'template-rendering-intent': 'original',
        },
      }),
    )
    const png = await sharp(Buffer.from(src), { density: 288 }).png().toBuffer()
    emit(resources + '/drawable-xxxhdpi/' + id + '.png', png)
  }

  // Leave the mask to the operating system. Preserve the favicon's original path.
  const favicon = read('public/favicon.svg')
  const mark = favicon.match(/<path d="([^"]+)"/)?.[1]
  const weight = favicon.match(/stroke-width="([\d.]+)"/)?.[1]
  if (!mark || !weight) throw Error('No favicon path found')
  const icon = favicon
    .replace('rx="10" ', '')
    .replace('width="40" height="40" viewBox=', 'width="1024" height="1024" viewBox=')
  const png = await sharp(Buffer.from(icon)).removeAlpha().png().toBuffer()
  emit(assets + '/AppIcon.appiconset/Stitch.png', png)
  emit(
    assets + '/AppIcon.appiconset/Contents.json',
    json({
      images: [{ filename: 'Stitch.png', idiom: 'universal', platform: 'ios', size: '1024x1024' }],
      info,
    }),
  )
  emit(
    resources + '/drawable/stitch_launcher.xml',
    `<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp" android:height="108dp"
    android:viewportWidth="40" android:viewportHeight="40">
    <path android:pathData="${mark}" android:strokeColor="#FFFFFF"
        android:strokeWidth="${weight}" android:strokeLineCap="round" />
</vector>
`,
  )
  emit(
    resources + '/values/stitch_colors.xml',
    `<resources>
    <color name="stitch_green">${palette.green}</color>
</resources>
`,
  )
  emit(
    resources + '/mipmap-anydpi/ic_launcher.xml',
    `<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/stitch_green" />
    <foreground android:drawable="@drawable/stitch_launcher" />
    <monochrome android:drawable="@drawable/stitch_launcher" />
</adaptive-icon>
`,
  )
  if (mismatches.length)
    throw Error(
      'Native design files out of date. Run node mobile/design/generate.ts.\n' +
        mismatches.join('\n'),
    )
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await generate(process.argv.includes('--check'))
}
