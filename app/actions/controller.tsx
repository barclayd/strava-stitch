import { t } from '../i18n/translate.ts'
import type { ExamplePreview } from './public/example-flow.tsx'
import type { GuideTopic } from '../guide-topics.ts'
import type { Action } from 'remix/router'
import { createController } from 'remix/router'
import { SuperHeaders } from 'remix/headers'

import { routes } from '../routes.ts'
import { HomePage } from './home-page.tsx'
import { Session } from 'remix/session'
import { getCsrfToken } from 'remix/middleware/csrf'
import { account, jobs } from '../data/store.ts'
import { listActivities } from '../data/strava.ts'
import { downloadFile } from './stitches/export.ts'
import { sampleFor } from './sport-examples.ts'
import { activitySummary } from './stitches/summary.ts'
import type { ActivitySummary } from './public/format.ts'
import { examplePreview } from './example.ts'
import { ExamplePage } from './example-page.tsx'
import { AppPrivacyPage, SupportPage } from './support-pages.tsx'
import { TermsPage } from './terms-page.tsx'
import { PrivacyPage } from './privacy-page.tsx'
import { AgentsPage, FilesPage } from './agents/pages.tsx'
import { VideoPage } from './video-page.tsx'
import { GuidePage } from './guide-page.tsx'
import { TopicGuidePage } from './topic-guide-page.tsx'
import { pageSeo } from '../seo.ts'
import { track } from '../data/analytics.ts'
import { analyticsOptedOut, analyticsOptOutCookie } from '../analytics.ts'

async function guideFirstname(session: Session) {
  const id = session.get('athleteId')
  return typeof id === 'number' ? (await account(id))?.firstname : undefined
}

function guideAction(topic: GuideTopic): Action<(typeof routes)[GuideTopic]> {
  return async (context) => {
    const session = context.get(Session)
    return context.render(
      <TopicGuidePage
        topic={topic}
        firstname={await guideFirstname(session)}
        csrf={getCsrfToken(context)}
        seo={pageSeo(topic, context.url, typeof session.get('athleteId') === 'number')}
      />,
    )
  }
}

