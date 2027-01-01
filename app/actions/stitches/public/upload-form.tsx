import { translatedError } from '../../../i18n/errors.ts'
import { t, link } from '../../../i18n/translate.ts'
import type { BikePicker } from '../bikes.ts'
import { track } from '../../public/interactions.ts'
import { clientEntry, on, ref, type Handle } from 'remix/component'
import {
  PreviewUnavailable,
  requestUpload,
  uploadPollDelay,
  type Preparation,
  type UploadResult,
} from './upload.ts'
import { routes } from '../../../routes.ts'
import { ActivityFields } from '../../../ui/activity-fields.tsx'
import { BackupChecklistBody } from './photo-backup.tsx'

export const ExampleDetails = clientEntry(
  '/client/upload-form.js#ExampleDetails',
  function ExampleDetails(handle: Handle<{ title: string; description: string }>) {
    let title = handle.props.title,
      description = handle.props.description
    return () => (
      <section class="example-details" aria-labelledby="example-details-heading">
        <h2 id="example-details-heading">{t('Your title and story, together.')}</h2>
        <p class="example-details-intro">
          {t(
            'Both original titles are combined for you. The descriptions come along too. Try editing them, just as you can before uploading your own stitch to Strava.',
          )}
        </p>
        <ActivityFields
          idPrefix="example"
          title={title}
          description={description}
          onTitleInput={(value) => {
            title = value
            handle.update()
          }}
          onDescriptionInput={(value) => {
            description = value
            handle.update()
          }}
        />
        <div class="example-details-footer">
          <p>{t('Demo edits aren’t saved or included in the sample download.')}</p>
          <button
            type="button"
            class="text-button"
            mix={on('click', () => {
              title = handle.props.title
              description = handle.props.description
              handle.update()
            })}
          >
            {t('Reset example')}
          </button>
        </div>
      </section>
    )
  },
)

type Completion = { id: string; title: string; activityId: number }

export const ReviewHeading = clientEntry(
  '/client/upload-form.js#ReviewHeading',
  function ReviewHeading(
    handle: Handle<{
      id: string
      title: string
      activityId?: number
      demo?: boolean
      summary: string
    }>,
  ) {
    let completion: Completion | undefined
    handle.queueTask(() => {
      window.addEventListener(
        'stitch-complete',
        (event) => {
          const detail = (event as CustomEvent<Completion>).detail
          if (detail.id !== handle.props.id) return
          completion = detail
          handle.update()
        },
        { signal: handle.signal },
      )
    })
    return () => {
      const { title, activityId } = completion ?? handle.props
      return (
        <div class="review-heading">
          {activityId ? (
            <div>
              <h1 class="complete-title">
                <svg class="complete-tick" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="m7 12.5 3.3 3.3L17 9" />
                </svg>
                {t('Stitch complete.')}
              </h1>
              <p class="complete-note">
                {title} {t('is now on Strava.')}{' '}
                <a
                  class="inline-link"
                  href={'https://www.strava.com/activities/' + activityId}
                  data-funnel="view_on_strava_click"
                  data-funnel-placement="preview"
                  target="_blank"
                  rel="noreferrer"
                >
                  {t('View activity ↗')}
                </a>
              </p>
            </div>
          ) : (
            <div>
              {handle.props.demo && <span class="eyebrow">{t('EXAMPLE PREVIEW')}</span>}
              <h1>{t('Every part, together.')}</h1>
              <p>{handle.props.summary}</p>
            </div>
          )}
        </div>
      )
    }
  },
)

