import { t, link, localeTag } from '../i18n/translate.ts'
import type { Handle, RemixNode } from 'remix/component'
import { routes } from '../routes.ts'
import { guideAuthor, type PageSeo } from '../seo.ts'
import { guideTopics, guideTopicKeys, type GuideTopic } from '../guide-topics.ts'
import { Shell } from './shell.tsx'
import { GuideActions, GuideExample, guideSample } from './guide-actions.tsx'

const relatedTopics: Record<GuideTopic, GuideTopic[]> = {
  stopGuide: ['runGuide', 'rideGuide', 'appleGuide'],
  appleGuide: ['stopGuide', 'runGuide', 'heartGuide'],
  batteryGuide: ['garminGuide', 'rideGuide', 'stopGuide'],
  garminGuide: ['batteryGuide', 'fitGuide', 'heartGuide'],
  rideGuide: ['batteryGuide', 'garminGuide', 'heartGuide'],
  runGuide: ['stopGuide', 'appleGuide', 'heartGuide'],
  indoorGuide: ['heartGuide', 'fitGuide', 'duplicateGuide'],
  duplicateGuide: ['compareGuide', 'fitGuide', 'stopGuide'],
  fitGuide: ['garminGuide', 'heartGuide', 'compareGuide'],
  heartGuide: ['fitGuide', 'indoorGuide', 'garminGuide'],
  compareGuide: ['fitGuide', 'duplicateGuide', 'heartGuide'],
}

type Props = {
  csrf: string
  firstname?: string
  seo: PageSeo
  topic?: GuideTopic
  label?: string
  heading: string
  intro: string
  updated: string
  sections: { id: string; title: string }[]
  children: RemixNode
}

// Count the server-rendered article copy, excluding navigation, promotions and image markup.
function words(node: RemixNode): number {
  if (Array.isArray(node)) return node.reduce<number>((sum, child) => sum + words(child), 0)
  if (node && typeof node === 'object') return words(node.props.children)
  if (typeof node === 'string') return node.match(/\S+/g)?.length ?? 0
  return typeof node === 'number' ? 1 : 0
}

export function GuideArticle(handle: Handle<Props>) {
  return () => {
    const { csrf, firstname, seo, topic, label, updated, heading, intro, sections, children } =
      handle.props
    const minutes = Math.max(1, Math.ceil(words([t(intro), children]) / 220))
    const sample = guideSample(topic)
    const related = topic ? 'related-guides' : 'more-guides'
    const contents = (
      <ol>
        {sections.map(({ id, title }) => (
          <li key={id}>
            <a href={'#' + id}>{t(title)}</a>
          </li>
        ))}
      </ol>
    )
    return (
      <Shell csrf={csrf} firstname={firstname} seo={seo} analyticsPage={topic ?? 'guide'}>
        <main id="main" class="guide-page guide-reader">
          <article class="guide-article">
            <div class="reading-progress" aria-hidden="true" />
            <div class="guide-meta">
              <nav class="breadcrumbs" aria-label={t('Breadcrumb')}>
                <a href={link(routes.home.href())}>Stitch</a>
                <span aria-hidden="true">/</span>
                {label ? (
                  <>
                    <a href={link(routes.guide.href())}>{t('Merge Strava activities')}</a>
                    <span aria-hidden="true">/</span>
                    <span aria-current="page">{t(label)}</span>
                  </>
                ) : (
                  <span aria-current="page">{t('Merge Strava activities')}</span>
                )}
              </nav>
              <span>
                {t('Updated')}{' '}
                <time dateTime={updated}>
                  {new Date(updated).toLocaleDateString(localeTag(), {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                    timeZone: 'UTC',
                  })}
                </time>
              </span>
            </div>
            <header class="guide-heading">
              <div>
                <h1>{t(heading)}</h1>
                <p class="guide-deck">{t(intro)}</p>
                <p class="article-byline">
                  <span>
                    {t('By')} <strong>{guideAuthor}</strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {minutes} {t('min read')}
                  </span>
                </p>
              </div>
              <GuideExample sample={sample} />
            </header>
            <details class="guide-jump">
              <summary>{t('In this guide')}</summary>
              <nav aria-label={t('On this page')}>{contents}</nav>
            </details>
            <div class="article-layout">
              <nav class="article-toc" aria-label={t('On this page')}>
                <strong>{t('In this guide')}</strong>
                {contents}
              </nav>
              <div class="article-body">{children}</div>
            </div>
          </article>
          <GuideActions csrf={csrf} firstname={firstname} sample={sample} />
          <nav class="guide-related" id={related} aria-labelledby="related-title">
            <h2 id="related-title">
              {topic ? t('Related guides') : t('Guides for your activity')}
            </h2>
            <ul>
              {topic && (
                <li>
                  <a
                    href={link(routes.guide.href())}
                    data-funnel="guide_click"
                    data-funnel-placement="guide"
                  >
                    {t('How to merge Strava activities')}
                  </a>
                </li>
              )}
              {(topic ? relatedTopics[topic] : guideTopicKeys).map((key) => (
                <li key={key}>
                  <a
                    href={link(routes[key].href())}
                    data-funnel="guide_click"
                    data-funnel-placement="guide"
                  >
                    {t(guideTopics[key].heading)}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </main>
      </Shell>
    )
  }
}
