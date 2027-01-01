import { t, link } from '../i18n/translate.ts'
import type { Handle } from 'remix/component'
import { mergeVideo } from '../merge-video.ts'
import { routes } from '../routes.ts'
import type { PageSeo } from '../seo.ts'
import { Shell } from '../ui/shell.tsx'

export function VideoPage(handle: Handle<{ csrf: string; seo: PageSeo; firstname?: string }>) {
  return () => (
    <Shell {...handle.props} analyticsPage="video">
      <main id="main" class="guide-page">
        <nav class="breadcrumbs" aria-label={t('Breadcrumb')}>
          <a href={link(routes.home.href())}>Stitch</a>
          <span aria-hidden="true">/</span>
          <a href={link(routes.guide.href())}>{t('Merge Strava activities')}</a>
          <span aria-hidden="true">/</span>
          <span>{t('Video')}</span>
        </nav>
        <article class="video-guide">
          <header>
            <p class="video-label">
              <svg
                width="16"
                height="16"
                viewBox="0 0 16 16"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M3 2.7a1 1 0 0 1 1.5-.87l9.2 5.3a1 1 0 0 1 0 1.74l-9.2 5.3A1 1 0 0 1 3 13.3Z" />
              </svg>
              {t('Video guide')} <span aria-hidden="true">·</span>{' '}
              <time dateTime={mergeVideo.duration}>1:02</time>
            </p>
            <h1>{t(mergeVideo.title)}</h1>
            <p class="guide-deck">
              {t(
                'Hit finish instead of pause? Watch how to check the gap between two recordings and upload a single 26.5 km ride to Strava.',
              )}
            </p>
          </header>
          <div class="video-media">
            <iframe
              id="video"
              title={t(mergeVideo.title)}
              src={mergeVideo.embed}
              referrerpolicy="strict-origin-when-cross-origin"
              allow="encrypted-media; picture-in-picture"
              allowFullScreen
            />
            <div class="video-caption">
              <a class="inline-link" href={mergeVideo.url}>
                {t('Watch on YouTube')} <span aria-hidden="true">↗</span>
              </a>
              <details id="transcript">
                <summary>{t('Read transcript')}</summary>
                <p>{t('Choose a timestamp to watch that part on YouTube.')}</p>
                <ol>
                  {mergeVideo.chapters.map(({ start, heading, text }) => (
                    <li key={start} id={`chapter-${start}`}>
                      <a
                        href={`${mergeVideo.url}&t=${start}s`}
                        aria-label={t('Watch “{0}” at {1} seconds on YouTube', t(heading), start)}
                      >
                        0:{String(start).padStart(2, '0')}
                      </a>
                      <div>
                        <h2>{t(heading)}</h2>
                        <p>{t(text)}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              </details>
            </div>
          </div>
          <div class="video-next">
            <a
              class="button button-dark"
              href={link(routes.demo.href())}
              data-funnel="example_click"
              data-funnel-placement="video"
            >
              {t('Try the sample ride')} <span aria-hidden="true">→</span>
            </a>
            <a
              class="inline-link"
              href={link(routes.guide.href())}
              data-funnel="guide_click"
              data-funnel-placement="video"
            >
              {t('Read the step-by-step guide')}
            </a>
          </div>
        </article>
      </main>
    </Shell>
  )
}
