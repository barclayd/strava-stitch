import { resolve } from 'node:path'
import type { Plugin } from 'esbuild'

import { build } from 'esbuild'
import { zipSync } from 'fflate'
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { buildImages } from './build-images.ts'
// Client components read only the active page's interactive messages.
const localeSource: Plugin = {
  name: 'browser-language',
  setup(build) {
    build.onResolve({ filter: /^\.\/source\.ts$/ }, (args) =>
      args.importer === resolve('app/i18n/translate.ts')
        ? { path: resolve('app/i18n/browser.ts') }
        : undefined,
    )
  },
}

rmSync('dist/assets', { recursive: true, force: true })
mkdirSync('dist/assets', { recursive: true })
cpSync('public', 'dist/assets', { recursive: true })
await buildImages('dist/assets')
// Only these reviewed text files belong in the portable plugin.
const plugin = ['plugin.json', 'mcp.json', 'skills/merge-activities/SKILL.md']
writeFileSync(
  'dist/assets/stitch-plugin.zip',
  zipSync(Object.fromEntries(plugin.map((name) => [name, readFileSync('agents/stitch/' + name)])), {
    mtime: new Date(2026, 11, 14),
  }),
)
mkdirSync('dist/assets/maps', { recursive: true })
cpSync('node_modules/maplibre-gl/dist/maplibre-gl.css', 'dist/assets/maps/maplibre.css')
await build({
  entryPoints: {
    entry: 'app/actions/public/entry.ts',
    'sample-ride': 'app/actions/agents/public/sample-ride.tsx',
    'gpx-files': 'app/actions/agents/public/gpx-files.tsx',
    'guide-reader': 'app/actions/public/guide-reader.ts',
    language: 'app/actions/public/language.ts',
    analytics: 'app/actions/public/analytics.ts',
    'recent-stitch': 'app/ui/public/recent-stitch.tsx',
    workspace: 'app/actions/public/workspace.tsx',
    'example-flow': 'app/actions/public/example-flow.tsx',
    'inline-video': 'app/actions/public/inline-video.tsx',
    'route-map': 'app/ui/public/route-map.tsx',
    'maplibre-worker': 'node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs',
    'upload-form': 'app/actions/stitches/public/upload-form.tsx',
    'photo-backup': 'app/actions/stitches/public/photo-backup.tsx',
  },
  outdir: 'dist/assets/client',
  plugins: [localeSource],
  bundle: true,
  splitting: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  minify: true,
  sourcemap: false,
  define: { 'process.env.NODE_ENV': '"production"', 'import.meta.hot': 'undefined' },
  jsx: 'automatic',
  jsxImportSource: 'remix/component',
})
// The MCP host loads one self-contained sandbox document, with no network dependencies.
const cardStyles = readFileSync('app/actions/agents/public/ride.css', 'utf8')
writeFileSync(
  'dist/assets/styles.css',
  readFileSync('public/styles.css', 'utf8') + '\n' + cardStyles,
)
await build({
  entryPoints: ['app/actions/agents/public/ride-card.tsx'],
  outfile: 'dist/assets/client/ride-card.js',
  plugins: [localeSource],
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2022',
  minify: true,
  jsx: 'automatic',
  jsxImportSource: 'remix/component',
  define: {
    'process.env.NODE_ENV': '"production"',
    'import.meta.hot': 'undefined',
    STITCH_CARD_CSS: JSON.stringify(cardStyles),
  },
})
writeFileSync(
  'dist/assets/_headers',
  '/client/*\n  Content-Type: application/javascript; charset=utf-8\n  Cache-Control: public, max-age=0, must-revalidate\n',
)
console.log('Browser assets prepared for Cloudflare.')
