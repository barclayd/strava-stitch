import { Zip, ZipPassThrough, strToU8 } from 'fflate'
import { allPhotosSaved, type LocalBackup, type SavedPhoto } from './backup-storage.ts'

export function photoName(photo: SavedPhoto, index: number) {
  const ext =
    photo.blob.type === 'image/png' ? 'png' : photo.blob.type === 'image/webp' ? 'webp' : 'jpg'
  return `photo-${index + 1}.${ext}`
}

// Photos are already compressed. Pass bounded chunks through the ZIP writer for
// checksums and let the browser assemble Blob parts without a second album-sized array.
export async function photoZip(snapshot: LocalBackup, check: () => void) {
  check()
  if (!snapshot.photos.length) throw new Error('Save your photos in the gallery first.')
  const parts: Blob[] = []
  let finished = false
  const zip = new Zip((error, chunk, final) => {
    if (error) throw error
    if (chunk.length) parts.push(new Blob([chunk]))
    finished = final
  })
  function text(name: string, value: string) {
    const file = new ZipPassThrough(name)
    zip.add(file)
    file.push(strToU8(value), true)
  }
  text(
    'README.txt',
    'Stitch photo backup\n\nThese are the image files retrieved from Strava, not necessarily the original camera resolution. Open and check every photo before deleting an activity. Videos, comments and kudos are not backed up. Add photos manually to your stitched activity in Strava after upload.\n',
  )
  const chunkSize = 256 * 1024
  for (const [index, photo] of snapshot.photos.entries()) {
    const file = new ZipPassThrough(`part-${photo.source}/${photoName(photo, index)}`)
    zip.add(file)
    const { blob } = photo
    if (!blob.size) throw new Error('An image is empty.')
    for (let start = 0; start < blob.size; start += chunkSize) {
      const end = Math.min(start + chunkSize, blob.size)
      const data =
        blob instanceof Blob
          ? new Uint8Array(await blob.slice(start, end).arrayBuffer())
          : new Uint8Array(blob.bytes, start, end - start)
      check()
      if (data.length !== end - start) throw new Error('An image could not be read.')
      file.push(data, end === blob.size)
    }
  }
  const complete = allPhotosSaved(snapshot)
  text(
    'manifest.json',
    JSON.stringify(
      { expected: snapshot.manifest?.expected, saved: snapshot.photos.length, complete },
      null,
      2,
    ),
  )
  zip.end()
  if (!finished) throw new Error('The photo ZIP could not be completed.')
  return {
    blob: new Blob(parts, { type: 'application/zip' }),
    complete,
    filename: complete ? 'stitch-photos.zip' : 'stitch-photos-incomplete.zip',
  }
}
