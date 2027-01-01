import { t } from '../../../i18n/translate.ts'
import { track } from '../../public/interactions.ts'
import { clientEntry, on, ref, type Handle } from 'remix/component'
import { photoName, photoZip } from './photo-zip.ts'
import type { PhotoZipFailure } from '../../../analytics.ts'
import { routes } from '../../../routes.ts'
import {
  allPhotosSaved,
  hasBackupDirectory,
  backupChanged,
  backupClearing,
  BlobStorageError,
  photoBlob,
  type SavedPhoto,
  downloadsReady,
  localBackup,
  maxLocalBytes,
  type LocalBackup,
  type PhotoList,
} from './backup-storage.ts'

type Props = { id: string; expires: number; compact?: boolean; noPhotos?: boolean }

function saveFile(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob),
    link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}

type LocalProps = Props & { downloaded?: () => void }
function backupView(handle: Handle<LocalProps>) {
  let value: LocalBackup | undefined,
    error = '',
    busy = '',
    ready = false
  let lifetime: AbortSignal | undefined
  let clearing = false
  let storageReported = false
  const storageFailure = () => {
    if (!storageReported && !lifetime?.aborted && !clearing)
      track('backup_storage_failed', 'preview')
    storageReported = true
  }
  const available = () => !clearing && !lifetime?.aborted && Date.now() < handle.props.expires
  const check = () => {
    if (!available()) throw new Error(t('This preview is no longer available.'))
  }
  const refresh = async () => {
    try {
      const latest = await localBackup(handle.props.id, handle.props.expires)
      if (available()) value = latest
    } catch (e) {
      storageFailure()
      error = e instanceof Error ? e.message : t('Browser storage is unavailable.')
    }
    if (!lifetime?.aborted) {
      ready = true
      handle.update()
    }
  }
  const mounted = ref((_node, signal) => {
    lifetime = signal
    window.addEventListener(
      backupClearing,
      () => {
        clearing = true
        value = undefined
        handle.update()
      },
      { signal },
    )
    void refresh()
    window.addEventListener(backupChanged, refresh, { signal })
    const timer = setInterval(() => {
      if (Date.now() >= handle.props.expires) {
        value = undefined
        error = t('This preview has expired. Keep the ZIP files you downloaded.')
        handle.update()
        clearInterval(timer)
      }
    }, 10000)
    signal.addEventListener('abort', () => clearInterval(timer))
  })
  let filePrepared = false
  const change = async (update: (v: LocalBackup) => void, tryBlob = false) => {
    check()
    try {
      const latest = await localBackup(handle.props.id, handle.props.expires, (v) => {
        check()
        update(v)
      })
      check()
      value = latest
    } catch (error) {
      if (!(tryBlob && error instanceof BlobStorageError)) storageFailure()
      throw error
    }
    if (!lifetime?.aborted) handle.update()
  }
  let zipStage: PhotoZipFailure = 'snapshot'
  const events = {
    photos: ['photo_zip_started', 'photo_zip_failed'],
    capture: ['photo_capture_started', 'photo_capture_failed'],
    activities: ['backup_click', 'backup_download_failed'],
  } as const
  const run = async (action: keyof typeof events, label: string, task: () => Promise<void>) => {
    if (busy || !available()) return
    filePrepared = false
    track(events[action][0], 'preview')
    error = ''
    busy = label
    handle.update()
    try {
      await task()
    } catch (e) {
      if (!available()) return
      if (!filePrepared)
        track(events[action][1], 'preview', action === 'photos' ? zipStage : undefined)
      error =
        action === 'photos' && !filePrepared
          ? t(
              'Couldn’t prepare the ZIP. Try again or open each saved photo in the gallery to download it separately. Keep your originals.',
            )
          : e instanceof Error
            ? e.message
            : t('Download failed. Please try again.')
    } finally {
      busy = ''
      if (!lifetime?.aborted) handle.update()
    }
  }
  const photos = () =>
    run('photos', t('Preparing photos…'), async () => {
      zipStage = 'snapshot'
      const snapshot = await localBackup(handle.props.id, handle.props.expires)
      check()
      value = snapshot
      if (!snapshot.photos.length) throw new Error(t('No saved photos.'))
      const fingerprint = JSON.stringify(snapshot.manifest)
      zipStage = 'archive'
      const { blob, filename, complete } = await photoZip(snapshot, check)
      check()
      zipStage = 'save'
      saveFile(blob, filename)
      filePrepared = true
      track('photo_zip_prepared', 'preview')
      await change((v) => {
        v.photosDownloaded =
          complete && allPhotosSaved(v) && JSON.stringify(v.manifest) === fingerprint
      })
    })
  const activities = () =>
    run('activities', t('Preparing activities…'), async () => {
      const response = await fetch(routes.stitches.backup.href({ id: handle.props.id }), {
        signal: lifetime,
      })
      if (!response.ok || !response.headers.get('content-type')?.includes('application/zip'))
        throw new Error(t('The activity backup could not be downloaded. Please try again.'))
      const blob = await response.blob()
      if (!blob.size) throw new Error(t('The activity backup was empty. Please try again.'))
      check()
      if (!(await hasBackupDirectory(blob)))
        throw new Error(t('The activity backup could not be downloaded. Please try again.'))
      check()
      saveFile(blob, 'stitch-backup.zip')
      filePrepared = true
      // Starting the download is enough to continue. Browser storage is
      // optional and must not delay the sheet or imply the file was saved.
      if (handle.props.downloaded) {
        void localBackup(handle.props.id, handle.props.expires, (v) => {
          v.activitiesDownloaded = true
        }).catch(storageFailure)
        handle.props.downloaded()
        return
      }
      await change((v) => {
        v.activitiesDownloaded = true
      })
    })
  return {
    mounted,
    refresh,
    change,
    run,
    photos,
    activities,
    get value() {
      return value
    },
    get error() {
      return error
    },
    get busy() {
      return busy
    },
    get ready() {
      return ready
    },
    get signal() {
      return lifetime
    },
  }
}

