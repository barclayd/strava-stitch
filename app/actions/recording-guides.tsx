import { t, link } from '../i18n/translate.ts'
import { routes } from '../routes.ts'
import type { GuideTopic } from '../guide-topics.ts'
import type { RemixNode } from 'remix/component'

type Section = { id: string; title: string; body: RemixNode }
export const recordingGuides = {
  batteryGuide: () => [
    {
      id: 'find-the-save',
      title: 'Find the saved ride',
      body: (
        <>
          <p>
            {t(
              'Charge the Garmin and look in its activity history. If the ride is there, sync it through Garmin Connect and check the date, start time and distance on Strava. Wait for a pending sync before importing a second copy.',
            )}
          </p>
          <p>
            {t('If you can see the recording in Garmin Connect alone, follow')}{' '}
            <a href="https://support.strava.com/en-us/articles/15402167-exporting-files-from-garmin-connect">
              {t('Strava’s instructions for exporting a Garmin file')}
            </a>
            {t(
              '. Keep that file as a backup. A planned course contains directions and cannot stand in for a missing ride.',
            )}
          </p>
        </>
      ),
    },
    {
      id: 'handover',
      title: 'Check when your phone took over',
      body: (
        <>
          <p>
            {t(
              'Imagine the Garmin recorded 31.2 km up to 10:42:18. You rode on while the screen was blank. The phone saved 18.4 km starting at 10:46:03. The pause between samples is 3 minutes 45 seconds. The parts add up to 49.6 km of recorded riding.',
            )}
          </p>
          <p>
            {t(
              'The clock keeps running through those 225 seconds. Stitch leaves a break in the track and never adds a straight line to your distance. The separation between the two GPS points cannot tell you which road you took.',
            )}
          </p>
          <p>
            {t(
              'If the Garmin continued after its screen went dark, compare the last sample with the phone’s first.',
            )}{' '}
            <a href={link(routes.stopGuide.href())}>{t('Check for overlapping times')}</a>{' '}
            {t('before trying a merge.')}
          </p>
        </>
      ),
    },
    {
      id: 'check-preview',
      title: 'Check the sport and sensors',
      body: (
        <>
          <p>
            {t(
              'Open Stitch and choose the two saved activities. Check the exact sport on both. Ride and Mountain Bike Ride count as different types. Leave them separate if the difference reflects what you did.',
            )}
          </p>
          <p>
            {t(
              'Review the join and check where the phone started. A strap connected only to the Garmin may leave',
            )}{' '}
            <a href={link(routes.heartGuide.href())}>{t('heart rate missing')}</a>{' '}
            {t(
              'on the second leg. Save a merged backup before deciding whether to replace anything. For changes of course or several stops, see the',
            )}{' '}
            <a href={link(routes.garminGuide.href())}>{t('Garmin guide')}</a>.
          </p>
        </>
      ),
    },
  ],
  appleGuide: () => [
    {
      id: 'find-both',
      title: 'Sync both workouts to Strava',
      body: (
        <>
          <p>
            {t(
              'Check the workout history in Fitness on your iPhone. If you used the built-in Workout app, open the Health connection in Strava’s settings and look for workouts ready to import. Import only the missing part. Check permissions for workouts and routes if a run is missing its map.',
            )}
          </p>
          <p>
            <a href="https://support.strava.com/en-us/articles/15402024-apple-health-and-strava">
              {t('Strava’s Apple Health guide')}
            </a>{' '}
            {t(
              'limits this route to the last 30 days of native Workout recordings. For a third-party watch app, check its own Strava sync instead. If you recorded directly in Strava, look in your Strava activity list first.',
            )}
          </p>
        </>
      ),
    },
    {
      id: 'example',
      title: 'Check for duplicate recordings',
      body: (
        <>
          <p>
            {t(
              'Suppose you saved a 22-minute outdoor run on your watch, then recorded another 16 minutes on your phone after a two-minute pause. If both are consecutive Run activities, you have 38 minutes of recording across a 40-minute outing.',
            )}
          </p>
          <p>
            {t(
              'If the phone recorded the whole run while the watch captured the first 22 minutes, you already have a complete copy. Keep it. Joining those tracks would count the first stretch twice.',
            )}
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
              {t(
                'Connect Strava in Stitch. Find the two entries by time and duration. Check that each is a recorded activity of the same sport.',
              )}
            </li>
            <li>
              {t('Preview the join and check the map. An indoor recording can still work with')}{' '}
              <a href={link(routes.fitGuide.href())}>{t('timed samples and FIT')}</a>.
            </li>
            <li>
              {t(
                'Save a backup. You can keep the originals and download the result. For one entry on Strava, follow the replacement checks in the',
              )}{' '}
              <a href={link(routes.guide.href())}>{t('phone walkthrough')}</a>.
            </li>
          </ol>
          <p>
            {t(
              'Open the result on Strava to check it. Stitch has no access to edit or remove workouts in Apple Health.',
            )}
          </p>
        </>
      ),
    },
  ],
  heartGuide: () => [
    {
      id: 'readings',
      title: 'Check both heart rate graphs',
      body: (
        <>
          <p>
            {t(
              'Open each original in Strava and check for a heart rate graph across the time you recorded. A summary of 145 bpm gives no information about which seconds were spent climbing. Stitch needs the sequence of readings from the activity stream to preserve that detail.',
            )}
          </p>
          <p>
            {t(
              'A graph on the device alone cannot guarantee those samples reached Stitch. Keep the original device export, particularly before changing any activities on Strava.',
            )}
          </p>
        </>
      ),
    },
    {
      id: 'dropouts',
      title: 'What if the strap disconnected?',
      body: (
        <>
          <p>
            {t(
              'Take a 25-minute run recorded with a chest strap, then a 15-minute run recorded without it. If only the first part supplies a heart rate stream, only that part has readings in the merged file. The blank part is unknown. Filling it with zero or the last value would distort the result.',
            )}
          </p>
          <p>
            {t(
              'Even if both parts have data, a simple average of the two summaries gives equal weight to unequal recordings. Check the sensor trace in the exported file. Strava can recalculate summaries when it processes a new activity.',
            )}
          </p>
        </>
      ),
    },
    {
      id: 'backup',
      title: 'Save your sensor data',
      body: (
        <>
          <ul>
            <li>
              <strong>{t('Synced with complete GPS.')}</strong>{' '}
              {t(
                'Stitch adds available heart rate to GPX track point extensions. Some GPX readers display only the route.',
              )}
            </li>
            <li>
              <strong>{t('Synced with incomplete GPS.')}</strong>{' '}
              {t(
                'Stitch writes available readings into FIT records. It cannot recreate manufacturer-specific metrics or a missing stream.',
              )}
            </li>
            <li>
              <strong>{t('Local GPX files.')}</strong> {t('The')}{' '}
              <a href={link(routes.files.href())}>{t('on-device tool')}</a>{' '}
              {t(
                'keeps timed positions and elevation but omits sensor extensions. Keep both source files for sensor analysis.',
              )}
            </li>
          </ul>
          <p>
            {t('Preview and download a copy first.')}{' '}
            <a href={link(routes.compareGuide.href())}>{t('Compare the ways to merge')}</a>{' '}
            {t('if you also want to keep comments and photos.')}
          </p>
        </>
      ),
    },
  ],
  fitGuide: () => [
    {
      id: 'from-device',
      title: 'Sync the files to Strava',
      body: (
        <>
          <p>
            {t(
              'Keep the source files. Check your watch or bike computer’s companion app for a direct Strava sync. If both activities are already visible on Strava, skip importing them again.',
            )}
          </p>
          <p>
            {t('For files that exist only on your device, use')}{' '}
            <a href="https://www.strava.com/upload/select">{t('Strava’s file uploader')}</a>{' '}
            {t(
              'in a browser where available. Check your visibility settings first. If you prefer to keep FIT files entirely offline, use a local FIT editor. Changing the extension to GPX will not convert a binary recording.',
            )}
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
            {t(
              'After the sync, open Stitch on your phone. Choose the matching activities and preview them. Stitch selects a format from the samples it receives, independently of the original file extension.',
            )}
          </p>
          <dl class="upload-decisions">
            <dt>{t('Two GPS rides')}</dt>
            <dd>
              {t(
                'If every sample has a position, the result is GPX with separate segments. The original FIT device fields are not copied wholesale.',
              )}
            </dd>
            <dt>{t('Two indoor rides')}</dt>
            <dd>
              {t(
                'With timed samples and no route, the result is FIT. Each source recording gets its own lap.',
              )}
            </dd>
            <dt>{t('Two rides with partial GPS')}</dt>
            <dd>
              {t(
                'FIT keeps available positions and leaves missing ones empty. The gap between recordings stays unrecorded.',
              )}
            </dd>
          </dl>
        </>
      ),
    },
    {
      id: 'verify',
      title: 'Check the merged file',
      body: (
        <>
          <p>
            {t(
              'Compare the duration and distance for each part with your device history. A 30-minute trainer session followed by a 20-minute session and a four-minute break spans 54 minutes if the break falls between the two. The break adds no recorded movement.',
            )}
          </p>
          <p>
            {t(
              'Download the merged file from the preview and check the data you rely on. Keep the original FIT files for power, training metrics and device-specific fields. See',
            )}{' '}
            <a href={link(routes.indoorGuide.href())}>{t('indoor workouts and swims')}</a>{' '}
            {t('for pool lengths and intervals.')}
          </p>
        </>
      ),
    },
  ],
  stopGuide: () => [
    {
      id: 'what-exists',
      title: 'Check what you saved',
      body: (
        <dl class="upload-decisions">
          <dt>{t('Two or more recordings')}</dt>
          <dd>
            {t(
              'Wait for each part to appear on Strava. Check that the sport matches and the times don’t overlap. A Run and a Trail Run count as different sports.',
            )}
          </dd>
          <dt>{t('One recording')}</dt>
          <dd>
            {t(
              'If you used Pause and Resume, the whole outing may already be there. If you stopped recording, check your watch or phone for a second saved activity. A manual entry can’t restore the missing route.',
            )}
          </dd>
          <dt>{t('A second device recorded the whole outing')}</dt>
          <dd>
            {t(
              'Keep the complete version. Merging it with a shorter copy would count part of your outing twice.',
            )}
          </dd>
        </dl>
      ),
    },
    {
      id: 'gap',
      title: 'Check the break between parts',
      body: (
        <>
          <p>
            {t('Choose the two activities in Stitch and tap')}{' '}
            <strong>{t('Preview stitched activity')}</strong>
            {t(
              '. Check the end of the first recording against the start of the next one on the timeline.',
            )}
          </p>
          <p>
            {t(
              'If you stopped at 08:30 and restarted at 08:33, the three minutes count towards elapsed time. Any distance you covered during that break stays unrecorded.',
            )}
          </p>
          <details>
            <summary>{t('What if the break crosses midnight?')}</summary>
            <p>
              {t(
                'From 23:58:40 to 00:01:20 the next day, the break is 2 minutes 40 seconds. Check the date and time zone on both devices if the times look wrong. The second recording must start after the last sample of the first.',
              )}
            </p>
          </details>
        </>
      ),
    },
    {
      id: 'keep',
      title: 'Decide what to keep on Strava',
      body: (
        <>
          <p>
            <strong>{t('For one activity on Strava,')}</strong>{' '}
            {t('check the preview and your default visibility, then choose')}{' '}
            <strong>{t('Continue to upload')}</strong>
            {t('. Save your files and photos first. Kudos and comments won’t transfer.')}
          </p>
          <p>
            {t(
              'Only if you’re ready to replace them, delete the originals yourself in Strava. Return to Stitch, confirm their removal and choose',
            )}{' '}
            <strong>{t('Verify and upload to Strava')}</strong>.
          </p>
          <p>
            <strong>{t('To keep both originals,')}</strong>{' '}
            {t('download the merged file and stop there. If an upload is already in progress,')}{' '}
            <a href={link(routes.duplicateGuide.href())}>{t('check its status')}</a>{' '}
            {t('before retrying or removing anything.')}
          </p>
        </>
      ),
    },
  ],
  compareGuide: () => [
    {
      id: 'tools',
      title: 'Compare the four tools',
      body: (
        <>
          <div
            class="table-scroll"
            role="region"
            aria-label={t('Compare Strava merge tools')}
            tabIndex={0}
          >
            <table>
              <caption>{t('Start with where your recordings are saved')}</caption>
              <thead>
                <tr>
                  <th scope="col">{t('Tool')}</th>
                  <th scope="col">{t('When to use it')}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">
                    <a href={link(routes.home.href())}>Stitch</a>
                  </th>
                  <td>
                    {t(
                      'Both parts are on Strava. Open your phone’s browser, choose two to eight consecutive recordings of the same sport and check the gap. You can upload after confirming or keep a GPX or FIT copy. Stitch rejects overlaps.',
                    )}
                  </td>
                </tr>
                <tr>
                  <th scope="row">
                    <a href="https://gotoes.org/tools/merge-gps-files">GOTOES</a>
                  </th>
                  <td>
                    {t(
                      'Your watch and bike computer recorded at the same time, or you need to combine GPX, FIT or TCX files. GOTOES also offers direct Strava import when you’re signed in to GOTOES.',
                    )}
                  </td>
                </tr>
                <tr>
                  <th scope="row">
                    <a href="https://www.fitfiletools.com/">{t('FIT File Tools')}</a>
                  </th>
                  <td>
                    {t(
                      'You have the original FIT files on your device. Use File Combiner to join them before uploading the result. Stitch needs the activities synced to Strava for this workflow.',
                    )}
                  </td>
                </tr>
                <tr>
                  <th scope="row">
                    <a href="https://www.sporttrackmerger.com/en/">{t('Sport Track Merger')}</a>
                  </th>
                  <td>
                    {t('You prefer an installed app on')}{' '}
                    <a href="https://apps.apple.com/us/app/sport-track-merger/id6736858288">
                      iPhone
                    </a>{' '}
                    {t('or')}{' '}
                    <a href="https://play.google.com/store/apps/details?id=com.bvic.sporttrackmerger">
                      Android
                    </a>
                    {t(
                      '. Connect Strava, select activities, edit the details and publish the result directly.',
                    )}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            {t('We build Stitch. We checked the linked tools and listings against')}{' '}
            <a href="https://support.strava.com/en-us/articles/15401839-how-do-i-merge-or-combine-activities-on-strava">
              {t('Strava’s help article')}
            </a>
            {t(
              ', which names FIT File Tools for FIT files and GOTOES for several formats and overlaps.',
            )}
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
            <dt>{t('One activity on your Strava feed')}</dt>
            <dd>
              {t('In')} <a href={link(routes.guide.href() + '#phone')}>Stitch</a>
              {t(
                ', preview the join, choose Continue to upload and save your files and photos. If you’re happy to lose the comments and kudos, delete the originals yourself in Strava. Return to Stitch, confirm removal and choose Verify and upload to Strava.',
              )}
            </dd>
            <dt>{t('One file with the originals left in place')}</dt>
            <dd>
              {t(
                'Use the same preview and download GPX or FIT. Leave the upload unconfirmed. This is a good way to inspect sensor data first.',
              )}
            </dd>
            <dt>{t('One private track on your phone')}</dt>
            <dd>
              {t('Use the')}{' '}
              <a data-rmx-document href={link(routes.files.href())}>
                {t('local GPX merger')}
              </a>
              {t(
                '. There is no sign-in or file upload. It keeps track boundaries and elevation but omits sensor extensions.',
              )}
            </dd>
            <dt>{t('Two devices recording simultaneously')}</dt>
            <dd>
              {t(
                'Keep the fuller recording, or compare the tracks in a dedicated editor. Stitch only joins consecutive samples.',
              )}
            </dd>
          </dl>
        </>
      ),
    },
    {
      id: 'same-ride',
      title: 'A ride recorded on two devices',
      body: (
        <>
          <p>
            {t(
              'You recorded 15 km on a watch and 10 km on a phone. Both sections are on Strava. For a route to share privately, two exported timed GPX tracks may be enough. For',
            )}{' '}
            <a href={link(routes.heartGuide.href())}>{t('heart rate analysis')}</a>
            {t(', use the synced version and inspect a backup instead.')}
          </p>
          <p>
            {t(
              'If friends have already commented on the first part, keeping the existing posts and downloading a combined copy preserves the conversation. A new activity starts with its own social history.',
            )}
          </p>
        </>
      ),
    },
    {
      id: 'before',
      title: 'Try a sample first',
      body: (
        <>
          <p>
            <a
              href={link(routes.demo.href() + '?sport=run')}
              data-funnel="example_click"
              data-funnel-placement="guide"
            >
              {t('Try a split run')}
            </a>{' '}
            {t('or')}{' '}
            <a
              href={link(routes.demo.href() + '?sport=ride')}
              data-funnel="example_click"
              data-funnel-placement="guide"
            >
              {t('preview a Garmin ride finished on a phone')}
            </a>
            {t('. Use the')}{' '}
            <a href={link(routes.agents.href() + '#sample-ride')}>{t('interactive sample')}</a>{' '}
            {t(
              'to see a 123 m break between recordings. Try a different pause and see which totals change. No account or real activity is needed.',
            )}
          </p>
          <p>
            {t('Working with a watch export? Read')}{' '}
            <a href={link(routes.fitGuide.href())}>{t('how FIT recordings reach Stitch')}</a>{' '}
            {t('or')}{' '}
            <a href={link(routes.appleGuide.href())}>{t('how to sync Apple Watch workouts')}</a>.
          </p>
        </>
      ),
    },
  ],
} satisfies Partial<Record<GuideTopic, () => Section[]>>
