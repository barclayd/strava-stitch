import type { Handle } from 'remix/component'
import { Shell, Alert } from '../ui/shell.tsx'
import { Workspace } from './public/workspace.tsx'
import type { ActivitySummary } from './public/format.ts'
import { RecentStitch } from '../ui/public/recent-stitch.tsx'
import { routes } from '../routes.ts'
import { StravaConnect } from '../ui/strava.tsx'
import type { PageSeo } from '../seo.ts'
import { ExampleFlow, type ExamplePreview } from './public/example-flow.tsx'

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
              Combine your
              <br />
              <span class="together-word">Strava activities in seconds</span>
            </h1>
            <p>
              A split run. A paused ride. An accidental finish. Stitch activities of the same sport
              into one merged Strava activity. <strong>Free to use, always.</strong> Privacy first,
              from preview to upload.
            </p>
          </div>
          <Alert message={p.error} />
          {p.example ? (
            <ExampleFlow example={p.example} csrf={p.csrf} initialStep={0} />
          ) : (
            <>
              <div class="flow-header">
                <ol class="steps" aria-label="Stitching progress">
                  <li class="current">
                    <span>1</span> Choose activities
                  </li>
                  <li>
                    <span>2</span> Review the join
                  </li>
                  <li>
                    <span>3</span> Bring it together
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
                <h2 id="connect-heading">Ready for your own activities?</h2>
                <p class="connect-description">
                  Connect Strava to stitch your own runs, rides, swims and more. Choose activities
                  of the same sport and preview the join.
                </p>
                <p class="connect-reassurance">
                  Privacy first. Only you see your previews in Stitch. Nothing uploads until you
                  confirm. Stitch never deletes your originals.
                </p>
              </div>
              <div class="connect-action">
                <form data-rmx-document method="post" action={routes.auth.connect.href()}>
                  <input type="hidden" name="_csrf" value={p.csrf} />
                  <StravaConnect source="home" />
                </form>
                <p>Free to use, always.</p>
              </div>
              <p class="connect-availability">
                Try the example above without an account, or connect Strava to use your own
                activities.
              </p>
            </section>
          )}
          {p.recent.length > 0 && (
            <section class="recent-stitches">
              <h2>Pick up where you left off</h2>
              {p.recent.map((j) => (
                <a key={j.id} href={routes.stitches.show.href({ id: j.id })}>
                  <span>{j.title}</span>
                  <span>
                    {j.state === 'complete'
                      ? 'Uploaded'
                      : j.state === 'ready'
                        ? 'Ready to review'
                        : 'Continue'}{' '}
                    →
                  </span>
                </a>
              ))}
            </section>
          )}
          <section class="how-it-works" id="how-it-works">
            <div>
              <h2>
                How to combine
                <br />
                Strava activities into one
              </h2>
              <p>
                From separate activities to one continuous story, with you in control of every step.{' '}
                <a
                  data-rmx-document
                  class="inline-link"
                  href={routes.video.href()}
                  data-funnel="video_click"
                  data-funnel-placement="home"
                >
                  Watch the video (1:02)
                </a>
              </p>
            </div>
            <ol>
              <li>
                <span>01</span>
                <div>
                  <h3>Choose your activities</h3>
                  <p>
                    Already on Strava? Connect with Strava and choose two to eight consecutive
                    activities of the same sport. Preview the merge on your phone without exporting
                    files or installing an app.
                  </p>
                </div>
              </li>
              <li>
                <span>02</span>
                <div>
                  <h3>Give the join a look</h3>
                  <p>
                    Review the route, the timing, and the gaps. Original times stay intact; missing
                    movement is never invented.
                  </p>
                </div>
              </li>
              <li>
                <span>03</span>
                <div>
                  <h3>Upload to Strava or download</h3>
                  <p>
                    Want one activity on Strava? Follow the prompts to back up your originals,
                    delete them in Strava, then confirm the upload in Stitch. Or keep the originals
                    and download the merged GPX or FIT file.
                  </p>
                </div>
              </li>
            </ol>
          </section>
          <section class="home-guide" aria-labelledby="home-guide-heading">
            <div>
              <h2 id="home-guide-heading">A few things to know.</h2>
              <p>
                Learn how to merge Strava activities, what happens to pauses and sensor data, and
                how to handle duplicate uploads.
              </p>
              <a
                data-rmx-document
                class="inline-link"
                href={routes.guide.href()}
                data-funnel="guide_click"
                data-funnel-placement="home"
              >
                Read the guide to merging activities <span aria-hidden="true">→</span>
              </a>
              <nav class="home-guide-links" aria-label="Find a guide for your activity">
                <a
                  data-rmx-document
                  class="inline-link"
                  href={routes.runGuide.href()}
                  data-funnel="guide_click"
                  data-funnel-placement="home"
                >
                  Fix an accidentally stopped run <span aria-hidden="true">→</span>
                </a>
                <a
                  data-rmx-document
                  class="inline-link"
                  href={routes.rideGuide.href()}
                  data-funnel="guide_click"
                  data-funnel-placement="home"
                >
                  Combine a split ride <span aria-hidden="true">→</span>
                </a>
                <a
                  data-rmx-document
                  class="inline-link"
                  href={routes.duplicateGuide.href()}
                  data-funnel="guide_click"
                  data-funnel-placement="home"
                >
                  Resolve a Strava duplicate upload <span aria-hidden="true">→</span>
                </a>
              </nav>
            </div>
            <div class="home-questions">
              <details>
                <summary>How does Stitch protect my privacy?</summary>
                <p>
                  Privacy comes first. Your activities and previews are visible only to your
                  connected account in Stitch. Previews expire after 24 hours, and you can remove
                  your connection and previews whenever you like.
                </p>
                <p>
                  We count interactions without activity data or identifiers that track you between
                  visits. Uploads happen only after you confirm and use your Strava account’s
                  default visibility.{' '}
                  <a href={routes.privacy.href()}>Read how we handle your data.</a>
                </p>
              </details>
              <details>
                <summary>Does Stitch support all Strava activity types?</summary>
                <p>
                  Yes. Stitch supports all Strava sport types, including runs, rides, swims, walks,
                  hikes, e-bike rides, and indoor workouts.
                </p>
                <p>
                  Choose two to eight recorded activities of the same sport per stitch. Run and
                  Trail Run, for example, are separate types. GPS is optional, but recorded
                  timestamps are required. Manual entries and activities without a recorded timeline
                  cannot be stitched.
                </p>
              </details>
              <details>
                <summary>Can I combine activities inside Strava?</summary>
                <p>
                  Strava has no built-in merge feature. Stitch combines the data from your selected
                  activities into a GPX or FIT file that you can download or upload after reviewing
                  it.
                </p>
              </details>
              <details>
                <summary>Will Stitch delete my original activities?</summary>
                <p>
                  No. You can preview your merge and download the file without changing anything on
                  Strava.
                </p>
                <p>
                  To replace the originals, choose <strong>Continue to upload</strong> from your
                  preview. Nothing uploads yet. Save your files and photos, then delete the
                  originals yourself in Strava.
                </p>
                <p>
                  Return to Stitch, confirm you’ve deleted them and choose{' '}
                  <strong>Verify and upload to Strava</strong>. Stitch checks that the originals are
                  gone before uploading your merged activity.
                </p>
                <p>
                  You can restore deleted activities in Strava for 30 days. Kudos and comments won’t
                  transfer.
                </p>
              </details>
              <details>
                <summary>Can I join activities with a pause between them?</summary>
                <p>
                  Yes. Stitch preserves the original timestamps and leaves gaps unconnected.
                  Overlapping activities are rejected, and missing movement is never invented.
                </p>
              </details>
              <details>
                <summary>Can an AI assistant help merge my Strava activities?</summary>
                <p>
                  Yes.{' '}
                  <a data-rmx-document href={routes.agents.href()}>
                    Ask an assistant to plan the merge
                  </a>
                  , then select and review the recordings yourself in Stitch. You can also{' '}
                  <a data-rmx-document href={routes.files.href()}>
                    merge GPX files on your device
                  </a>{' '}
                  without sending them to a chat.
                </p>
              </details>
              <details>
                <summary>Is it free?</summary>
                <p>
                  Yes. Previewing, downloading, and uploading through Stitch are all free to use,
                  always. Try the illustrative example without connecting your account.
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