// Only synthetic fixtures use translated names. Strava activities are always verbatim.
function localExample(preview: ExamplePreview): ExamplePreview {
  const activities = preview.activities.map((a) => ({
    ...a,
    name: t(a.name),
    description: t(a.description),
  }))
  const sample = preview.sample
  return {
    ...preview,
    activities,
    title: activities
      .map((a) => a.name)
      .join(' + ')
      .slice(0, 100),
    description: activities
      .map((a) => a.description)
      .filter(Boolean)
      .join('\n'),
    sample: sample && { ...sample, heading: t(sample.heading), intro: t(sample.intro) },
  }
}
export default createController(routes, {
  actions: {
    async activityPage(context) {
      const { get, url, request } = context
      const id = get(Session).get('athleteId'),
        page = Number(url.searchParams.get('page')),
        date = url.searchParams.get('date')
      if (
        typeof id !== 'number' ||
        !(await account(id)) ||
        request.headers.get('X-Stitch-Page') !== getCsrfToken(context)
      )
        return new Response(null, { status: 403 })
      if (!Number.isInteger(page) || page < 1 || page > 9999)
        return new Response(null, { status: 400 })
      try {
        const items = await listActivities(id, page, date)
        return Response.json(
          {
            activities: items.map(activitySummary).filter((a) => !date || a.start.startsWith(date)),
            hasMore: items.length === 30 && page < 9999,
          },
          { headers: { 'Cache-Control': 'private, no-store' } },
        )
      } catch (error) {
        return new Response(null, { status: error instanceof RangeError ? 400 : 502 })
      }
    },
    async home(context) {
      const session = context.get(Session),
        id = session.get('athleteId'),
        auth = typeof id === 'number' ? await account(id) : undefined
      const page = Math.floor(
        Math.min(9999, Math.max(1, Number(context.url.searchParams.get('page')) || 1)),
      )
      let error = session.get('error') as string | undefined,
        hasMore = false,
        activities: ActivitySummary[] = []
      if (auth) {
        try {
          const results = await listActivities(auth.id, page)
          hasMore = results.length === 30 && page < 9999
          activities = results.map(activitySummary)
        } catch (e) {
          track('activity_list_failed', 'workspace')
          error = e instanceof Error ? e.message : 'Could not load your activities.'
        }
      }
      return context.render(
        <HomePage
          seo={pageSeo('home', context.url, typeof id === 'number' || !!error)}
          activities={activities}
          example={!auth ? localExample(examplePreview) : undefined}
          csrf={getCsrfToken(context)}
          firstname={auth?.firstname}
          error={error}
          page={page}
          hasMore={hasMore}
          recent={
            auth
              ? (await jobs(auth.id)).map((j) => ({ id: j.id, title: j.title, state: j.state }))
              : []
          }
        />,
      )
    },
    async terms(context) {
      const session = context.get(Session)
      return context.render(
        <TermsPage
          firstname={await guideFirstname(session)}
          csrf={getCsrfToken(context)}
          seo={pageSeo('terms', context.url, typeof session.get('athleteId') === 'number')}
        />,
      )
    },
    async support(context) {
      const session = context.get(Session)
      return context.render(
        <SupportPage
          firstname={await guideFirstname(session)}
          csrf={getCsrfToken(context)}
          seo={pageSeo('support', context.url, typeof session.get('athleteId') === 'number')}
        />,
      )
    },
    async appPrivacy(context) {
      const session = context.get(Session)
      return context.render(
        <AppPrivacyPage
          firstname={await guideFirstname(session)}
          csrf={getCsrfToken(context)}
          seo={pageSeo('appPrivacy', context.url, typeof session.get('athleteId') === 'number')}
        />,
      )
    },
    async privacy(context) {
      const id = context.get(Session).get('athleteId')
      return context.render(
        <PrivacyPage
          seo={pageSeo('privacy', context.url, typeof id === 'number')}
          csrf={getCsrfToken(context)}
          analyticsOptOut={analyticsOptedOut(context.request.headers.get('Cookie'))}
          firstname={typeof id === 'number' ? (await account(id))?.firstname : undefined}
        />,
      )
    },
    analyticsPreference({ get, url }) {
      const preference = get(FormData).get('analytics')
      if (preference !== 'exclude' && preference !== 'include')
        return new Response('Choose whether to exclude this browser from interaction counts.', {
          status: 400,
        })
      const headers = new SuperHeaders({
        Location: routes.privacy.href() + '#analytics',
        setCookie: {
          name: analyticsOptOutCookie,
          value: preference === 'exclude' ? '1' : '',
          path: '/',
          sameSite: 'Lax',
          secure: url.protocol === 'https:',
          maxAge: preference === 'exclude' ? 31536000 : 0,
        },
      })
      return new Response(null, { status: 303, headers })
    },
    async agents(context) {
      const session = context.get(Session)
      return context.render(
        <AgentsPage
          firstname={await guideFirstname(session)}
          csrf={getCsrfToken(context)}
          seo={pageSeo('agents', context.url, typeof session.get('athleteId') === 'number')}
        />,
      )
    },
    async files(context) {
      const session = context.get(Session)
      return context.render(
        <FilesPage
          firstname={await guideFirstname(session)}
          csrf={getCsrfToken(context)}
          seo={pageSeo('files', context.url, typeof session.get('athleteId') === 'number')}
        />,
      )
    },
    async video(context) {
      const session = context.get(Session)
      return context.render(
        <VideoPage
          firstname={await guideFirstname(session)}
          csrf={getCsrfToken(context)}
          seo={pageSeo('video', context.url, typeof session.get('athleteId') === 'number')}
        />,
      )
    },
    async guide(context) {
      return context.render(
        <GuidePage
          firstname={await guideFirstname(context.get(Session))}
          csrf={getCsrfToken(context)}
          seo={pageSeo(
            'guide',
            context.url,
            typeof context.get(Session).get('athleteId') === 'number',
          )}
        />,
      )
    },
    duplicateGuide: guideAction('duplicateGuide'),
    indoorGuide: guideAction('indoorGuide'),
    runGuide: guideAction('runGuide'),
    rideGuide: guideAction('rideGuide'),
    garminGuide: guideAction('garminGuide'),
    batteryGuide: guideAction('batteryGuide'),
    appleGuide: guideAction('appleGuide'),
    heartGuide: guideAction('heartGuide'),
    fitGuide: guideAction('fitGuide'),
    stopGuide: guideAction('stopGuide'),
    compareGuide: guideAction('compareGuide'),
    demo(context) {
      const sample = sampleFor(context.url.searchParams)
      if (!sample) return new Response('Example not found', { status: 404 })
      return context.render(
        <ExamplePage example={localExample(sample.preview)} csrf={getCsrfToken(context)} />,
      )
    },
    demoDownload(context) {
      const sample = sampleFor(context.url.searchParams)
      if (!sample) return new Response('Example not found', { status: 404 })
      const { data, contentType, format } = downloadFile(
        sample.result.records,
        sample.preview.title,
      )
      track('example_downloaded', 'example')
      return new Response(data, {
        headers: {
          'Content-Type': contentType,
          'Content-Disposition': 'attachment; filename="stitch-example.' + format + '"',
        },
      })
    },
  },
})
