import type { Handle } from 'remix/component'
import { sampleLimit } from './stitches/merge.ts'
import { routes } from '../routes.ts'
import { guideHeading, guideUpdated, type PageSeo } from '../seo.ts'
import { GuideArticle } from '../ui/guide-article.tsx'

const sections = [
  { id: 'phone', title: 'Phone walkthrough' },
  { id: 'can-you-merge', title: 'Can you merge on Strava?' },
  { id: 'choose-a-method', title: 'Choose a merging method' },
  { id: 'before-you-start', title: 'Before you start' },
  { id: 'join-your-activities', title: 'Join your activities' },
  { id: 'what-is-preserved', title: 'What carries across' },
  { id: 'pauses-and-gaps', title: 'Pauses and gaps' },
  { id: 'duplicates', title: 'Duplicate uploads' },
  { id: 'questions', title: 'Common questions' },
]

export function GuidePage(handle: Handle<{ csrf: string; seo: PageSeo; firstname?: string }>) {
  return () => (
    <GuideArticle
      {...handle.props}
      heading={guideHeading}
      intro="Choose two to eight consecutive activities of the same sport. Check the route and any gaps, then send one merged activity to Strava."
      updated={guideUpdated}
      sections={sections}
    >
      <section
        class="merge-walkthrough"
        id="phone"
        tabIndex={-1}
        aria-labelledby="quick-start-heading"
      >
        <h2 id="quick-start-heading">How to merge on your phone</h2>
        <p>
          Open <a href={routes.home.href()}>Stitch</a> in Safari on iPhone or Chrome on Android.
          Choose <strong>Connect with Strava</strong> and approve access. The same steps work on a
          computer. These screenshots use two sample rides.{' '}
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
            <h3>Choose how to finish</h3>
            <p>
              To send the merged activity to Strava, review the gap and visibility, then tap{' '}
              <strong>Continue to upload</strong>. To keep a file instead, choose{' '}
              <strong>Download GPX</strong> or <strong>Download FIT</strong>.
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
          <strong>Before replacing the originals,</strong> save your photos and any files you need.
          You delete the originals yourself in Strava, then return to Stitch and choose
          <strong> Verify and upload to Strava</strong>. Kudos and comments won’t transfer. You can
          also keep both originals and just download the file.
        </p>
        <a class="inline-link" href="#join-your-activities">
          See the full upload steps <span aria-hidden="true">↓</span>
        </a>
      </section>
      <section id="can-you-merge" tabIndex={-1}>
        <h2>Can you merge activities on Strava?</h2>
        <p>
          Strava’s{' '}
          <a href="https://support.strava.com/en-us/articles/15401839-how-do-i-merge-or-combine-activities-on-strava">
            merging instructions
          </a>{' '}
          point to third-party tools. With Stitch, you can join recordings already on your Strava
          account and upload one new activity for free.
        </p>
        <p>
          This works for a{' '}
          <a href={routes.rideGuide.href()} data-funnel="guide_click" data-funnel-placement="guide">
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
          , or a restart after changing your route. If two devices recorded the same stretch at the
          same time, the tracks overlap and Stitch can’t join them.
        </p>
      </section>
      <section id="choose-a-method" tabIndex={-1}>
        <h2>Which way should you merge your activities?</h2>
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
                  directly from your account. You can preview the join without exporting each
                  activity first.
                </td>
              </tr>
              <tr>
                <th scope="row">GPX, FIT, or TCX files on your device</th>
                <td>
                  <a data-rmx-document href={routes.files.href()}>
                    Merge original GPX files in your browser
                  </a>
                  . For FIT or TCX, sync the individual recordings to Strava first or use a file
                  merging tool such as GOTOES.
                </td>
              </tr>
              <tr>
                <th scope="row">Two devices recording the same outing at once</th>
                <td>
                  Choose a tool that handles overlapping recordings. Strava’s guidance lists GOTOES
                  for this. Stitch rejects overlaps instead of combining simultaneous tracks.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p>
          <a href={routes.compareGuide.href()}>
            Compare Stitch, GOTOES, FIT File Tools and Sport Track Merger
          </a>
          . Check which data carries over before replacing your originals.
        </p>
      </section>
      <section id="before-you-start" tabIndex={-1}>
        <h2>Before you start</h2>
        <ul>
          <li>
            <strong>Sync every part.</strong> Check that each recording appears on Strava. If any
            are missing, follow the{' '}
            <a
              href={routes.garminGuide.href()}
              data-funnel="guide_click"
              data-funnel-placement="guide"
            >
              Garmin sync guide
            </a>{' '}
            or the <a href={routes.appleGuide.href()}>Apple Watch guide</a>.
          </li>
          <li>
            <strong>Match the sport exactly.</strong> Run and Trail Run count as different sports,
            as do Ride and E-bike Ride.
          </li>
          <li>
            <strong>Check the times.</strong> Each part needs at least two recorded timestamps and
            must start after the previous part ends. You can combine up to {sampleLimit} recorded
            samples in total. Manual entries have no recorded timeline.
          </li>
          <li>
            <strong>Check any gaps.</strong> Missing GPS points stay missing. You can still{' '}
            <a
              href={routes.indoorGuide.href()}
              data-funnel="guide_click"
              data-funnel-placement="guide"
            >
              combine indoor workouts or swims without GPS
            </a>
            .
          </li>
          <li>
            <strong>Keep your originals.</strong> Save your device files if you have them. Stitch’s
            backup contains GPX or FIT copies reconstructed from Strava.
          </li>
        </ul>
      </section>
      <section id="join-your-activities" tabIndex={-1}>
        <h2>How to preview and upload your merged activity</h2>
        <ol class="article-steps">
          <li>
            <h3>Connect your Strava account</h3>
            <p>
              Open <a href={routes.home.href()}>Stitch</a> and choose{' '}
              <strong>Connect with Strava</strong>. Review the permissions. Stitch can read your
              activities, including private ones, and upload a new activity when you confirm.
            </p>
          </li>
          <li>
            <h3>Select the parts of your activity</h3>
            <p>
              Search by name, date or sport. Select each part of the outing. Stitch puts them in
              time order. Check the dates, then choose <strong>Preview stitched activity</strong>.
            </p>
          </li>
          <li>
            <h3>Review the route and every join</h3>
            <p>
              Compare the map, times and distances with your outing. The timeline shows each break.
              Stitch leaves gaps in the route wherever you weren’t recording.
            </p>
          </li>
          <li>
            <h3>Save a copy if you want one</h3>
            <p>
              Download GPX for a route with GPS, or FIT if any part lacks GPS. To keep both
              originals on Strava, stop here. If you plan to replace them, save the photo ZIP and
              activity backups first.
            </p>
          </li>
          <li>
            <h3>Confirm an upload when you’re ready</h3>
            <p>
              Edit the suggested title and description. Check the gap and your default Strava
              visibility, then choose <strong>Continue to upload</strong>. Stitch can’t set “Only
              You” for you.
            </p>
            <p>
              When you’re ready, delete the originals yourself in Strava. Kudos and comments won’t
              transfer. Return to Stitch, confirm their removal and choose{' '}
              <strong>Verify and upload to Strava</strong>.
            </p>
            <p>
              Wait for confirmation. Open the merged activity in Strava and check its sport, map,
              totals and visibility. If Strava reports a duplicate,{' '}
              <a href="#duplicates">check the upload before retrying</a>.
            </p>
          </li>
        </ol>
      </section>
      <section id="what-is-preserved" tabIndex={-1}>
        <h2>What carries across when you combine activities?</h2>
        <p>
          A merged GPX or FIT is a new activity file. It can carry the recorded timeline and
          supported samples available from Strava, but it is not a complete copy of the original
          activity pages.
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
                  precision the file supports. Recorded distance is included when complete across
                  all selected activities; FIT also includes summary distances.
                </td>
              </tr>
              <tr>
                <th scope="row">Distance, time, elevation totals</th>
                <td>The preview uses source totals. Strava may recalculate them after import.</td>
              </tr>
              <tr>
                <th scope="row">
                  Power, original laps, pool lengths, workout sets, device metadata
                </th>
                <td>
                  Not transferred. FIT laps mark source activities; they do not reconstruct pool
                  lengths or workout intervals.
                </td>
              </tr>
              <tr>
                <th scope="row">Photos</th>
                <td>
                  Available photos can be saved in a separate photo ZIP. Save any you want before
                  deleting originals, then add them manually to the merged activity in Strava.
                  Photos are not included in GPX or FIT files.
                </td>
              </tr>
              <tr>
                <th scope="row">Kudos and comments</th>
                <td>Not transferred, and not brought back if you restore a deleted original.</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p>
          FIT timer pauses mark the gaps between source recordings. Strava does not provide the
          original pause events within each activity, so those are not reconstructed from
          moving-time totals. Strava may calculate moving time differently after import.
        </p>
      </section>
      <section id="pauses-and-gaps" tabIndex={-1}>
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
            An illustrative join. Stitch keeps the original timestamps and leaves the gap between
            activities unconnected.
          </figcaption>
        </figure>
        <p>
          If you finish at 10:35 and restart at 10:38, the three-minute break counts towards elapsed
          time. If you kept moving, the distance you covered in those minutes stays unrecorded.
        </p>
        <p>
          Strava may calculate moving time differently after upload. Compare the result with the
          preview. If the parts overlap, Stitch will ask you to choose different recordings.
        </p>
      </section>
      <section id="duplicates" tabIndex={-1}>
        <h2>What if Strava rejects the upload as a duplicate?</h2>
        <p>
          If your upload is still processing,{' '}
          <a href={routes.duplicateGuide.href() + '#uploading-activity'}>check its status</a> before
          retrying or removing anything. Strava may flag a duplicate when the original recordings
          are still on your account.
        </p>
        <p>
          If you’ve already removed the originals, Strava keeps them for 30 days. You can{' '}
          <a href="https://support.strava.com/en-us/articles/15401877-how-do-i-restore-a-deleted-activity">
            restore them from Recently Deleted
          </a>{' '}
          on the Strava website. Photos, kudos and comments won’t come back.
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
          to check whether an upload already succeeded, inspect your backups, and retry a confirmed
          duplicate.
        </p>
      </section>
      <section id="questions" tabIndex={-1}>
        <h2>Common questions</h2>
        <details>
          <summary>Does Stitch support all Strava activity types?</summary>
          <p>
            Yes. Stitch supports all Strava sport types, including runs, rides, swims, walks, hikes,
            e-bike rides, and indoor workouts.
          </p>
          <p>
            Choose two to eight recorded activities of the same sport per stitch. Run and Trail Run,
            for example, are separate types. GPS is optional, but recorded timestamps are required.
            Manual entries and activities without a recorded timeline cannot be stitched.
          </p>
        </details>
        <details>
          <summary>Is Stitch free to use?</summary>
          <p>
            Yes. Free to use, always. Previewing, downloading, and uploading through Stitch are all
            included. You can connect Strava to use your own activities or explore the example
            preview without an account.
          </p>
        </details>
        <details>
          <summary>Can I merge GPX, FIT, or TCX files directly?</summary>
          <p>
            You can{' '}
            <a data-rmx-document href={routes.files.href()}>
              merge original GPX tracks locally
            </a>{' '}
            with timestamps and coordinates. For FIT or TCX, sync each recording to Strava first. If
            you are using an{' '}
            <a data-rmx-document href={routes.agents.href()}>
              AI assistant
            </a>
            , keep files and activity links out of the conversation.
          </p>
        </details>
        <details>
          <summary>Can I combine a ride and a run?</summary>
          <p>
            No. Each stitch uses one exact sport type, so runs go with runs and rides go with rides.
            Mixed-sport sessions and simultaneous recordings from two devices are not supported.
          </p>
        </details>
        <details>
          <summary>Can I stitch indoor workouts or swims?</summary>
          <p>
            Yes, when Strava provides recorded timestamps. Stitch uses FIT if GPS is absent. It
            preserves available samples, but cannot recreate swimming lengths, strength sets, or
            data that Strava does not return. A manually entered duration alone is not a recorded
            timeline.
          </p>
        </details>
        <details>
          <summary>Will my private activities become public?</summary>
          <p>
            Stitch is privacy first. Your activity data and previews are available only to your
            connected account. Uploading creates a new Strava activity using your Strava account’s
            default visibility. Check that setting before uploading. Read{' '}
            <a href={routes.privacy.href()}>how Stitch handles your data</a> for storage, backups,
            and disconnecting.
          </p>
          <p>
            Previews expire after 24 hours. Our interaction counts contain no activity data or
            identifiers that follow you between visits, and you can remove your connection and
            previews at any time.
          </p>
        </details>
      </section>
    </GuideArticle>
  )
}
