import type { Handle } from 'remix/component'
import { Shell } from '../ui/shell.tsx'
import { sampleLimit } from './stitches/merge.ts'
import { routes } from '../routes.ts'
import { guideHeading, guideUpdated, type PageSeo } from '../seo.ts'
import { guideTopics, guideTopicKeys } from '../guide-topics.ts'
import { GuideActions } from '../ui/guide-actions.tsx'

export function GuidePage(handle: Handle<{ csrf: string; seo: PageSeo; firstname?: string }>) {
  return () => (
    <Shell {...handle.props} analyticsPage="guide">
      <main id="main" class="guide-page">
        <nav class="breadcrumbs" aria-label="Breadcrumb">
          <a href={routes.home.href()}>Stitch</a>
          <span aria-hidden="true">/</span>
          <span>Merge Strava activities</span>
        </nav>
        <article>
          <header class="guide-heading">
            <h1>{guideHeading}</h1>
            <p class="guide-deck">
              Already on Strava? Open Stitch in your phone’s browser, connect with Strava and choose
              two to eight consecutive activities of the same sport. Preview the merge for free
              without installing an app or exporting files.
            </p>
            <GuideActions csrf={handle.props.csrf} firstname={handle.props.firstname} />
            <p class="article-byline">
              By <a href={routes.support.href()}>Barksoft Ltd.</a>
              <span aria-hidden="true">·</span>Updated{' '}
              <time dateTime={guideUpdated}>28 December 2026</time>
            </p>
          </header>
          <section class="merge-walkthrough" id="phone" aria-labelledby="quick-start-heading">
            <h2 id="quick-start-heading">How to merge on your phone</h2>
            <p>
              Open <a href={routes.home.href()}>Stitch</a> in Safari on iPhone or Chrome on Android.
              Choose <strong>Connect with Strava</strong> and approve access. The same steps work on
              a computer. These screenshots use two sample rides.{' '}
              <a
                data-rmx-document
                class="inline-link"
                href={routes.video.href()}
                data-funnel="video_click"
                data-funnel-placement="guide"
              >
                Watch the video (1:02)
              </a>
            </p>
            <ol>
              <li>
                <h3>Choose both recordings</h3>
                <p>
                  Tap each part of your outing. Check the dates and the order, then tap
                  <strong> Preview stitched activity</strong>.
                </p>
                <div class="walkthrough-screen">
                  <img
                    src="/images/guide-select-activities.webp"
                    alt="Out into the hills and The way home selected as parts 1 and 2, with Preview stitched activity enabled."
                    width="728"
                    height="786"
                    decoding="async"
                  />
                </div>
              </li>
              <li>
                <h3>Check the gap</h3>
                <p>
                  Scroll past the map to the timeline. Here the rider stopped for 3 minutes and 8
                  seconds. The 123 m between the endpoints stays unrecorded.
                </p>
                <div class="walkthrough-screen">
                  <img
                    src="/images/guide-review-join.webp"
                    alt="The timeline shows a gap of 3 minutes 8 seconds between the two 35-minute rides."
                    width="728"
                    height="526"
                    decoding="async"
                    loading="lazy"
                  />
                </div>
              </li>
              <li>
                <h3>Save or upload</h3>
                <p>
                  Tap <strong>Download GPX</strong> to keep a copy, or FIT if GPS is missing. To
                  replace the originals on Strava, review both checks and tap
                  <strong> Continue to upload</strong>.
                </p>
                <div class="walkthrough-screen">
                  <img
                    src="/images/guide-download-gpx.webp"
                    alt="Download GPX appears below the combined distance of 26.51 km and moving time of 1 hour 10 minutes."
                    width="728"
                    height="360"
                    decoding="async"
                    loading="lazy"
                  />
                  <img
                    src="/images/guide-upload-checks.webp"
                    alt="The gap and default visibility confirmations enable Continue to upload."
                    width="728"
                    height="354"
                    decoding="async"
                    loading="lazy"
                  />
                </div>
              </li>
            </ol>
            <p>
              <strong>Before replacing the originals,</strong> save your photos and any files you
              need. You delete the originals yourself in Strava, then return to Stitch and choose
              <strong> Verify and upload to Strava</strong>. Kudos and comments won’t transfer. You
              can also keep both originals and just download the file.
            </p>
            <a class="inline-link" href="#join-your-activities">
              See the full upload steps <span aria-hidden="true">↓</span>
            </a>
          </section>
          <div class="article-layout">
            <nav class="article-toc" aria-label="On this page">
              <strong>IN THIS GUIDE</strong>
              <a href="#phone">Phone walkthrough</a>
              <a href="#can-you-merge">Can you merge on Strava?</a>
              <a href="#choose-a-method">Choose a merging method</a>
              <a href="#before-you-start">Before you start</a>
              <a href="#join-your-activities">Join your activities</a>
              <a href="#what-is-preserved">What carries across</a>
              <a href="#pauses-and-gaps">Pauses and gaps</a>
              <a href="#duplicates">Duplicate uploads</a>
              <a href="#questions">Common questions</a>
              <a href="#more-guides">Guides for your activity</a>
            </nav>
            <div class="article-body">
              <section id="can-you-merge">
                <h2>Can you merge activities on Strava?</h2>
                <p>
                  Yes, you can combine the data from separate activities and upload it as one new
                  activity. Strava itself does not have a built-in merge feature. Its{' '}
                  <a href="https://support.strava.com/en-us/articles/15401839-how-do-i-merge-or-combine-activities-on-strava">
                    official guidance on merging activities
                  </a>{' '}
                  points to third-party tools.
                </p>
                <p>
                  Stitch is a free tool for joining consecutive activities of the same sport on your
                  Strava account. It brings them into time order, shows you the route and each join,
                  and creates a GPX or FIT file. You can download that file or explicitly confirm an
                  upload to Strava.
                </p>
                <p>
                  It suits a{' '}
                  <a
                    href={routes.rideGuide.href()}
                    data-funnel="guide_click"
                    data-funnel-placement="guide"
                  >
                    ride split by a café stop
                  </a>
                  , an{' '}
                  <a
                    href={routes.runGuide.href() + '#gap-example'}
                    data-funnel="guide_click"
                    data-funnel-placement="guide"
                  >
                    accidentally stopped run
                  </a>
                  , or a restart after changing your route. Combining two devices that recorded the
                  same ride at the same time is a different task; Stitch rejects overlapping
                  activities.
                </p>
                <aside class="article-note">
                  <strong>Try the preview first.</strong> Explore the{' '}
                  <a
                    href={routes.demo.href()}
                    data-funnel="example_click"
                    data-funnel-placement="guide"
                  >
                    illustrative example
                  </a>{' '}
                  without connecting an account, or connect Strava to preview your own activities.
                </aside>
              </section>
              <section id="choose-a-method">
                <h2>Which way should you merge your activities?</h2>
                <p>
                  The right method depends on where your recordings are saved and whether they
                  happened one after another or at the same time.
                </p>
                <div
                  class="table-scroll"
                  role="region"
                  aria-label="Compare activity merging methods"
                  tabIndex={0}
                >
                  <table>
                    <caption>Choose a method for your recordings</caption>
                    <thead>
                      <tr>
                        <th scope="col">Your recordings</th>
                        <th scope="col">Where to start</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <th scope="row">Separate parts already on Strava</th>
                        <td>
                          Use Stitch to select two to eight consecutive activities of the same sport
                          directly from your account. You can preview the join without exporting
                          each activity first.
                        </td>
                      </tr>
                      <tr>
                        <th scope="row">GPX, FIT, or TCX files on your device</th>
                        <td>
                          <a data-rmx-document href={routes.files.href()}>
                            Merge original GPX files in your browser
                          </a>
                          . For FIT or TCX, sync the individual recordings to Strava first or use a
                          file merging tool such as GOTOES.
                        </td>
                      </tr>
                      <tr>
                        <th scope="row">Two devices recording the same outing at once</th>
                        <td>
                          Choose a tool that handles overlapping recordings. Strava’s guidance lists
                          GOTOES for this. Stitch rejects overlaps instead of combining simultaneous
                          tracks.
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <p>
                  <a href={routes.compareGuide.href()}>
                    Compare Stitch, GOTOES, FIT File Tools and Sport Track Merger
                  </a>
                  . For file-based options, see{' '}
                  <a href="https://support.strava.com/en-us/articles/15401839-how-do-i-merge-or-combine-activities-on-strava">
                    Strava’s merging instructions
                  </a>{' '}
                  and <a href="https://gotoes.org/tools/merge-gps-files">GOTOES</a>. With any
                  method, check which data survives the merge before replacing your originals.
                </p>
              </section>
              <section id="before-you-start">
                <h2>Before you start</h2>
                <p>
                  Sync each part of your activity to Strava. Stitch supports two to eight activities
                  of the same sport, with up to {sampleLimit} recorded samples in total. All sport
                  types listed in Strava’s upload API are supported, including runs, trail runs,
                  rides, e-bike rides, swims, hikes, walks, skiing, and indoor workouts.
                </p>
                <p>
                  Recorded the parts on a Garmin watch or bike computer? Follow the{' '}
                  <a
                    href={routes.garminGuide.href()}
                    data-funnel="guide_click"
                    data-funnel-placement="guide"
                  >
                    Garmin-to-Strava merge guide
                  </a>{' '}
                  to sync the recordings and combine them into one Strava activity.
                </p>
                <p>
                  Each activity needs at least two recorded timestamps. GPS is optional; see how to{' '}
                  <a
                    href={routes.indoorGuide.href()}
                    data-funnel="guide_click"
                    data-funnel-placement="guide"
                  >
                    combine indoor workouts or swims without GPS
                  </a>
                  . Manual entries and activities with no recorded timeline cannot be stitched.
                  Overlapping recordings are rejected. Sport types must match exactly: Run and Trail
                  Run, or Ride and E-bike Ride, belong in separate stitches.
                </p>
                <p>
                  Decide whether the activities belong together. A short stop and restart is
                  straightforward; a long break or a move to another location needs a closer look.
                  Missing GPS data cannot be recovered by merging.
                </p>
                <p>
                  Keep your originals while you build and inspect the preview. If you might later
                  remove an activity from Strava, also keep its original device file if you have it.
                  Stitch’s backup contains reconstructed GPX or FIT files, not the original files
                  from your recording device.
                </p>
              </section>
              <section id="join-your-activities">
                <h2>How to preview and upload your merged activity</h2>
                <p>
                  Practise with the two rides in our{' '}
                  <a
                    href={routes.demo.href()}
                    data-funnel="example_click"
                    data-funnel-placement="guide"
                  >
                    public example
                  </a>
                  . You can explore the timeline and download a sample GPX without connecting
                  Strava. The example cannot upload to your account.
                </p>
                <ol class="article-steps">
                  <li>
                    <h3>Connect your Strava account</h3>
                    <p>
                      Open <a href={routes.home.href()}>Stitch</a> and choose Connect with Strava.
                      Review the permissions on Strava’s authorization screen. Activity access lets
                      Stitch read recorded data, including private activities; upload access lets it
                      create a new activity when you confirm.
                    </p>
                  </li>
                  <li>
                    <h3>Select the parts of your activity</h3>
                    <p>
                      Choose between two and eight activities of the same sport. Search by name,
                      date, or sport in your activity list. Stitch orders them by their start times.
                      Check the dates and titles so you select the parts of the same outing.
                    </p>
                  </li>
                  <li>
                    <h3>Review the route and every join</h3>
                    <p>
                      Open the preview and compare the map, times, distance, and gaps with what
                      happened during your activity. Each original recording keeps its own boundary.
                      Stitch does not draw a made-up GPS track between the end of one activity and
                      the start of the next.
                    </p>
                  </li>
                  <li>
                    <h3>Download the merged file</h3>
                    <p>
                      GPS recordings download as GPX. A stitch containing recordings without GPS
                      downloads as FIT, without adding any coordinates. Download the backup bundle
                      too if you need reconstructed copies of each original activity. Creating or
                      downloading a preview does not change your activities on Strava.
                    </p>
                  </li>
                  <li>
                    <h3>Confirm an upload when you’re ready</h3>
                    <p>
                      Stitch suggests a title by joining the original titles in time order and
                      carries across any existing descriptions, separated by new lines. You can edit
                      both fields before uploading.
                    </p>
                    <p>
                      Review the gap confirmation and your Strava default activity visibility, then
                      choose Continue to upload. Save any photos you want to keep, then delete the
                      originals yourself in Strava. Strava keeps deleted activities for 30 days, so
                      you can{' '}
                      <a href="https://support.strava.com/en-us/articles/15401877-how-do-i-restore-a-deleted-activity">
                        restore them
                      </a>{' '}
                      if you change your mind, although kudos and comments don’t come back. See the{' '}
                      <a href="#duplicates">duplicate-upload steps</a> for details.
                    </p>
                    <p>
                      Return to Stitch, confirm the originals’ removal, and choose Verify and upload
                      to Strava. When the checks pass, that action starts the upload. Open the new
                      activity in Strava to check its sport, map, totals, and visibility. Stitch
                      cannot set “Only You” through Strava’s documented upload API. Direct uploads
                      preserve the exact Strava sport type; check the sport if you import a
                      downloaded file yourself.
                    </p>
                  </li>
                </ol>
              </section>
              <section id="what-is-preserved">
                <h2>What carries across when you combine activities?</h2>
                <p>
                  A merged GPX or FIT is a new activity file. It can carry the recorded timeline and
                  supported samples available from Strava, but it is not a complete copy of the
                  original activity pages.
                </p>
                <div
                  class="table-scroll"
                  role="region"
                  aria-label="Data preserved in a merged activity"
                  tabIndex={0}
                >
                  <table>
                    <caption>What Stitch includes in its exports</caption>
                    <thead>
                      <tr>
                        <th scope="col">Data</th>
                        <th scope="col">What to expect</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <th scope="row">GPS and timestamps</th>
                        <td>
                          Original times and available positions, with separate boundaries for the
                          activities. GPS is never invented for indoor recordings.
                        </td>
                      </tr>
                      <tr>
                        <th scope="row">Elevation and sensors</th>
                        <td>
                          Available elevation, temperature, heart rate, and cadence samples, at the
                          precision the file supports. Recorded distance is included when complete
                          across all selected activities; FIT also includes summary distances.
                        </td>
                      </tr>
                      <tr>
                        <th scope="row">Distance, time, elevation totals</th>
                        <td>
                          The preview uses source totals. Strava may recalculate them after import.
                        </td>
                      </tr>
                      <tr>
                        <th scope="row">
                          Power, original laps, pool lengths, workout sets, device metadata
                        </th>
                        <td>
                          Not transferred. FIT laps mark source activities; they do not reconstruct
                          pool lengths or workout intervals.
                        </td>
                      </tr>
                      <tr>
                        <th scope="row">Photos</th>
                        <td>
                          Available photos can be saved in a separate photo ZIP. Save any you want
                          before deleting originals, then add them manually to the merged activity
                          in Strava. Photos are not included in GPX or FIT files.
                        </td>
                      </tr>
                      <tr>
                        <th scope="row">Kudos and comments</th>
                        <td>
                          Not transferred, and not brought back if you restore a deleted original.
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <p>
                  FIT timer pauses mark the gaps between source recordings. Strava does not provide
                  the original pause events within each activity, so those are not reconstructed
                  from moving-time totals. Strava may calculate moving time differently after
                  import.
                </p>
              </section>
              <section id="pauses-and-gaps">
                <h2>What happens to pauses and missing sections?</h2>
                <figure class="guide-figure">
                  <picture>
                    <source srcSet="/images/merge-guide.svg" type="image/svg+xml" />
                    <img
                      src="/images/merge-guide.png"
                      alt="Two activity tracks are placed in time order. The pause between them stays a gap."
                      width="1200"
                      height="675"
                      loading="lazy"
                      decoding="async"
                    />
                  </picture>
                  <figcaption>
                    An illustrative join. Stitch keeps the original timestamps and leaves the gap
                    between activities unconnected.
                  </figcaption>
                </figure>
                <p>
                  Suppose you end the first activity at 10:35 and start the next at 10:38. If you
                  were stopped for those three minutes, that is a real pause. Stitch keeps both
                  timestamps instead of shifting the second activity backwards to hide the break.
                </p>
                <p>
                  If you were still cycling, that part of the route was not recorded. Stitch
                  preserves the gap; it cannot know which road you took or how fast you travelled. A
                  map can show the recorded parts together without turning the missing section into
                  measured distance.
                </p>
                <p>
                  Moving time and elapsed time can therefore differ, and Strava’s imported totals
                  may differ from the preview. Check the result against the activity you actually
                  did. If the activities overlap in time, Stitch asks you to choose a different set
                  instead of silently dropping points or counting both tracks.
                </p>
              </section>
              <section id="duplicates">
                <h2>What if Strava rejects the upload as a duplicate?</h2>
                <p>
                  If your upload is still processing,{' '}
                  <a href={routes.duplicateGuide.href() + '#uploading-activity'}>
                    check its status
                  </a>{' '}
                  before retrying or removing anything. The combined activity contains data already
                  present in your originals, so Strava may reject it as a duplicate. Strava’s
                  guidance says the existing activities may need to be removed before the combined
                  file can be uploaded.
                </p>
                <p>
                  Choose Continue to upload to check the originals and open the preparation steps.
                  Save any photos you want to keep in the photo ZIP; you can add them manually to
                  the new activity in Strava. The activity backup bundle is optional and does not
                  include every original device field.
                </p>
                <p>
                  If you decide to proceed, delete the relevant original activities yourself in
                  Strava. Strava keeps them for 30 days, and you can{' '}
                  <a href="https://support.strava.com/en-us/articles/15401877-how-do-i-restore-a-deleted-activity">
                    restore them from Recently Deleted
                  </a>{' '}
                  on the Strava website, without their photos, kudos or comments. Return to Stitch,
                  confirm you deleted them, and choose Verify and upload to Strava. Stitch checks
                  that the originals are no longer available, then starts the upload. You can also
                  keep the originals and retain the stitched file without uploading it.
                </p>
                <p>
                  Follow the{' '}
                  <a
                    href={routes.duplicateGuide.href()}
                    data-funnel="guide_click"
                    data-funnel-placement="guide"
                  >
                    Strava duplicate-upload guide
                  </a>{' '}
                  to check whether an upload already succeeded, inspect your backups, and retry a
                  confirmed duplicate.
                </p>
              </section>
              <section id="questions">
                <h2>A few more things to know</h2>
                <h3>Does Stitch support all Strava activity types?</h3>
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
                <h3>Is Stitch free to use?</h3>
                <p>
                  Yes. Free to use, always. Previewing, downloading, and uploading through Stitch
                  are all included. You can connect Strava to use your own activities or explore the
                  example preview without an account.
                </p>
                <h3>Can I merge GPX, FIT, or TCX files directly?</h3>
                <p>
                  You can{' '}
                  <a data-rmx-document href={routes.files.href()}>
                    merge original GPX tracks locally
                  </a>{' '}
                  with timestamps and coordinates. For FIT or TCX, sync each recording to Strava
                  first. If you are using an{' '}
                  <a data-rmx-document href={routes.agents.href()}>
                    AI assistant
                  </a>
                  , keep files and activity links out of the conversation.
                </p>
                <h3>Can I combine a ride and a run?</h3>
                <p>
                  No. Each stitch uses one exact sport type, so runs go with runs and rides go with
                  rides. Mixed-sport sessions and simultaneous recordings from two devices are not
                  supported.
                </p>
                <h3>Can I stitch indoor workouts or swims?</h3>
                <p>
                  Yes, when Strava provides recorded timestamps. Stitch uses FIT if GPS is absent.
                  It preserves available samples, but cannot recreate swimming lengths, strength
                  sets, or data that Strava does not return. A manually entered duration alone is
                  not a recorded timeline.
                </p>
                <h3>Will my private activities become public?</h3>
                <p>
                  Stitch is privacy first. Your activity data and previews are available only to
                  your connected account. Uploading creates a new Strava activity using your Strava
                  account’s default visibility. Check that setting before uploading. Read{' '}
                  <a href={routes.privacy.href()}>how Stitch handles your data</a> for storage,
                  backups, and disconnecting.
                </p>
                <p>
                  Previews expire after 24 hours. Our interaction counts contain no activity data or
                  identifiers that follow you between visits, and you can remove your connection and
                  previews at any time.
                </p>
              </section>
              <section id="more-guides">
                <h2>Guides for your activity</h2>
                <p>
                  Work through a split recording, check what carries across for your sport, or
                  resolve a duplicate upload.
                </p>
                <ul>
                  {guideTopicKeys.map((key) => (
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
              <aside class="guide-cta">
                <h2>Combine your Strava activities in seconds.</h2>
                <p>
                  Connect Strava, choose activities of the same sport, and preview your stitch. Free
                  to use, always.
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
                  href={routes.demo.href()}
                  data-funnel="example_click"
                  data-funnel-placement="guide"
                >
                  Explore the example
                </a>
              </aside>
            </div>
          </div>
        </article>
      </main>
    </Shell>
  )
}
