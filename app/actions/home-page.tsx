import { t, link } from '../i18n/translate.ts'
import type { Handle } from 'remix/component'
import { Shell, Alert } from '../ui/shell.tsx'
import { Workspace } from './public/workspace.tsx'
import type { ActivitySummary } from './public/format.ts'
import { RecentStitch } from '../ui/public/recent-stitch.tsx'
import { routes } from '../routes.ts'
import { StravaConnect } from '../ui/strava.tsx'
import type { PageSeo } from '../seo.ts'
import { ExampleFlow, type ExamplePreview } from './public/example-flow.tsx'
import { InlineVideo } from './public/inline-video.tsx'

export function HomePage(
  handle: Handle<{
    activities: ActivitySummary[]
    example?: ExamplePreview
    firstname?: string
    csrf: string
    error?: string
    page: number
    hasMore: boolean
    recent: { id: string; title: string; state: string }[]
    seo: PageSeo
  }>,
) {
  return () => {
    const p = handle.props
    return (
      <Shell
        csrf={p.csrf}
        firstname={p.firstname}
        seo={p.seo}
        clientFeatures={p.example ? 'example' : 'workspace'}
        analyticsPage={p.firstname ? 'workspace' : 'home'}
      >
        <main id="main" class="main-content">
          <div class="intro">
            <h1>
              {t('Combine your')}
              <br />
              <span class="together-word">{t('Strava activities in seconds')}</span>
            </h1>
            <p>
              {t(
                'A split run. A paused ride. An accidental finish. Stitch activities of the same sport into one merged Strava activity.',
              )}{' '}
              <strong>{t('Free to use, always.')}</strong>{' '}
              {t('Privacy first, from preview to upload.')}
            </p>
          </div>
          <Alert message={p.error} />
          {p.example ? (
            <ExampleFlow example={p.example} csrf={p.csrf} initialStep={0} />
          ) : (
            <>
              <div class="flow-header">
                <ol class="steps" aria-label={t('Stitching progress')}>
                  <li class="current">
                    <span>1</span> {t('Choose activities')}
                  </li>
                  <li>
                    <span>2</span> {t('Review the join')}
                  </li>
                  <li>
                    <span>3</span> {t('Bring it together')}
                  </li>
                </ol>
              </div>
              <Workspace
                activities={p.activities}
                csrf={p.csrf}
                connected={!!p.firstname}
                page={p.page}
                hasMore={p.hasMore}
              />
            </>
          )}
          {!p.firstname && (
            <section class="connect-section" id="connect" aria-labelledby="connect-heading">
              <div class="connect-copy">
                <h2 id="connect-heading">{t('Ready for your own activities?')}</h2>
                <p class="connect-description">
                  {t(
                    'Connect Strava to stitch your own runs, rides, swims and more. Choose activities of the same sport and preview the join.',
                  )}
                </p>
                <p class="connect-reassurance">
                  {t(
                    'Privacy first. Only you see your previews in Stitch. Nothing uploads until you confirm. Stitch never deletes your originals.',
                  )}
                </p>
              </div>
              <div class="connect-action">
                <form data-rmx-document method="post" action={routes.auth.connect.href()}>
                  <input type="hidden" name="_csrf" value={p.csrf} />
                  <StravaConnect source="home" />
                </form>
                <p>{t('Free to use, always.')}</p>
              </div>
              <p class="connect-availability">
                {t(
                  'Try the example above without an account, or connect Strava to use your own activities.',
                )}
              </p>
            </section>
          )}
          {p.recent.length > 0 && (
            <section class="recent-stitches">
              <h2>{t('Pick up where you left off')}</h2>
              {p.recent.map((j) => (
                <a key={j.id} href={routes.stitches.show.href({ id: j.id })}>
                  <span>{j.title}</span>
                  <span>
                    {j.state === 'complete'
                      ? t('Uploaded')
                      : j.state === 'ready'
                        ? t('Ready to review')
                        : t('Continue')}{' '}
                    →
                  </span>
                </a>
              ))}
            </section>
          )}
          <section class="how-it-works" id="how-it-works">
            <div>
              <h2>
                {t('How to combine')}
                <br />
                {t('Strava activities into one')}
              </h2>
              <p>{t('Watch two recordings become one 26.5 km ride.')}</p>
              <InlineVideo />
            </div>
            <ol role="list">
              <li>
                <div>
                  <h3>{t('Choose your activities')}</h3>
                  <p>
                    {t(
                      'Already on Strava? Connect with Strava and choose two to eight consecutive activities of the same sport. Preview the merge on your phone without exporting files or installing an app.',
                    )}
                  </p>
                </div>
              </li>
              <li>
                <div>
                  <h3>{t('Give the join a look')}</h3>
                  <p>
                    {t(
                      'Review the route, the timing, and the gaps. Original times stay intact; missing movement is never invented.',
                    )}
                  </p>
                </div>
              </li>
              <li>
                <div>
                  <h3>{t('Upload to Strava or download')}</h3>
                  <p>
                    {t(
                      'Want one activity on Strava? Follow the prompts to back up your originals, delete them in Strava, then confirm the upload in Stitch. Or keep the originals and download the merged GPX or FIT file.',
                    )}
                  </p>
                </div>
              </li>
            </ol>
          </section>
          <section class="home-guide" aria-labelledby="home-guide-heading">
            <div>
              <h2 id="home-guide-heading">{t('A few things to know.')}</h2>
              <p>
                {t(
                  'Learn how to merge Strava activities, what happens to pauses and sensor data, and how to handle duplicate uploads.',
                )}
              </p>
              <a
                data-rmx-document
                class="inline-link"
                href={link(routes.guide.href())}
                data-funnel="guide_click"
                data-funnel-placement="home"
              >
                {t('Read the guide to merging activities')} <span aria-hidden="true">→</span>
              </a>
              <nav class="home-guide-links" aria-label={t('Find a guide for your activity')}>
                <a
                  data-rmx-document
                  class="inline-link"
                  href={link(routes.runGuide.href())}
                  data-funnel="guide_click"
                  data-funnel-placement="home"
                >
                  {t('Fix an accidentally stopped run')} <span aria-hidden="true">→</span>
                </a>
                <a
                  data-rmx-document
                  class="inline-link"
                  href={link(routes.rideGuide.href())}
                  data-funnel="guide_click"
                  data-funnel-placement="home"
                >
                  {t('Combine a split ride')} <span aria-hidden="true">→</span>
                </a>
                <a
                  data-rmx-document
                  class="inline-link"
                  href={link(routes.duplicateGuide.href())}
                  data-funnel="guide_click"
                  data-funnel-placement="home"
                >
                  {t('Resolve a Strava duplicate upload')} <span aria-hidden="true">→</span>
                </a>
              </nav>
            </div>
            <div class="home-questions">
              <details>
                <summary>{t('How does Stitch protect my privacy?')}</summary>
                <p>
                  {t(
                    'Privacy comes first. Your activities and previews are visible only to your connected account in Stitch. Previews expire after 24 hours, and you can remove your connection and previews whenever you like.',
                  )}
                </p>
                <p>
                  {t(
                    'We count interactions without activity data or identifiers that track you between visits. Uploads happen only after you confirm and use your Strava account’s default visibility.',
                  )}{' '}
                  <a href={link(routes.privacy.href())}>{t('Read how we handle your data.')}</a>
                </p>
              </details>
              <details>
                <summary>{t('Does Stitch support all Strava activity types?')}</summary>
                <p>
                  {t(
                    'Yes. Stitch supports all Strava sport types, including runs, rides, swims, walks, hikes, e-bike rides, and indoor workouts.',
                  )}
                </p>
                <p>
                  {t(
                    'Choose two to eight recorded activities of the same sport per stitch. Run and Trail Run, for example, are separate types. GPS is optional, but recorded timestamps are required. Manual entries and activities without a recorded timeline cannot be stitched.',
                  )}
                </p>
              </details>
              <details>
                <summary>{t('Can I combine activities inside Strava?')}</summary>
                <p>
                  {t(
                    'Strava has no built-in merge feature. Stitch combines the data from your selected activities into a GPX or FIT file that you can download or upload after reviewing it.',
                  )}
                </p>
              </details>
              <details>
                <summary>{t('Will Stitch delete my original activities?')}</summary>
                <p>
                  {t(
                    'No. You can preview your merge and download the file without changing anything on Strava.',
                  )}
                </p>
                <p>
                  {t('To replace the originals, choose')} <strong>{t('Continue to upload')}</strong>{' '}
                  {t(
                    'from your preview. Nothing uploads yet. Save your files and photos, then delete the originals yourself in Strava.',
                  )}
                </p>
                <p>
                  {t('Return to Stitch, confirm you’ve deleted them and choose')}{' '}
                  <strong>{t('Verify and upload to Strava')}</strong>
                  {t(
                    '. Stitch checks that the originals are gone before uploading your merged activity.',
                  )}
                </p>
                <p>
                  {t(
                    'You can restore deleted activities in Strava for 30 days. Kudos and comments won’t transfer.',
                  )}
                </p>
              </details>
              <details>
                <summary>{t('Can I join activities with a pause between them?')}</summary>
                <p>
                  {t(
                    'Yes. Stitch preserves the original timestamps and leaves gaps unconnected. Overlapping activities are rejected, and missing movement is never invented.',
                  )}
                </p>
              </details>
              <details>
                <summary>{t('Can an AI assistant help merge my Strava activities?')}</summary>
                <p>
                  {t('Yes.')}{' '}
                  <a data-rmx-document href={link(routes.agents.href())}>
                    {t('Ask an assistant to plan the merge')}
                  </a>
                  {t(', then select and review the recordings yourself in Stitch. You can also')}{' '}
                  <a data-rmx-document href={link(routes.files.href())}>
                    {t('merge GPX files on your device')}
                  </a>{' '}
                  {t('without sending them to a chat.')}
                </p>
              </details>
              <details>
                <summary>{t('Is it free?')}</summary>
                <p>
                  {t(
                    'Yes. Previewing, downloading, and uploading through Stitch are all free to use, always. Try the illustrative example without connecting your account.',
                  )}
                </p>
              </details>
            </div>
          </section>
        </main>
        <RecentStitch source={routes.community.recent.href()} />
      </Shell>
    )
  }
}