function UploadForm(
  handle: Handle<{
    id: string
    title: string
    description: string
    csrf: string
    bikes?: BikePicker
    bike?: string
    retry: boolean
    removalConfirmed?: boolean
    prepared?: boolean
    pending: boolean
    submit: (form: HTMLFormElement) => void
  }>,
) {
  let confirmed = Boolean(handle.props.prepared),
    gaps = Boolean(handle.props.prepared),
    enhanced = false,
    bike = handle.props.bike,
    title = handle.props.title,
    description = handle.props.description
  // The native form relies on required fields until the client can update the button.
  handle.queueTask(() => {
    enhanced = true
    handle.update()
  })
  return () => (
    <form
      data-rmx-document
      class="upload-form"
      inert={handle.props.pending}
      method="post"
      action={routes.stitches.upload.href({ id: handle.props.id })}
      mix={on('submit', (event) => {
        if (event.submitter?.getAttribute('name') === 'bikePreview') return
        event.preventDefault()
        handle.props.submit(event.currentTarget)
      })}
    >
      <input type="hidden" name="_csrf" value={handle.props.csrf} />
      {/* Enter in the title must keep the normal submit action, never start OAuth. */}
      {handle.props.bikes?.access === 'request' && (
        <button
          hidden
          type="submit"
          disabled={handle.props.pending || (enhanced && (!confirmed || !gaps))}
        />
      )}
      <ActivityFields
        idPrefix="activity"
        title={title}
        description={description}
        onTitleInput={(value) => {
          title = value
          handle.update()
        }}
        onDescriptionInput={(value) => {
          description = value
          handle.update()
        }}
      />
      {handle.props.bikes && (
        <div
          class="activity-field bike-picker"
          id="activity-bike"
          mix={on('change', (event) => {
            if (event.target instanceof HTMLSelectElement) {
              bike = event.target.value
              handle.update()
            }
          })}
        >
          {handle.props.bikes.access === 'request' ? (
            <details>
              <summary class="inline-link">{t('Choose a bike')}</summary>
              <p class="description-help">
                {t(
                  'Strava needs your permission to share your full profile so we can list your bikes. Skip this to keep the automatic choice.',
                )}
              </p>
              <button
                type="submit"
                name="bikePreview"
                value={handle.props.id}
                formAction={routes.auth.connect.href()}
                formNoValidate
                class="button button-outline wide"
              >
                {t('Show my Strava bikes ↗')}
              </button>
            </details>
          ) : handle.props.bikes.access === 'available' ? (
            <>
              <label for="bike-choice">{t('Bike')}</label>
              <select name="bike" class="title-input" id="bike-choice">
                {handle.props.bikes.options.map(({ value, label }) => (
                  <option key={value} value={value} selected={bike === value}>
                    {value === 'default' || value === 'auto' ? t(label) : label}
                  </option>
                ))}
              </select>
            </>
          ) : (
            <p class="description-help">
              {handle.props.bikes.access === 'empty'
                ? t('No other bikes available. Stitch will keep the automatic choice.')
                : t('Couldn’t load your bikes. You can still upload with the automatic choice.')}
            </p>
          )}
        </div>
      )}
      <label class="check-line">
        <input
          type="checkbox"
          name="gaps"
          value="reviewed"
          required
          checked={gaps}
          mix={on('change', (e) => {
            gaps = e.currentTarget.checked
            handle.update()
          })}
        />
        <span>
          {t(
            'I’ve reviewed the gaps. Keep the original times and leave unrecorded sections blank.',
          )}
        </span>
      </label>
      <label class="check-line">
        <input
          type="checkbox"
          name="confirm"
          value="upload"
          required
          checked={confirmed}
          mix={on('change', (e) => {
            confirmed = e.currentTarget.checked
            handle.update()
          })}
        />
        <span>
          {t('Upload this stitched activity using my Strava account’s default visibility.')}
        </span>
      </label>
      <button
        id="upload-submit"
        class="button button-dark wide"
        type="submit"
        disabled={handle.props.pending || (enhanced && (!confirmed || !gaps))}
      >
        {handle.props.pending ? (
          <>
            <span class="spinner" /> {t('Checking originals…')}
          </>
        ) : (
          <>
            {handle.props.removalConfirmed
              ? handle.props.retry
                ? t('Retry upload')
                : t('Upload to Strava')
              : t('Continue to upload')}{' '}
            <span>↗</span>
          </>
        )}
      </button>
      <p class="fine-print">
        {t('Check your')}{' '}
        <a href="https://www.strava.com/settings/privacy" target="_blank" rel="noreferrer">
          {t('Strava privacy settings')}
        </a>{' '}
        {t('first. Stitch cannot set upload visibility.')}
      </p>
    </form>
  )
}
function UploadPreparation(
  handle: Handle<{
    id: string
    csrf: string
    title: string
    description: string
    bike?: string
    state: Preparation
    submit: (form: HTMLFormElement) => void
    dismiss: () => void
    error?: string
    sources: { id: number; name: string }[]
    expires: number
  }>,
) {
  let dialog: HTMLDialogElement | undefined,
    removed = false,
    enhanced = false
  const mounted = ref((node: HTMLDialogElement) => {
    dialog = node
    // Native forms rely on required validation until the client takes over.
    node.removeAttribute('open')
    node.showModal()
    enhanced = true
    handle.update()
    track('upload_dialog_open', 'preview')
  })
  return () => (
    <dialog
      open
      class="upload-dialog"
      aria-labelledby="upload-preparation-title"
      aria-describedby="upload-preparation-intro"
      mix={[
        mounted,
        on('close', () => {
          track('upload_dialog_dismiss', 'preview')
          handle.props.dismiss()
        }),
      ]}
    >
      <div class="upload-dialog-heading">
        <button
          type="button"
          class="dialog-close"
          aria-label={t('Close upload guidance')}
          mix={on('click', () => dialog?.close())}
        >
          ×
        </button>
        <h2 id="upload-preparation-title" tabIndex={-1} autoFocus>
          {handle.props.error ? t('Check your originals.') : t('Your stitch is ready.')}
        </h2>
        {handle.props.error ? (
          <div class="alert" role="alert" id="upload-preparation-intro">
            {translatedError(handle.props.error)}
          </div>
        ) : handle.props.state === 'removed' ? (
          <div class="info-banner" id="upload-preparation-intro">
            <strong>{t('Your originals are no longer on Strava.')}</strong>
            <p>{t('Confirm below to upload your stitch.')}</p>
          </div>
        ) : (
          <div class="info-banner" id="upload-preparation-intro">
            <strong>{t('Strava still has your originals.')}</strong>
            <p>
              {t(
                'Strava treats your stitch as a duplicate while an original is still there. Save anything you want to keep before deleting the originals yourself.',
              )}
            </p>
          </div>
        )}
      </div>
      <ol class="upload-steps">
        <li>
          <h3>{t('Keep a copy')}</h3>
          <p>{t('Photos don’t carry over. Download any you want to add to your stitch later.')}</p>
          <BackupChecklistBody id={handle.props.id} expires={handle.props.expires} compact />
        </li>
        <li>
          <h3>
            {handle.props.state === 'present'
              ? t('Delete the originals in Strava')
              : t('Check the originals in Strava')}
          </h3>
          <p>
            {handle.props.state === 'present'
              ? t(
                  'Check that your stitch isn’t already on Strava. Open each part below and delete only the originals you want to replace.',
                )
              : t(
                  'Check that these are the parts you deleted and your stitch isn’t already on Strava.',
                )}
          </p>
          <div class="upload-source-links">
            {handle.props.sources.map((source, i) => (
              <a
                key={source.id}
                class="source-link strava-data-link"
                href={'https://www.strava.com/activities/' + source.id}
                target="_blank"
                rel="noreferrer"
              >
                {t('Part')} {i + 1} · {source.name} {t('· View on Strava ↗')}
              </a>
            ))}
          </div>
          <p class="upload-restore-note">
            {t(
              'Strava keeps deleted activities for 30 days, but kudos and comments don’t come back.',
            )}{' '}
            <a
              href="https://support.strava.com/en-us/articles/15401877-how-do-i-restore-a-deleted-activity"
              target="_blank"
              rel="noreferrer"
            >
              {t('How to restore ↗')}
            </a>
          </p>
        </li>
        <li>
          <h3>{t('Upload your stitch')}</h3>
          <p>{t('Uses your default Strava visibility. Previews expire after 24 hours.')}</p>
        </li>
      </ol>
      <form
        data-rmx-document
        action={routes.stitches.upload.href({ id: handle.props.id })}
        method="post"
        class="upload-confirm-removal"
        mix={on('submit', (event) => {
          event.preventDefault()
          handle.props.submit(event.currentTarget)
        })}
      >
        <input type="hidden" name="_csrf" value={handle.props.csrf} />
        <input type="hidden" name="title" value={handle.props.title} />
        <input type="hidden" name="description" value={handle.props.description} />
        {handle.props.bike && <input type="hidden" name="bike" value={handle.props.bike} />}
        <input type="hidden" name="gaps" value="reviewed" />
        <input type="hidden" name="confirm" value="upload" />
        <label class="check-line">
          <input
            type="checkbox"
            name="removal"
            value="removed"
            required
            checked={removed}
            mix={on('change', (event) => {
              removed = event.currentTarget.checked
              handle.update()
            })}
          />
          <span>{t('I’ve deleted these originals in Strava.')}</span>
        </label>
        <button class="button button-dark wide" type="submit" disabled={enhanced && !removed}>
          {t('Verify and upload to Strava ↗')}
        </button>
      </form>
      <a
        class="upload-dialog-back inline-link"
        href={routes.stitches.show.href({ id: handle.props.id })}
        mix={on('click', (event) => {
          event.preventDefault()
          dialog?.close()
        })}
      >
        {t('Back to preview')}
      </a>
    </dialog>
  )
}

