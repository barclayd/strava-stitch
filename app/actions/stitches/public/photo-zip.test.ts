import { test } from 'node:test'
import assert from 'node:assert/strict'
import { strFromU8, unzipSync } from 'fflate'
import { photoBlob, type LocalBackup } from './backup-storage.ts'
import { photoZip } from './photo-zip.ts'

function album(): LocalBackup {
  const items = [
    { key: 'a', source: 1 },
    { key: 'b', source: 2 },
    { key: 'c', source: 2 },
  ]
  return {
    id: 'local',
    expires: Date.now() + 60000,
    manifest: { expected: 3, complete: true, items },
    photos: [
      { ...items[0], blob: new Blob(['one'], { type: 'image/jpeg' }) },
      {
        ...items[1],
        blob: { bytes: new Uint8Array([2, 3, 4]).buffer, size: 3, type: 'image/png' },
      },
      { ...items[2], blob: new Blob(['three'], { type: 'image/webp' }) },
    ],
  }
}

test('photo ZIPs preserve stored photos and byte fallbacks without whole-file reads', async () => {
  const value = album()
  const bytes = Uint8Array.from({ length: 1024 * 1024 + 17 }, (_, i) => i % 251)
  let slices = 0
  class Chunked extends Blob {
    override arrayBuffer(): Promise<ArrayBuffer> {
      throw new Error('Whole photo read')
    }
    override slice(start = 0, end = this.size) {
      assert.ok(end - start <= 256 * 1024)
      slices++
      return super.slice(start, end)
    }
  }
  value.photos[0].blob = new Chunked([bytes], { type: 'image/jpeg' })
  const result = await photoZip(value, () => {})
  assert.equal(slices, 5)
  assert.equal(result.filename, 'stitch-photos.zip')
  assert.equal(result.blob.type, 'application/zip')
  const files = unzipSync(new Uint8Array(await result.blob.arrayBuffer()))
  assert.match(strFromU8(files['README.txt']), /Open and check every photo/)
  assert.deepEqual(JSON.parse(strFromU8(files['manifest.json'])), {
    expected: 3,
    saved: 3,
    complete: true,
  })
  assert.deepEqual(files['part-1/photo-1.jpg'], bytes)
  assert.deepEqual(files['part-2/photo-2.png'], new Uint8Array([2, 3, 4]))
  assert.equal(strFromU8(files['part-2/photo-3.webp']), 'three')
  const png = photoBlob(value.photos[1])
  assert.equal(png.type, 'image/png')
  assert.deepEqual(new Uint8Array(await png.arrayBuffer()), files['part-2/photo-2.png'])
  assert.equal(photoBlob(value.photos[0]), value.photos[0].blob)
})

test('partial albums stay labelled and unavailable files never produce a successful ZIP', async () => {
  const value = album()
  value.photos.pop()
  const result = await photoZip(value, () => {})
  assert.equal(result.filename, 'stitch-photos-incomplete.zip')
  assert.equal(result.complete, false)
  const files = unzipSync(new Uint8Array(await result.blob.arrayBuffer()))
  assert.deepEqual(JSON.parse(strFromU8(files['manifest.json'])), {
    expected: 3,
    saved: 2,
    complete: false,
  })
  value.photos[0].blob = new Blob()
  await assert.rejects(
    photoZip(value, () => {}),
    /empty/,
  )
  value.photos = []
  await assert.rejects(
    photoZip(value, () => {}),
    /gallery/,
  )
})

test('a failed read or clearing the preview during a read stops assembly', async () => {
  const value = album()
  class Broken extends Blob {
    override slice() {
      return new Blob()
    }
  }
  value.photos[0].blob = new Broken(['missing'])
  await assert.rejects(
    photoZip(value, () => {}),
    /could not be read/,
  )
  let checks = 0
  await assert.rejects(
    photoZip(album(), () => {
      if (++checks === 2) throw new Error('cleared')
    }),
    /cleared/,
  )
})
