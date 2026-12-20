import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import { build } from 'esbuild'
import { unstable_readConfig } from 'wrangler'
import { toFit } from '../actions/stitches/export.ts'
import { recording } from '../actions/stitches/merge.ts'

test('Worker FIT files match Garmin byte for byte under the hosted buffer limit', async () => {
  // Local workerd accepts the SDK’s 500 MiB maximum. Reproduce the hosted
  // limit in an isolated bundle with the same aliases as production.
  const { alias } = unstable_readConfig({ config: 'wrangler.jsonc', env: 'production' })
  const bundle = await build({
    entryPoints: ['app/actions/stitches/export.ts'],
    bundle: true,
    write: false,
    format: 'iife',
    globalName: 'exports',
    plugins: [
      {
        name: 'worker-aliases',
        setup(builder) {
          builder.onResolve({ filter: /.*/ }, ({ path }) => {
            const target = alias?.[path]
            if (target) return { path: resolve(target) }
          })
        },
      },
    ],
  })
  const worker = runInNewContext(bundle.outputFiles[0].text + '\nexports', {
    TextEncoder,
    ArrayBuffer: class extends ArrayBuffer {
      constructor(size: number, options?: { maxByteLength?: number }) {
        if ((options?.maxByteLength ?? size) > 128 * 1024 * 1024)
          throw new RangeError('Invalid array buffer max length')
        super(size, options)
      }
    },
  }) as typeof import('../actions/stitches/export.ts')

  // Alternate more field combinations than FIT has local message numbers.
  const data = Array.from({ length: 128 }, (_, i) => i)
  const records = [1, 2].map((id) =>
    recording(
      {
        id,
        sport_type: 'Ride',
        name: 'Synthetic',
        start_date: '2026-09-0' + id + 'T00:00:00Z',
        distance: 127,
        elapsed_time: 127,
        moving_time: 127,
        total_elevation_gain: 12,
      },
      {
        time: { data },
        distance: { data },
        ...(id === 1 ? { latlng: { data: data.map((i) => [i / 1000, i / 100]) } } : {}),
        cadence: { data: data.map((i) => (i & 2 ? 85.5 : i & 1 ? 85 : null)) },
        temp: { data: data.map((i) => (i & 4 ? 20 : null)) },
        altitude: { data: data.map((i) => (i & 8 ? 20 + i : null)) },
        heartrate: { data: data.map((i) => (i & 16 ? 100 + i : null)) },
      },
    ),
  )
  for (const source of [records, [records[1]]]) {
    assert.deepEqual(new Uint8Array(worker.toFit(source)), toFit(source))
  }
})
