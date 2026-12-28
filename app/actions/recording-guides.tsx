import { routes } from '../routes.ts'
import type { GuideTopic } from '../guide-topics.ts'
import type { RemixNode } from 'remix/component'

type Section = { id: string; title: string; body: RemixNode }
export const recordingGuides = {
  batteryGuide: [
    {
      id: 'find-the-save',
      title: 'Check what survived the shutdown',
      body: (
        <>
          <p>
            Charge the Garmin and look in its activity history. If the ride is there, sync it
            through Garmin Connect and check the date, start time and distance on Strava. Wait for a
            pending sync before importing a second copy.
          </p>
          <p>
            If you can see the recording in Garmin Connect alone, follow{' '}
            <a href="https://support.strava.com/en-us/articles/15402167-exporting-files-from-garmin-connect">
              Strava’s instructions for exporting a Garmin file
            </a>
            . Keep that file as a backup. A planned course contains directions and cannot stand in
            for a missing ride.
          </p>
        </>
      ),
    },
    {
      id: 'handover',
      title: 'Check the handover to the phone',
      body: (
        <>
          <p>
            Imagine the Garmin recorded 31.2 km up to 10:42:18. You rode on while the screen was
            blank. The phone saved 18.4 km starting at 10:46:03. The pause between samples is 3
            minutes 45 seconds. The parts add up to 49.6 km of recorded riding.
          </p>
          <p>
            The clock keeps running through those 225 seconds. Stitch leaves a break in the track
            and never adds a straight line to your distance. The separation between the two GPS
            points cannot tell you which road you took.
          </p>
          <p>
            If the Garmin continued after its screen went dark, compare the last sample with the
            phone’s first. <a href={routes.stopGuide.href()}>Check for overlapping times</a> before
            trying a merge.
          </p>
        </>
      ),
    },
    {
      id: 'check-preview',
      title: 'Look for a change of sport or sensor',
      body: (
        <>
          <p>
            Open Stitch and choose the two saved activities. Check the exact sport on both. Ride and
            Mountain Bike Ride count as different types. Leave them separate if the difference
            reflects what you did.
          </p>
          <p>
            Review the join and check where the phone started. A strap connected only to the Garmin
            may leave <a href={routes.heartGuide.href()}>heart rate missing</a> on the second leg.
            Save a merged backup before deciding whether to replace anything. For changes of course
            or several stops, see the <a href={routes.garminGuide.href()}>Garmin guide</a>.
          </p>
        </>
      ),
    },
  ],
  appleGuide: [
    {
      id: 'find-both',
      title: 'Get both workouts into Strava',
      body: (
        <>
          <p>
            Check the workout history in Fitness on your iPhone. If you used the built-in Workout
            app, open the Health connection in Strava’s settings and look for workouts ready to
            import. Import only the missing part. Check permissions for workouts and routes if a run
            is missing its map.
          </p>
          <p>
            <a href="https://support.strava.com/en-us/articles/15402024-apple-health-and-strava">
              Strava’s Apple Health guide
            </a>{' '}
            limits this route to the last 30 days of native Workout recordings. For a third-party
            watch app, check its own Strava sync instead. If you recorded directly in Strava, look
            in your Strava activity list first.
          </p>
        </>
      ),
    },
    {
      id: 'example',
      title: 'One run across two apps',
      body: (
        <>
          <p>
            Suppose you saved a 22-minute outdoor run on your watch, then recorded another 16
            minutes on your phone after a two-minute pause. If both are consecutive Run activities,
            you have 38 minutes of recording across a 40-minute outing.
          </p>
          <p>
            If the phone recorded the whole run while the watch captured the first 22 minutes, you
            already have a complete copy. Keep it. Joining those tracks would count the first
            stretch twice.
          </p>
        </>
      ),
    },
    {
      id: 'finish-on-iphone',
      title: 'Finish on your iPhone',
      body: (
        <>
          <ol>
            <li>
              Connect Strava in Stitch. Find the two entries by time and duration. Check that each
              is a recorded activity of the same sport.
            </li>
            <li>
              Preview the join and check the map. An indoor recording can still work with{' '}
              <a href={routes.fitGuide.href()}>timed samples and FIT</a>.
            </li>
            <li>
              Save a backup. You can keep the originals and download the result. For one entry on
              Strava, follow the replacement checks in the{' '}
              <a href={routes.guide.href()}>phone walkthrough</a>.
            </li>
          </ol>
          <p>
            Open the result on Strava to check it. Stitch has no access to edit or remove workouts
            in Apple Health.
          </p>
        </>
      ),
    },
  ],
  heartGuide: [
    {
      id: 'readings',
      title: 'Look for a trace on each recording',
      body: (
        <>
          <p>
            Open each original in Strava and check for a heart rate graph across the time you
            recorded. A summary of 145 bpm gives no information about which seconds were spent
            climbing. Stitch needs the sequence of readings from the activity stream to preserve
            that detail.
          </p>
          <p>
            A graph on the device alone cannot guarantee those samples reached Stitch. Keep the
            original device export, particularly before changing any activities on Strava.
          </p>
        </>
      ),
    },
    {
      id: 'dropouts',
      title: 'A strap disconnects halfway through',
      body: (
        <>
          <p>
            Take a 25-minute run recorded with a chest strap, then a 15-minute run recorded without
            it. If only the first part supplies a heart rate stream, only that part has readings in
            the merged file. The blank part is unknown. Filling it with zero or the last value would
            distort the result.
          </p>
          <p>
            Even if both parts have data, a simple average of the two summaries gives equal weight
            to unequal recordings. Check the sensor trace in the exported file. Strava can
            recalculate summaries when it processes a new activity.
          </p>
        </>
      ),
    },
    {
      id: 'backup',
      title: 'Choose the right export path',
      body: (
        <>
          <ul>
            <li>
              <strong>Synced with complete GPS.</strong> Stitch adds available heart rate to GPX
              track point extensions. Some GPX readers display only the route.
            </li>
            <li>
              <strong>Synced with incomplete GPS.</strong> Stitch writes available readings into FIT
              records. It cannot recreate manufacturer-specific metrics or a missing stream.
            </li>
            <li>
              <strong>Local GPX files.</strong> The <a href={routes.files.href()}>on-device tool</a>{' '}
              keeps timed positions and elevation but omits sensor extensions. Keep both source
              files for sensor analysis.
            </li>
          </ul>
          <p>
            Preview and download a copy first.{' '}
            <a href={routes.compareGuide.href()}>Compare the ways to merge</a> if you also want to
            keep comments and photos.
          </p>
        </>
      ),
    },
  ],
  fitGuide: [
    {
      id: 'from-device',
      title: 'Two FIT files in your downloads',
      body: (
        <>
          <p>
            Keep the source files. Check your watch or bike computer’s companion app for a direct
            Strava sync. If both activities are already visible on Strava, skip importing them
            again.
          </p>
          <p>
            For files that exist only on your device, use{' '}
            <a href="https://www.strava.com/upload/select">Strava’s file uploader</a> in a browser
            where available. Check your visibility settings first. If you prefer to keep FIT files
            entirely offline, use a local FIT editor. Changing the extension to GPX will not convert
            a binary recording.
          </p>
        </>
      ),
    },
    {
      id: 'choose-output',
      title: 'Why a FIT recording can become GPX',
      body: (
        <>
          <p>
            After the sync, open Stitch on your phone. Choose the matching activities and preview
            them. Stitch selects a format from the samples it receives, independently of the
            original file extension.
          </p>
          <dl class="upload-decisions">
            <dt>Two GPS rides</dt>
            <dd>
              If every sample has a position, the result is GPX with separate segments. The original
              FIT device fields are not copied wholesale.
            </dd>
            <dt>Two indoor rides</dt>
            <dd>
              With timed samples and no route, the result is FIT. Each source recording gets its own
              lap.
            </dd>
            <dt>Two rides with partial GPS</dt>
            <dd>
              FIT keeps available positions and leaves missing ones empty. The gap between
              recordings stays unrecorded.
            </dd>
          </dl>
        </>
      ),
    },
    {
      id: 'verify',
      title: 'What to check before replacing the originals',
      body: (
        <>
          <p>
            Compare the duration and distance for each part with your device history. A 30-minute
            trainer session followed by a 20-minute session and a four-minute break spans 54 minutes
            if the break falls between the two. The break adds no recorded movement.
          </p>
          <p>
            Download the merged file from the preview and check the data you rely on. Keep the
            original FIT files for power, training metrics and device-specific fields. See{' '}
            <a href={routes.indoorGuide.href()}>indoor workouts and swims</a> for pool lengths and
            intervals.
          </p>
        </>
      ),
    },
  ],
  stopGuide: [
    {
      id: 'what-exists',
      title: 'Count the recordings you still have',
      body: (
        <>
          <dl class="upload-decisions">
            <dt>One saved recording</dt>
            <dd>
              If you used Pause and Resume, check whether the whole outing is already there. If the
              second half was never recorded, a merge cannot restore it.
            </dd>
            <dt>Two or more saved recordings</dt>
            <dd>
              Wait for each part to sync. Check that the sport matches and that each part has timed
              samples. A manual entry cannot fill a gap.
            </dd>
            <dt>A recording on another device</dt>
            <dd>
              Compare start and end times. If that device recorded everything, keep the complete
              copy. Two simultaneous tracks cannot be combined in Stitch.
            </dd>
          </dl>
        </>
      ),
    },
    {
      id: 'gap',
      title: 'Measure the break across midnight',
      body: (
        <>
          <p>
            Your last sample was at 23:58:40 and your next recording began at 00:01:20 the following
            day. That is 80 seconds to midnight, then another 80 seconds. The elapsed break is 2
            minutes 40 seconds. No speed, heart rate or distance is invented for the missing
            section.
          </p>
          <p>
            The next sample must be later, even if you stayed in the same place. Two recordings
            sharing the same second at the join fail the overlap check. Check the clock and time
            zone on each device before editing a copy.
          </p>
        </>
      ),
    },
    {
      id: 'keep',
      title: 'Recover a file before changing your feed',
      body: (
        <>
          <p>
            Select the recordings in Stitch and check the join. Save your backup and photos. If you
            just want one file for your training log, you can stop there and leave both Strava
            activities in place.
          </p>
          <p>
            To replace them, follow the <a href={routes.guide.href()}>upload walkthrough</a>. If a
            previous upload may still be processing,{' '}
            <a href={routes.duplicateGuide.href()}>check its status</a> before retrying or removing
            anything.
          </p>
        </>
      ),
    },
  ],
  compareGuide: [
    {
      id: 'tools',
      title: 'Compare four ways to merge activities',
      body: (
        <>
          <div
            class="table-scroll"
            role="region"
            aria-label="Compare Strava merge tools"
            tabIndex={0}
          >
            <table>
              <caption>Start with where your recordings are saved</caption>
              <thead>
                <tr>
                  <th scope="col">Tool</th>
                  <th scope="col">When to use it</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">
                    <a href={routes.home.href()}>Stitch</a>
                  </th>
                  <td>
                    Both parts are on Strava. Open your phone’s browser, choose two to eight
                    consecutive recordings of the same sport and check the gap. You can upload after
                    confirming or keep a GPX or FIT copy. Stitch rejects overlaps.
                  </td>
                </tr>
                <tr>
                  <th scope="row">
                    <a href="https://gotoes.org/tools/merge-gps-files">GOTOES</a>
                  </th>
                  <td>
                    Your watch and bike computer recorded at the same time, or you need to combine
                    GPX, FIT or TCX files. GOTOES also offers direct Strava import when you’re
                    signed in to GOTOES.
                  </td>
                </tr>
                <tr>
                  <th scope="row">
                    <a href="https://www.fitfiletools.com/">FIT File Tools</a>
                  </th>
                  <td>
                    You have the original FIT files on your device. Use File Combiner to join them
                    before uploading the result. Stitch needs the activities synced to Strava for
                    this workflow.
                  </td>
                </tr>
                <tr>
                  <th scope="row">
                    <a href="https://www.sporttrackmerger.com/en/">Sport Track Merger</a>
                  </th>
                  <td>
                    You prefer an installed app on{' '}
                    <a href="https://apps.apple.com/us/app/sport-track-merger/id6736858288">
                      iPhone
                    </a>{' '}
                    or{' '}
                    <a href="https://play.google.com/store/apps/details?id=com.bvic.sporttrackmerger">
                      Android
                    </a>
                    . Connect Strava, select activities, edit the details and publish the result
                    directly.
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            We build Stitch. We checked the linked tools and listings against{' '}
            <a href="https://support.strava.com/en-us/articles/15401839-how-do-i-merge-or-combine-activities-on-strava">
              Strava’s help article
            </a>
            , which names FIT File Tools for FIT files and GOTOES for several formats and overlaps.
          </p>
        </>
      ),
    },
    {
      id: 'choose',
      title: 'Choose by the result you want',
      body: (
        <>
          <dl class="upload-decisions">
            <dt>One activity on your Strava feed</dt>
            <dd>
              In <a href={routes.guide.href() + '#phone'}>Stitch</a>, preview the join, choose
              Continue to upload and save your files and photos. If you’re happy to lose the
              comments and kudos, delete the originals yourself in Strava. Return to Stitch, confirm
              removal and choose Verify and upload to Strava.
            </dd>
            <dt>One file with the originals left in place</dt>
            <dd>
              Use the same preview and download GPX or FIT. Leave the upload unconfirmed. This is a
              good way to inspect sensor data first.
            </dd>
            <dt>One private track on your phone</dt>
            <dd>
              Use the{' '}
              <a data-rmx-document href={routes.files.href()}>
                local GPX merger
              </a>
              . There is no sign-in or file upload. It keeps track boundaries and elevation but
              omits sensor extensions.
            </dd>
            <dt>Two devices recording simultaneously</dt>
            <dd>
              Keep the fuller recording, or compare the tracks in a dedicated editor. Stitch only
              joins consecutive samples.
            </dd>
          </dl>
        </>
      ),
    },
    {
      id: 'same-ride',
      title: 'Three decisions for the same ride',
      body: (
        <>
          <p>
            You recorded 15 km on a watch and 10 km on a phone. Both sections are on Strava. For a
            route to share privately, two exported timed GPX tracks may be enough. For{' '}
            <a href={routes.heartGuide.href()}>heart rate analysis</a>, use the synced version and
            inspect a backup instead.
          </p>
          <p>
            If friends have already commented on the first part, keeping the existing posts and
            downloading a combined copy preserves the conversation. A new activity starts with its
            own social history.
          </p>
        </>
      ),
    },
    {
      id: 'before',
      title: 'Check the fit before signing in',
      body: (
        <>
          <p>
            <a
              href={routes.demo.href() + '?sport=run'}
              data-funnel="example_click"
              data-funnel-placement="guide"
            >
              Try a split run
            </a>{' '}
            or{' '}
            <a
              href={routes.demo.href() + '?sport=ride'}
              data-funnel="example_click"
              data-funnel-placement="guide"
            >
              preview a Garmin ride finished on a phone
            </a>
            . Use the <a href={routes.agents.href() + '#sample-ride'}>interactive sample</a> to see
            a 123 m break between recordings. Try a different pause and see which totals change. No
            account or real activity is needed.
          </p>
          <p>
            Working with a watch export? Read{' '}
            <a href={routes.fitGuide.href()}>how FIT recordings reach Stitch</a> or{' '}
            <a href={routes.appleGuide.href()}>how to sync Apple Watch workouts</a>.
          </p>
        </>
      ),
    },
  ],
} satisfies Partial<Record<GuideTopic, Section[]>>