type PanelProps = {
  bikes?: BikePicker
  id: string
  csrf: string
  title: string
  description: string
  sport: string
  format: string
  expires: number
  sources: { id: number; name: string }[]
  initial: UploadResult
}

const headings = {
  ready: 'Ready when you are.',
  submitting: 'Uploading to Strava…',
  processing: 'Processing on Strava…',
  complete: 'Stitch complete.',
  unknown: 'Check your Strava activity',
  failed: 'Upload unsuccessful',
  duplicate: 'Duplicate activity',
}

export const UploadPanel = clientEntry(
  '/client/upload-form.js#UploadPanel',
  function UploadPanel(handle: Handle<PanelProps>) {
    let result = handle.props.initial,
      bike = handle.props.bikes?.access === 'available' ? handle.props.bikes.selected : undefined,
      title = handle.props.title,
      description = handle.props.description,
      pending = false,
      checking = false,
      unavailable = false,
      checkError = '',
      checks = 0,
      timer: ReturnType<typeof setTimeout> | undefined,
      panel: HTMLDivElement

    const active = () => result.state === 'processing' || result.state === 'submitting'
    const mounted = ref((node: HTMLDivElement, signal) => {
      panel = node
      schedule()
      window.addEventListener(
        'online',
        () => {
          if (checkError) void check()
        },
        { signal },
      )
      signal.addEventListener('abort', () => clearTimeout(timer))
    })

    function schedule() {
      clearTimeout(timer)
      if (handle.signal.aborted || !active() || pending || unavailable) return
      timer = setTimeout(() => void check(), uploadPollDelay(checks))
    }

    // Only a user action moves the viewport. Background polling must never
    // pull someone away from their photos or the route preview.
    async function reveal() {
      await handle.update()
      if (!panel?.isConnected || result.preparation) return
      const target = panel.querySelector<HTMLElement>('[role="alert"]') ?? panel.querySelector('h2')
      target?.focus({ preventScroll: true })
      const box = panel.getBoundingClientRect()
      if (
        box.top < 0 ||
        box.bottom > window.innerHeight ||
        (active() && box.top > window.innerHeight / 2)
      ) {
        if (box.height < window.innerHeight) panel.scrollIntoView({ block: 'center' })
        else target?.scrollIntoView({ block: 'center' })
      }
    }

    function apply(next: UploadResult) {
      result = next
      checkError = ''
      if (next.state === 'complete' && next.activityId) {
        title = next.title ?? title
        const detail: Completion = { id: handle.props.id, activityId: next.activityId, title }
        window.dispatchEvent(new CustomEvent('stitch-complete', { detail }))
        document.title = title + ' — Stitch'
      }
    }

    async function check() {
      if (checking || pending || !active() || unavailable) return
      clearTimeout(timer)
      checks++
      checking = true
      const started = performance.now()
      try {
        const next = await requestUpload(handle.props.id, handle.signal)
        if (handle.signal.aborted) return
        apply(next)
      } catch (error) {
        if (handle.signal.aborted) return
        if (!checkError) track('upload_poll_interrupted', 'preview')
        unavailable = error instanceof PreviewUnavailable
        checkError = t('Couldn’t reach Strava. We’ll try again automatically.')
      } finally {
        checking = false
        if (!handle.signal.aborted) {
          if (performance.now() - started >= 10000) track('upload_poll_slow', 'preview')
          schedule()
          handle.update()
        }
      }
    }

    async function submit(form: HTMLFormElement) {
      if (pending || checking || active() || unavailable) return
      const started = performance.now()
      const data = new FormData(form)
      const sending = result.removalConfirmed || data.get('removal') === 'removed'
      pending = true
      // Count accepted form submissions, including keyboard submissions, once.
      track(
        !sending
          ? 'upload_continue_click'
          : result.removalConfirmed && result.state !== 'ready'
            ? 'upload_retry_click'
            : 'upload_confirm_click',
        'preview',
      )
      checks = 0
      checkError = ''
      title = String(data.get('title')).trim()
      description = String(data.get('description'))
      if (data.has('bike')) bike = String(data.get('bike'))
      if (sending) {
        result = { state: 'submitting' }
        void reveal()
      } else handle.update()
      try {
        const next = await requestUpload(handle.props.id, handle.signal, data)
        if (handle.signal.aborted) return
        apply(next)
      } catch (error) {
        if (handle.signal.aborted) return
        track('upload_request_failed', 'preview')
        if (error instanceof PreviewUnavailable) unavailable = true
        else if (sending) {
          // Strava may already have received the file. Recover with GET only.
          checkError = t('Checking whether the upload went through…')
        } else
          result = {
            ...result,
            error: 'Couldn’t check the originals. Check your connection and try again.',
          }
      } finally {
        if (!handle.signal.aborted && performance.now() - started >= 10000)
          track('upload_request_slow', 'preview')
        pending = false
      }
      schedule()
      if (
        result.preparation ||
        (sending && !unavailable && (active() || result.state === 'complete'))
      )
        handle.update()
      else await reveal()
    }

    return () => {
      const { id, csrf, sport, format, sources, expires } = handle.props
      const { state, activityId, error, preparation, removalConfirmed } = result
      const complete = state === 'complete'
      const waiting = active()
      if (unavailable)
        return (
          <div class="upload-panel" mix={mounted}>
            <h2 tabIndex={-1}>{t('Preview unavailable')}</h2>
            <p role="alert" tabIndex={-1}>
              {t(
                'Your session or preview may have expired. Check Strava before starting another upload.',
              )}
            </p>
            <a
              class="button button-outline wide"
              href="https://www.strava.com/athlete/training"
              target="_blank"
              rel="noreferrer"
            >
              {t('Check Strava ↗')}
            </a>
            <a data-rmx-document class="download-link" href={link(routes.home.href())}>
              {t('Return to Stitch')}
            </a>
          </div>
        )
      return (
        <div class="upload-panel" data-state={state} mix={mounted}>
          <span class="finish-icon" aria-hidden="true">
            {waiting ? <span class="spinner" /> : complete ? '✓' : '↗'}
          </span>
          <div role="status" aria-atomic="true">
            <h2 tabIndex={-1}>{t(headings[state])}</h2>
            {waiting && (
              <p>
                {checkError ||
                  (state === 'processing'
                    ? t('Just a moment… We’ll update this page automatically.')
                    : pending
                      ? t('Verifying your originals and sending your stitch.')
                      : t('Waiting for Strava to confirm your upload.'))}
              </p>
            )}
            {complete && (
              <p class="complete-note">
                {title} {t('is now on Strava.')}
              </p>
            )}
          </div>
          {complete ? (
            <>
              <a
                class="button button-dark wide"
                href={'https://www.strava.com/activities/' + activityId}
                data-funnel="view_on_strava_click"
                data-funnel-placement="preview"
                target="_blank"
                rel="noreferrer"
              >
                {t('View on Strava')} <span aria-hidden="true">↗</span>
              </a>
              <p class="upload-photo-note">
                {t('Add your saved photos in Strava with Edit Activity → Media.')}
              </p>
              <a class="download-link" href={routes.stitches.download.href({ id })} download>
                {t('Download')} {format} <span aria-hidden="true">↓</span>
              </a>
            </>
          ) : waiting ? null : state === 'unknown' ? (
            <>
              <p>
                {(error && translatedError(error)) ||
                  t('Check Strava before starting another upload.')}
              </p>
              <a
                class="button button-outline wide"
                href="https://www.strava.com/athlete/training"
                target="_blank"
                rel="noreferrer"
              >
                {t('Check Strava ↗')}
              </a>
            </>
          ) : (
            <>
              <p>
                {removalConfirmed
                  ? t('Originals checked. Confirm below to upload as {0}.', sport)
                  : state === 'duplicate'
                    ? t('Strava found a duplicate. Review the originals before trying again.')
                    : t('Uploads to Strava as {0}.', sport)}
              </p>
              {error && !preparation && state !== 'duplicate' && (
                <div class="alert" role="alert" tabIndex={-1}>
                  {translatedError(error)}
                </div>
              )}
              <UploadForm
                bikes={handle.props.bikes}
                bike={bike}
                id={id}
                csrf={csrf}
                title={title}
                description={description}
                retry={state !== 'ready'}
                removalConfirmed={removalConfirmed}
                prepared={!!preparation}
                pending={pending}
                submit={submit}
              />
              {preparation && !removalConfirmed && (
                <UploadPreparation
                  bike={bike}
                  id={id}
                  csrf={csrf}
                  state={preparation}
                  error={error}
                  title={title}
                  description={description}
                  expires={expires}
                  sources={sources}
                  submit={submit}
                  dismiss={() => {
                    result = { ...result, preparation: undefined, error: undefined }
                    handle.update()
                    panel
                      .querySelector<HTMLButtonElement>('#upload-submit')
                      ?.focus({ preventScroll: true })
                  }}
                />
              )}
            </>
          )}
        </div>
      )
    }
  },
)
