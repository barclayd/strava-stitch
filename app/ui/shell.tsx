import { translatedError } from '../i18n/errors.ts'
import { LanguagePicker, LanguageSuggestion } from './language.tsx'
import { t, link } from '../i18n/translate.ts'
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
    <a
      data-rmx-document
      class="brand"
      href={link(routes.home.href())}
      aria-label={t('Stitch home')}
    >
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
    <a data-rmx-document class="back-link" href={link(routes.home.href())}>
      ← {handle.props.firstname ? t('Your Activities') : t('Back to Stitch')}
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
        {t('Skip to content')}
      </a>
      <header class="site-header">
        <Brand />
        <nav aria-label={t('Main navigation')}>
          {/* A full navigation applies the homepage's video frame policy. */}
          <a data-rmx-document class="nav-link" href={link(routes.home.href() + '#how-it-works')}>
            {t('How it works')}
          </a>
          <a
            data-rmx-document
            class="nav-link"
            href={link(routes.guide.href())}
            data-funnel="guide_click"
            data-funnel-placement="header"
          >
            {t('Guide')}
          </a>
          <LanguagePicker />
          {handle.props.firstname ? (
            <>
              {handle.props.analyticsPage &&
                ['guide', 'video', 'agents', 'files', ...guideTopicKeys].includes(
                  handle.props.analyticsPage,
                ) && (
                  <a
                    data-rmx-document
                    class="nav-link"
                    href={link(routes.home.href())}
                    data-funnel="stitch_click"
                    data-funnel-placement="header"
                  >
                    {t('Your Activities')}
                  </a>
                )}
              <span class="account">
                <span class="avatar">{handle.props.firstname[0]}</span>
                <span class="account-name">{handle.props.firstname}</span>
              </span>
              <form data-rmx-document method="post" action={routes.auth.logout.href()}>
                <input type="hidden" name="_csrf" value={handle.props.csrf} />
                <button class="text-button" type="submit">
                  {t('Sign out')}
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
      <LanguageSuggestion />
      {handle.props.children}
      <footer class="site-footer">
        <span class="footer-brand">
          stitch<span>{t('Every part, together. Privacy first.')}</span>
        </span>
        <a href="https://www.strava.com" target="_blank" rel="noreferrer" class="strava-credit">
          <img src="/strava-powered-by.svg" alt={t('Powered by Strava')} width="132" />
        </a>
        <nav aria-label={t('Footer')}>
          <a href={link(routes.privacy.href())}>{t('Privacy & your data')}</a>
          <a href={link(routes.terms.href())}>{t('Terms of service')}</a>
          <a
            data-rmx-document
            href={link(routes.guide.href())}
            data-funnel="guide_click"
            data-funnel-placement="footer"
          >
            {t('How to merge activities')}
          </a>
          <a data-rmx-document href={link(routes.agents.href())}>
            {t('AI assistants')}
          </a>
          <span class="footer-support">
            <a href={link(routes.support.href())}>{t('Support')}</a>
            <small>© {new Date().getUTCFullYear()} Barksoft Ltd</small>
          </span>
        </nav>
      </footer>
      <aside class="free-forever-ribbon" aria-label={t('Free activity merging')}>
        <div class="free-forever-ribbon-band">
          <p>
            {t('Free merging. Forever.')}
            <span>{t('Merge in seconds')}</span>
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
        {translatedError(handle.props.message)}
      </div>
    ) : null
}