export const PhotoBackup = clientEntry(
  '/client/photo-backup.js#PhotoBackup',
  function PhotoBackup(handle: Handle<Props>) {
    const view = backupView(handle)
    let selected = 0,
      viewer: HTMLDialogElement | undefined,
      opener: HTMLButtonElement | undefined
    let swipe: { id: number; x: number; y: number } | undefined
    const movePhoto = (direction: number) => {
      const count = view.value?.photos.length ?? 0
      if (!count) return
      selected = (selected + direction + count) % count
      handle.update()
    }
    const viewerRef = ref((node: HTMLDialogElement, signal) => {
      viewer = node
      signal.addEventListener('abort', () => node.close())
    })
    const urls = new Map<string, string>()
    const release = () => {
      for (const url of urls.values()) URL.revokeObjectURL(url)
      urls.clear()
    }
    let useBytes = false
    async function capture() {
      await view.run('capture', t('Saving photos…'), async () => {
        const response = await fetch(routes.stitches.photos.href({ id: handle.props.id }), {
          signal: view.signal,
        })
        if (!response.ok)
          throw new Error(t('Could not check photos. Keep your originals and try again.'))
        const manifest = (await response.json()) as PhotoList
        await view.change((v) => {
          if (JSON.stringify(v.manifest) !== JSON.stringify(manifest)) v.photosDownloaded = false
          v.manifest = manifest
        })
        let failed = false,
          downloadFailed = false
        for (const item of manifest.items) {
          if (view.signal?.aborted) return
          if (view.value?.photos.some((p) => p.key === item.key)) continue
          let downloaded = false
          try {
            const response = await fetch(
              routes.stitches.photo.href({ id: handle.props.id, photo: item.key }),
              { signal: view.signal },
            )
            if (!response.ok) throw new Error(t('Photo unavailable'))
            const blob = await response.blob()
            if (!['image/jpeg', 'image/png', 'image/webp'].includes(blob.type) || !blob.size)
              throw new Error(t('Invalid image'))
            downloaded = true
            if (
              (view.value?.photos.reduce((n, p) => n + p.blob.size, 0) ?? 0) + blob.size >
              maxLocalBytes
            )
              throw new Error(t('Photo backup too large'))
            // Decode the actual downloaded bytes before considering the image saved.
            const url = URL.createObjectURL(blob),
              image = new Image()
            try {
              image.src = url
              await image.decode()
            } finally {
              URL.revokeObjectURL(url)
            }
            const store = (data: SavedPhoto['blob']) =>
              view.change((v) => {
                if (!v.photos.some((p) => p.key === item.key)) {
                  if (v.photos.reduce((n, p) => n + p.blob.size, 0) + blob.size > maxLocalBytes)
                    throw new Error(t('Photo backup too large'))
                  v.photos.push({ ...item, blob: data })
                }
              }, data === blob)
            if (!useBytes) {
              try {
                await store(blob)
                continue
              } catch (error) {
                if (!(error instanceof BlobStorageError)) throw error
                useBytes = true
              }
            }
            await store({ type: blob.type, size: blob.size, bytes: await blob.arrayBuffer() })
          } catch {
            failed = true
            if (!downloaded) downloadFailed = true
          }
        }
        if (downloadFailed && !view.signal?.aborted) track('photo_download_failed', 'preview')
        if (failed || !allPhotosSaved(view.value))
          throw new Error(
            t(
              'Some photos could not be saved or counted. Keep the originals until you have saved the missing photos yourself. Videos are not included.',
            ),
          )
      })
    }
    const initialized = ref((_node, signal) => {
      signal.addEventListener('abort', release)
      void view.refresh().then(() => {
        if (view.ready && !view.value?.manifest && !signal.aborted) return capture()
      })
    })
    return () => {
      const photos = view.value?.photos ?? [],
        manifest = view.value?.manifest,
        none = manifest ? manifest.expected === 0 && manifest.complete : handle.props.noPhotos
      if (!photos.length && viewer?.open) viewer.close()
      selected = Math.min(selected, Math.max(0, photos.length - 1))
      const active = new Set(photos.map((p) => p.key))
      for (const [key, url] of urls)
        if (!active.has(key)) {
          URL.revokeObjectURL(url)
          urls.delete(key)
        }
      for (const photo of photos)
        if (!urls.has(photo.key)) urls.set(photo.key, URL.createObjectURL(photoBlob(photo)))
      return (
        <section
          class="photo-backup"
          id="photo-backup"
          tabIndex={-1}
          aria-labelledby="photo-backup-title"
          hidden={none && !view.error}
          mix={[view.mounted, initialized]}
        >
          <div class="photo-heading">
            <h2 id="photo-backup-title">{t('Your photos, together.')}</h2>
            {manifest && (
              <span
                class="backup-badge"
                data-ready={allPhotosSaved(view.value) ? 'true' : 'false'}
                role="status"
              >
                {manifest.expected === 0 && manifest.complete
                  ? t('No photos attached')
                  : manifest.expected === null
                    ? t('{0} saved · total unverified', photos.length)
                    : t('{0} of {1} photos saved', photos.length, manifest.expected)}
              </span>
            )}
          </div>
          <p>{t('Photos don’t carry over. Download any you want to add to your stitch later.')}</p>
          {photos.length > 0 && (
            <div class="photo-grid" data-count={Math.min(photos.length, 5)}>
              {photos.slice(0, 5).map((p, index) => (
                <button
                  type="button"
                  class="photo-tile"
                  key={p.key}
                  aria-haspopup="dialog"
                  aria-label={
                    index === 4 && photos.length > 5
                      ? t('View remaining {0} saved photos', photos.length - 4)
                      : t('View saved photo {0}', index + 1)
                  }
                  mix={on('click', async (event) => {
                    selected = index
                    opener = event.currentTarget
                    await handle.update()
                    if (!view.signal?.aborted && view.value?.photos.length) viewer?.showModal()
                  })}
                >
                  <img
                    src={urls.get(p.key)}
                    alt={t('Saved photo {0} from activity {1}', index + 1, p.source)}
                    loading="lazy"
                  />
                  {index === 4 && photos.length > 5 && (
                    <span class="photo-overflow" aria-hidden="true">
                      +{photos.length - 4}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
          <dialog
            class="photo-viewer"
            aria-label={t('Saved photo viewer')}
            mix={[
              viewerRef,
              on('close', () => {
                swipe = undefined
                opener?.focus({ preventScroll: true })
              }),
              on('keydown', (event) => {
                if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                  event.preventDefault()
                  movePhoto(event.key === 'ArrowLeft' ? -1 : 1)
                } else if (event.key === 'Home' || event.key === 'End') {
                  event.preventDefault()
                  selected = event.key === 'Home' ? 0 : Math.max(0, photos.length - 1)
                  handle.update()
                }
              }),
            ]}
          >
            <div class="photo-viewer-toolbar">
              {photos[selected] && (
                <a
                  class="photo-viewer-control"
                  href={urls.get(photos[selected].key)}
                  download={photoName(photos[selected], selected)}
                  aria-label={t('Download this photo')}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4" />
                  </svg>
                </a>
              )}
              <button
                type="button"
                class="photo-viewer-control"
                aria-label={t('Close photo viewer')}
                autoFocus
                mix={on('click', () => viewer?.close())}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="m6 6 12 12M6 18 18 6" />
                </svg>
              </button>
            </div>
            <div
              class="photo-viewer-stage"
              mix={[
                on('pointerdown', (event) => {
                  if (!event.isPrimary) {
                    swipe = undefined
                    return
                  }
                  if (event.pointerType === 'mouse') return
                  swipe = { id: event.pointerId, x: event.clientX, y: event.clientY }
                  event.currentTarget.setPointerCapture(event.pointerId)
                }),
                on('pointerup', (event) => {
                  if (!swipe || swipe.id !== event.pointerId) return
                  const dx = event.clientX - swipe.x,
                    dy = event.clientY - swipe.y
                  swipe = undefined
                  if (Math.abs(dx) >= 50 && Math.abs(dx) > Math.abs(dy) * 1.25)
                    movePhoto(dx < 0 ? 1 : -1)
                }),
                on('pointercancel', () => {
                  swipe = undefined
                }),
              ]}
            >
              {photos[selected] && (
                <img
                  src={urls.get(photos[selected].key)}
                  alt={t('Saved photo {0}', selected + 1)}
                  draggable={false}
                />
              )}
            </div>
            <div class="photo-viewer-navigation" hidden={photos.length < 2}>
              <button
                type="button"
                class="photo-viewer-control"
                aria-label={t('Previous photo')}
                mix={on('click', () => movePhoto(-1))}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="m15 5-7 7 7 7" />
                </svg>
              </button>
              <button
                type="button"
                class="photo-viewer-control"
                aria-label={t('Next photo')}
                mix={on('click', () => movePhoto(1))}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="m9 5 7 7-7 7" />
                </svg>
              </button>
            </div>
            <div
              class="photo-viewer-counter"
              role="status"
              aria-label={t('Photo {0} of {1}', selected + 1, photos.length)}
            >
              {selected + 1} / {photos.length}
            </div>
          </dialog>
          <div class="photo-actions">
            {!allPhotosSaved(view.value) && (
              <button
                type="button"
                class="button button-outline"
                disabled={!view.ready || Boolean(view.busy)}
                mix={on('click', capture)}
              >
                {view.busy ||
                  (manifest ? t('Retry saving photos') : t('Save photos in this browser'))}
              </button>
            )}
            {photos.length > 0 && (
              <button
                type="button"
                class="button button-dark"
                disabled={Boolean(view.busy)}
                mix={on('click', view.photos)}
              >
                {view.busy && allPhotosSaved(view.value)
                  ? view.busy
                  : allPhotosSaved(view.value)
                    ? t('Download photos ↓')
                    : t('Download {0} saved photos ↓', photos.length)}
              </button>
            )}
          </div>
          {view.error && (
            <p class="backup-error" role="alert">
              {t(view.error)}
            </p>
          )}
          <p class="fine-print">
            {t(
              'Browser copies are temporary. Strava’s image quality may differ from your camera originals.',
            )}
          </p>
          <noscript>
            {t(
              'Enable JavaScript to save and download photos. The activity ZIP does not include photos.',
            )}
          </noscript>
        </section>
      )
    }
  },
)

export function BackupChecklistBody(handle: Handle<LocalProps>) {
  const view = backupView(handle)
  return () => {
    const value = view.value,
      ready = downloadsReady(value)
    const noPhotos =
      handle.props.noPhotos || (value?.manifest?.expected === 0 && allPhotosSaved(value))
    if (handle.props.downloaded)
      return (
        <div class="sheet-backup" mix={view.mounted}>
          <div class="sheet-file">
            <svg
              viewBox="0 0 24 24"
              width="24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.6"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M5 3h9l5 5v13H5zM14 3v6h5M9 3v2m0 3v2m0 3v2m0 2v1" />
            </svg>
            <div>
              <strong>stitch-backup.zip</strong>
              <small>{t('Reconstructed originals and merged activity')}</small>
            </div>
          </div>
          <p>{t('Save photos separately. Kudos and comments won’t transfer.')}</p>
          {!noPhotos && (
            <button
              type="button"
              class="text-button"
              disabled={!!view.busy}
              mix={on('click', () => {
                if (value?.photos.length) return view.photos()
                document.querySelector<HTMLDialogElement>('.upload-dialog[open]')?.close()
                document.getElementById('photo-backup')?.focus()
              })}
            >
              {value?.photos.length
                ? allPhotosSaved(value)
                  ? t('Download photos ↓')
                  : t('Download {0} saved photos ↓', value.photos.length)
                : t('View photos')}
            </button>
          )}
          {value?.manifest && !allPhotosSaved(value) && (
            <p class="backup-error">{t('Save and check in the gallery')}</p>
          )}
          {view.error && <p role="alert">{t(view.error)}</p>}
          <button
            type="button"
            class="button button-dark wide"
            disabled={!!view.busy}
            mix={on('click', view.activities)}
          >
            {view.busy || t('Download backup')} ↓
          </button>
        </div>
      )
    return (
      <div class="backup-checklist" mix={view.mounted}>
        <span class="backup-badge" data-ready={ready ? 'true' : 'false'} role="status">
          {ready ? t('✓ Downloads prepared') : t('Optional')}
        </span>
        <ul>
          <li>
            <span aria-hidden="true">{value?.activitiesDownloaded ? '✓' : '○'}</span>
            <span>
              {t('Activity files')}{' '}
              <small>
                {value?.activitiesDownloaded
                  ? t('Download prepared')
                  : t('Not downloaded here yet')}
              </small>
            </span>
            <a
              href={routes.stitches.backup.href({ id: handle.props.id })}
              download
              class="inline-link"
              mix={on('click', (event) => {
                event.preventDefault()
                void view.activities()
              })}
            >
              {t('Download ↓')}
            </a>
          </li>
          <li>
            <span aria-hidden="true">
              {noPhotos || (allPhotosSaved(value) && value?.photosDownloaded) ? '✓' : '○'}
            </span>
            <span>
              {t('Photos')}{' '}
              <small>
                {noPhotos
                  ? t('None attached')
                  : value?.photosDownloaded && allPhotosSaved(value)
                    ? t('Download prepared')
                    : allPhotosSaved(value)
                      ? t('Saved in browser · download next')
                      : t('Save and check in the gallery')}
              </small>
            </span>
            <button
              type="button"
              class="text-button"
              hidden={noPhotos}
              disabled={noPhotos || Boolean(view.busy)}
              mix={on('click', () => {
                if (view.value?.photos.length) return view.photos()
                document.querySelector<HTMLDialogElement>('.upload-dialog[open]')?.close()
                document.getElementById('photo-backup')?.focus()
              })}
            >
              {value?.photos.length ? t('Download ↓') : t('View photos')}
            </button>
          </li>
        </ul>
        {view.busy && <p role="status">{view.busy}</p>}
        {view.error && (
          <p class="backup-error" role="alert">
            {t(view.error)}
          </p>
        )}
        {!handle.props.compact && (
          <p class="backup-losses">
            {t(
              'Activity files are rebuilt from Strava data, not original device files. Photos can be added back manually; videos aren’t included.',
            )}
          </p>
        )}
      </div>
    )
  }
}

export const BackupChecklist = clientEntry(
  '/client/photo-backup.js#BackupChecklist',
  (handle: Handle<Props>) => BackupChecklistBody(handle),
)
