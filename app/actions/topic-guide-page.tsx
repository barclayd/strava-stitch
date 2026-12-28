import type { Handle } from 'remix/component'
import { Shell } from '../ui/shell.tsx'
import { routes } from '../routes.ts'
import type { PageSeo } from '../seo.ts'
import { guideTopics, guideTopicKeys, type GuideTopic } from '../guide-topics.ts'
import { guideSections } from './guide-sections.tsx'
import { GuideActions } from '../ui/guide-actions.tsx'
import type { ExampleSport } from './sport-examples.ts'

const examples: Partial<Record<GuideTopic, ExampleSport>> = {
  runGuide: 'run',
  stopGuide: 'run',
  appleGuide: 'run',
  rideGuide: 'ride',
  batteryGuide: 'ride',
  garminGuide: 'ride',
  indoorGuide: 'swim',
}

export function TopicGuidePage(
  handle: Handle<{ csrf: string; seo: PageSeo; topic: GuideTopic; firstname?: string }>,
) {
  return () => {
    const topic = guideTopics[handle.props.topic]
    const sport = examples[handle.props.topic]
    const exampleHref = routes.demo.href() + (sport ? '?sport=' + sport : '')
    const sections = guideSections[handle.props.topic]
    return (
      <Shell {...handle.props} analyticsPage={handle.props.topic}>
        <main id="main" class="guide-page">
          <nav class="breadcrumbs" aria-label="Breadcrumb">
            <a href={routes.home.href()}>Stitch</a>
            <span aria-hidden="true">/</span>
            <a href={routes.guide.href()}>Merge Strava activities</a>
            <span aria-hidden="true">/</span>
            <span>{topic.label}</span>
          </nav>
          <article>
            <header class="guide-heading">
              <h1>{topic.heading}</h1>
              <p class="guide-deck">{topic.intro}</p>
              <GuideActions
                exampleHref={exampleHref}
                csrf={handle.props.csrf}
                firstname={handle.props.firstname}
              />
              <p class="article-byline">
                By <a href={routes.support.href()}>Barksoft Ltd.</a>
                <span aria-hidden="true">·</span>Updated{' '}
                <time dateTime={topic.updated}>
                  {new Date(topic.updated + 'T00:00:00Z').toLocaleDateString('en-GB', {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                    timeZone: 'UTC',
                  })}
                </time>
              </p>
            </header>
            <div class="article-layout">
              <nav class="article-toc" aria-label="On this page">
                <strong>IN THIS GUIDE</strong>
                {sections.map((section) => (
                  <a key={section.id} href={'#' + section.id}>
                    {section.title}
                  </a>
                ))}
                <a href="#related-guides">Related guides</a>
              </nav>
              <div class="article-body">
                {sections.map((section) => (
                  <section key={section.id} id={section.id}>
                    <h2>{section.title}</h2>
                    {section.body}
                  </section>
                ))}
                <aside class="guide-cta">
                  <h2>Combine your Strava activities in seconds.</h2>
                  <p>
                    Connect Strava, choose activities of the same sport, and preview your stitch.
                    Free to use, always. Nothing uploads until you confirm.
                  </p>
                  <a
                    class="button button-dark"
                    href={routes.home.href()}
                    data-funnel="stitch_click"
                    data-funnel-placement="guide"
                  >
                    Combine your activities <span aria-hidden="true">→</span>
                  </a>
                  <a
                    class="inline-link"
                    href={exampleHref}
                    data-funnel="example_click"
                    data-funnel-placement="guide"
                  >
                    Explore the example without an account
                  </a>
                </aside>
                <section id="related-guides">
                  <h2>Related guides</h2>
                  <ul>
                    <li>
                      <a href={routes.guide.href()}>How to merge Strava activities</a>
                    </li>
                    {guideTopicKeys
                      .filter((key) => key !== handle.props.topic)
                      .map((key) => (
                        <li key={key}>
                          <a
                            href={routes[key].href()}
                            data-funnel="guide_click"
                            data-funnel-placement="guide"
                          >
                            {guideTopics[key].heading}
                          </a>
                        </li>
                      ))}
                  </ul>
                </section>
              </div>
            </div>
          </article>
        </main>
      </Shell>
    )
  }
}
