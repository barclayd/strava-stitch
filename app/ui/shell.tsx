import { stitchMark, stitchViewBox } from '../brand.ts'
import { guideTopicKeys } from '../guide-topics.ts'
import type { Handle, RemixNode } from 'remix/component'
import { routes } from '../routes.ts'
import { Document } from '../actions/document.tsx'
import { StravaConnect } from './strava.tsx'
import type { PageSeo } from '../seo.ts'
import type { ClientFeatures } from '../assets.ts'
import type { AnalyticsPage } from '../analytics.ts'

export function Brand() {
  return () => (
    <a data-rmx-document class="brand" href={routes.home.href()} aria-label="Stitch home">
      <svg width="28" height="32" viewBox={stitchViewBox} aria-hidden="true">
        {stitchMark.map(({ d, fill }) => (
          <path d={d} fill={fill} />
        ))}
      </svg>
      <span>stitch</span>
    </a>
  )
}

export function BackToStitch(handle: Handle<{ firstname?: string }>) {
  return () => (
    <a data-rmx-document class="back-link" href={routes.home.href()}>
      ← {handle.props.firstname ? 'Your Activities' : 'Back to Stitch'}
    </a>
  )
}

export function Shell(
  handle: Handle<{
    children?: RemixNode
    firstname?: string
    csrf: string
    title?: string
    seo?: PageSeo
    clientFeatures?: ClientFeatures
    analyticsPage?: AnalyticsPage
  }>,
) {
  return () => (
    <Document
      title={handle.props.title ?? 'Stitch'}
      seo={handle.props.seo}
      clientFeatures={handle.props.clientFeatures}
      analyticsPage={handle.props.analyticsPage}
    >
      <a class="skip" href="#main">
        Skip to content
      </a>
      <header class="site-header">
        <Brand />
        <nav aria-label="Main navigation">
          {/* A full navigation applies the homepage's video frame policy. */}
          <a data-rmx-document class="nav-link" href={routes.home.href() + '#how-it-works'}>
            How it works
          </a>
          <a
            data-rmx-document
            class="nav-link"
            href={routes.guide.href()}
            data-funnel="guide_click"
            data-funnel-placement="header"
          >
            Guide
          </a>
          {handle.props.firstname ? (
            <>
              {handle.props.analyticsPage &&
                ['guide', 'video', 'agents', 'files', ...guideTopicKeys].includes(
                  handle.props.analyticsPage,
                ) && (
                  <a
                    data-rmx-document
                    class="nav-link"
                    href={routes.home.href()}
                    data-funnel="stitch_click"
                    data-funnel-placement="header"
                  >
                    Your Activities
                  </a>
                )}
              <span class="account">
                <span class="avatar">{handle.props.firstname[0]}</span>
                <span class="account-name">{handle.props.firstname}</span>
              </span>
              <form data-rmx-document method="post" action={routes.auth.logout.href()}>
                <input type="hidden" name="_csrf" value={handle.props.csrf} />
                <button class="text-button" type="submit">
                  Sign out
                </button>
              </form>
            </>
          ) : (
            <form data-rmx-document method="post" action={routes.auth.connect.href()}>
              <input type="hidden" name="_csrf" value={handle.props.csrf} />
              <StravaConnect source="header" />
            </form>
          )}
        </nav>
      </header>
      {handle.props.children}
      <footer class="site-footer">
        <span class="footer-brand">
          stitch<span>Every part, together. Privacy first.</span>
        </span>
        <a href="https://www.strava.com" target="_blank" rel="noreferrer" class="strava-credit">
          <img src="/strava-powered-by.svg" alt="Powered by Strava" width="132" />
        </a>
        <nav aria-label="Footer">
          <a href={routes.privacy.href()}>Privacy & your data</a>
          <a href={routes.terms.href()}>Terms of service</a>
          <a
            data-rmx-document
            href={routes.guide.href()}
            data-funnel="guide_click"
            data-funnel-placement="footer"
          >
            How to merge activities
          </a>
          <a data-rmx-document href={routes.agents.href()}>
            AI assistants
          </a>
          <span class="footer-support">
            <a href={routes.support.href()}>Support</a>
            <small>© {new Date().getUTCFullYear()} Barksoft Ltd</small>
          </span>
        </nav>
      </footer>
      <aside class="free-forever-ribbon" aria-label="Free activity merging">
        <div class="free-forever-ribbon-band">
          <p>
            Free merging. Forever.
            <span>Merge in seconds</span>
          </p>
        </div>
      </aside>
    </Document>
  )
}
export function Alert(handle: Handle<{ message?: string }>) {
  return () =>
    handle.props.message ? (
      <div class="alert" role="alert" data-nosnippet>
        {handle.props.message}
      </div>
    ) : null
}
