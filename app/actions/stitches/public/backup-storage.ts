// Stitch creates single-volume ZIP files without comments. Check both ends
// and the central directory before handing a possibly truncated file to the browser.
export async function hasBackupDirectory(blob: Blob) {
  if (blob.size < 22) return false
  const start = new DataView(await blob.slice(0, 4).arrayBuffer())
  const end = new DataView(await blob.slice(-22).arrayBuffer())
  return (
    start.getUint32(0, true) === 0x04034b50 &&
    end.getUint32(0, true) === 0x06054b50 &&
    end.getUint16(10, true) >= 5 &&
    end.getUint32(12, true) + end.getUint32(16, true) === blob.size - 22
  )
}

export type PhotoList = {
  expected: number | null
  complete: boolean
  items: { key: string; source: number }[]
}
// Private WebKit sessions can store bytes in IndexedDB but reject Blob writes.
// Keep existing Blob records readable and use bytes only when needed.
type StoredBytes = { type: string; size: number; bytes: ArrayBuffer }
export type SavedPhoto = { key: string; source: number; blob: Blob | StoredBytes }
export function photoBlob({ blob }: SavedPhoto) {
  return blob instanceof Blob ? blob : new Blob([blob.bytes], { type: blob.type })
}
export class BlobStorageError extends Error {}
export type LocalBackup = {
  id: string
  expires: number
  manifest?: PhotoList
  photos: SavedPhoto[]
  activitiesDownloaded?: boolean
  photosDownloaded?: boolean
}
const database = 'stitch-photo-backups'
export const backupChanged = 'stitch:backup-changed'
export const backupClearing = 'stitch:backup-clearing'
export const maxLocalBytes = 64 * 1024 * 1024

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(database, 1)
    request.onupgradeneeded = () => request.result.createObjectStore('backups', { keyPath: 'id' })
    request.onerror = () =>
      reject(new Error('Browser storage is unavailable. Keep your originals.'))
    request.onblocked = () => reject(new Error('Close other Stitch tabs and try again.'))
    request.onsuccess = () => resolve(request.result)
  })
}

// Read-modify-write in one transaction so the gallery and modal never overwrite
// one another's download state. No API URLs or credentials are stored here.
export async function localBackup(
  id: string,
  expires: number,
  change?: (value: LocalBackup) => void,
): Promise<LocalBackup> {
  const db = await open()
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('backups', 'readwrite'),
        store = tx.objectStore('backups')
      let value: LocalBackup = { id, expires, photos: [] }
      let failure: unknown
      const cursor = store.openCursor()
      cursor.onsuccess = () => {
        const row = cursor.result
        if (row) {
          if (row.value.expires <= Date.now()) row.delete()
          row.continue()
        }
      }
      const request = store.get(id)
      request.onsuccess = () => {
        if (request.result?.expires > Date.now()) value = request.result
        try {
          if (change && expires > Date.now()) {
            change(value)
            store.put(value)
          }
        } catch (error) {
          failure = error
          tx.abort()
        }
      }
      tx.oncomplete = () => {
        if (change) window.dispatchEvent(new Event(backupChanged))
        resolve(value)
      }
      tx.onabort = () => {
        const message = 'Could not save the backup in this browser. Keep your originals.'
        reject(
          failure ??
            (tx.error?.name === 'UnknownError'
              ? new BlobStorageError(message)
              : new Error(message)),
        )
      }
    })
  } finally {
    db.close()
  }
}

export async function clearLocalBackups() {
  const db = await open()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('backups', 'readwrite')
      tx.objectStore('backups').clear()
      tx.oncomplete = () => resolve()
      tx.onerror = tx.onabort = () => reject(tx.error)
    })
    window.dispatchEvent(new Event(backupChanged))
  } finally {
    db.close()
  }
}

export function allPhotosSaved(value?: LocalBackup): boolean {
  const manifest = value?.manifest
  return Boolean(
    value &&
    value.expires > Date.now() &&
    manifest?.complete &&
    manifest.expected !== null &&
    manifest.items.length === manifest.expected &&
    manifest.items.every((item) =>
      value!.photos.some((p) => p.key === item.key && p.blob.size > 0),
    ),
  )
}
export function downloadsReady(value?: LocalBackup): boolean {
  return Boolean(
    value?.activitiesDownloaded &&
    allPhotosSaved(value) &&
    (value.manifest?.expected === 0 || value.photosDownloaded),
  )
}
