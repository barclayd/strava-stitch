// Keep the same canvas, camera and controls when element fullscreen is unavailable.
export function mapFullscreen(
  viewport: HTMLElement,
  dialog: HTMLDialogElement,
  signal: AbortSignal,
  changed: (expanded: boolean) => void,
) {
  const document = viewport.ownerDocument
  const native = () => document.fullscreenElement === viewport
  function sync() {
    changed(native() || dialog.open)
    // Moving the viewport in or out of the dialog detaches the original invoker.
    viewport.querySelector<HTMLButtonElement>('.map-fullscreen')?.focus({ preventScroll: true })
  }
  viewport.addEventListener('fullscreenchange', sync, { signal })
  dialog.addEventListener(
    'close',
    () => {
      dialog.parentNode?.insertBefore(viewport, dialog)
      sync()
    },
    { signal },
  )

  return async () => {
    if (signal.aborted) return
    if (dialog.open) return dialog.close()
    if (native()) return document.exitFullscreen()
    if (document.fullscreenEnabled && viewport.requestFullscreen) {
      try {
        await viewport.requestFullscreen()
        return
      } catch {
        // Some browser contexts expose the API but reject the request.
      }
    }
    if (signal.aborted || !viewport.isConnected || dialog.open) return
    dialog.appendChild(viewport)
    dialog.showModal()
    sync()
  }
}
