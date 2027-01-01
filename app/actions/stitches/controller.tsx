import { originals } from './originals.ts'
import {
  serveDownload,
  listPhotos,
  servePhoto,
  serveBackup,
  submitUpload,
  uploadStatus,
  uploadResult,
  problem,
} from './operations.ts'
import { createController } from 'remix/router'
import { Session } from 'remix/session'
import { getCsrfToken } from 'remix/middleware/csrf'
import { redirect } from 'remix/response/redirect'
import * as s from 'remix/data-schema'
import { routes } from '../../routes.ts'
import { account, job, patchJob, type JobMetadata } from '../../data/store.ts'
import * as strava from '../../data/strava.ts'
import { bikePicker } from './bikes.ts'
import { StitchPage } from './page.tsx'
import { track } from '../../data/analytics.ts'
import { activityIds, createPreview, selectionMessage } from './preview.ts'
import { rememberReturn } from '../auth/return-to.ts'
import type { Preparation } from './public/upload.ts'

function identity(session: Session) {
  const id = session.get('athleteId')
  return typeof id === 'number' ? account(id) : undefined
}
const fail = (session: Session, message: string, target = routes.home.href()) => {
  session.flash('error', message)
  return redirect(target, 303)
}
export default createController(routes.stitches, {
  actions: {
    async create({ get }) {
      const session = get(Session),
        auth = await identity(session)
      if (!auth) return fail(session, 'Connect Strava to stitch your activities.')
      const parsed = s.parseSafe(s.array(s.string()), get(FormData).getAll('activities'))
      const ids = parsed.success ? activityIds(parsed.value) : undefined
      if (!ids) return fail(session, selectionMessage)
      try {
        const { job: j } = await createPreview(auth.id, ids)
        return redirect(routes.stitches.show.href({ id: j.id }), 303)
      } catch (error) {
        return fail(session, problem(error))
      }
    },
    async show(context) {
      const session = context.get(Session),
        auth = await identity(session)
      if (!auth) {
        // Review links from an assistant open here; return after connecting Strava.
        rememberReturn(session, context.url)
        session.flash('error', 'Connect Strava to open this preview.')
        return redirect(routes.home.href(), 303)
      }
      const j = await job(context.params.id, auth.id)
      if (!j)
        return new Response('This preview has expired or is not available to this account.', {
          status: 404,
        })
      const preparation = session.get('uploadPreparation') as
        { id: string; state: 'present' | 'removed' | 'unverified' } | undefined
      return context.render(
        <StitchPage
          job={j}
          bikes={await bikePicker(j, auth, session.get('bikeReturn') === context.url.pathname)}
          firstname={auth.firstname}
          canUpload={auth.scope.includes('activity:write')}
          csrf={getCsrfToken(context)}
          error={session.get('error') as string | undefined}
          uploadPreparation={preparation?.id === j.id ? preparation.state : undefined}
        />,
      )
    },
    async download({ get, params, request }) {
      const auth = await identity(get(Session)),
        j = auth ? await job(params.id, auth.id) : undefined
      if (!j) return new Response('Not found', { status: 404 })
      return serveDownload(j, request)
    },
    async photos({ get, params }) {
      const auth = await identity(get(Session)),
        j = auth ? await job(params.id, auth.id) : undefined
      if (!auth || !j) return new Response('Not found', { status: 404 })
      return listPhotos(j)
    },
    async photo({ get, params }) {
      const auth = await identity(get(Session)),
        j = auth ? await job(params.id, auth.id) : undefined
      return j ? servePhoto(j, params.photo) : new Response('Not found', { status: 404 })
    },
    async backup({ get, params }) {
      const auth = await identity(get(Session)),
        j = auth ? await job(params.id, auth.id) : undefined
      if (!j) return new Response('Not found', { status: 404 })
      return serveBackup(j)
    },
    async originals({ get, params, request }) {
      const auth = await identity(get(Session))
      const j =
        auth && request.headers.get('X-Stitch-Page') === '1'
          ? await job(params.id, auth.id)
          : undefined
      return j ? originals(j) : new Response(null, { status: 404 })
    },
    async confirmRemoval({ get, params }) {
      const session = get(Session),
        auth = await identity(session),
        j = auth ? await job(params.id, auth.id) : undefined,
        target = routes.stitches.show.href({ id: params.id })
      if (!auth || !j) return new Response('Not found', { status: 404 })
      const removalFailure = (message: string, state: 'present' | 'unverified' = 'unverified') => {
        session.flash('uploadPreparation', { id: j.id, state })
        return fail(session, message, target)
      }
      if (
        !['ready', 'failed', 'duplicate'].includes(j.state) ||
        get(FormData).get('confirm') !== 'removed'
      )
        return removalFailure('Confirm you deleted the selected originals in Strava.')
      try {
        for (const r of j.merge.records) {
          try {
            await strava.activity(auth.id, r.activity.id)
            track('originals_present', 'preview')
            return removalFailure(
              `${r.activity.name} is still on Strava. No upload was started.`,
              'present',
            )
          } catch (error) {
            if (!(error instanceof strava.StravaError && error.status === 404)) throw error
          }
        }
        track('originals_removed', 'preview')
        const saved = await patchJob(j.id, j.owner, { removalConfirmed: true }, j.state)
        if (!saved) return fail(session, 'This preview changed. Review its latest status.', target)
        return redirect(target, 303)
      } catch (error) {
        track('originals_check_failed', 'preview')
        return removalFailure(problem(error))
      }
    },
    async upload({ get, params, request }) {
      const session = get(Session),
        auth = await identity(session),
        j = auth ? await job(params.id, auth.id) : undefined,
        target = routes.stitches.show.href({ id: params.id })
      if (!auth || !j) return new Response('Not found', { status: 404 })
      // Both submission paths share the same validation, checks and atomic claim.
      const inline = request.headers.get('Accept') === 'application/json'
      function respond(current: JobMetadata, message?: string, preparation?: Preparation) {
        if (inline) return Response.json(uploadResult(current, message, preparation))
        if (preparation) session.flash('uploadPreparation', { id: current.id, state: preparation })
        return message ? fail(session, message, target) : redirect(target, 303)
      }
      const changed = async () => {
        const latest = await job(params.id, auth.id)
        if (!latest) return new Response('Not found', { status: 404 })
        return respond(latest, latest.error || 'This preview changed. Review its latest status.')
      }
      return submitUpload(auth, j, get(FormData), respond, changed)
    },
    async status({ get, params }) {
      const session = get(Session),
        auth = await identity(session),
        j = auth ? await job(params.id, auth.id) : undefined
      if (!auth || !j) return new Response('Not found', { status: 404 })
      return uploadStatus(j)
    },
  },
})
