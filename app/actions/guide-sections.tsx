import { t, link, localeTag } from '../i18n/translate.ts'
import { recordingGuides } from './recording-guides.tsx'
import type { RemixNode } from 'remix/component'
import type { GuideTopic } from '../guide-topics.ts'
import { maxPoints } from './stitches/merge.ts'
import { routes } from '../routes.ts'

type Section = { id: string; title: string; body: RemixNode }

export const guideSections: Record<GuideTopic, () => Section[]> = {
  ...recordingGuides,
  garminGuide: () => [
    {
      id: 'separate-recordings',
      title: 'Check what your Garmin saved',
      body: (
        <>
          <p>
            {t(
              'You finish one Garmin recording, save it, and start another for the next part of the ride. Perhaps you were switching courses, stopped at a café, or accidentally ended a run. After syncing, the parts appear as separate activities on Strava. Stitch can join those recorded parts into one new Strava activity.',
            )}
          </p>
          <p>
            {t(
              'A course is a route you follow; an activity records what you actually did. Changing or stopping navigation does not necessarily end the recording. Garmin explains how to',
            )}{' '}
            <a href="https://support.garmin.com/en-US/?faq=jFc51r4Z6F7JyjpfF2oxY6&amp;productID=567991&amp;tab=topics">
              {t('change courses on an Edge while continuing to record')}
            </a>
            {t(
              '. This guide applies when you have saved separate activities, rather than just followed several courses within one recording.',
            )}
          </p>
        </>
      ),
    },
    {
      id: 'sync-to-strava',
      title: 'Sync each part to Strava',
      body: (
        <>
          <p>
            {t(
              'Sync the saved recordings from your Garmin device to Garmin Connect. With your Garmin Connect and Strava accounts linked for activity syncing, those recordings can upload automatically to Strava. Follow Strava’s',
            )}{' '}
            <a href="https://support.strava.com/en-us/articles/15401903-garmin-and-strava">
              {t('Garmin connection and sync instructions')}
            </a>{' '}
            {t('if you have not linked them yet.')}
          </p>
          <p>
            {t(
              'Check your Strava activity list and wait until every part is visible before opening Stitch. If a recording is missing, resolve the sync first. Strava’s instructions also explain how to export the original file from Garmin Connect and upload it to Strava yourself.',
            )}
          </p>
          <p>
            {t(
              'Stitch connects to your Strava account. It does not connect directly to Garmin Connect or accept local FIT files. You do not need to export files when all the activities have already synced to Strava.',
            )}
          </p>
        </>
      ),
    },
    {
      id: 'three-part-example',
      title: 'How three rides add up',
      body: (
        <>
          <p>
            {t(
              'Imagine saving a recording at the end of each leg, then starting another. This illustrative outing has three consecutive activities, all with the Strava sport type Ride:',
            )}
          </p>
          <div
            class="table-scroll"
            role="region"
            aria-label={t('Illustrative three-part Garmin ride')}
            tabIndex={0}
          >
            <table>
              <caption>{t('Three saved recordings from one outing')}</caption>
              <thead>
                <tr>
                  <th scope="col">{t('Recording')}</th>
                  <th scope="col">{t('Time')}</th>
                  <th scope="col">{t('Distance')}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">{t('First leg')}</th>
                  <td>09:00–09:45</td>
                  <td>{t('20 km')}</td>
                </tr>
                <tr>
                  <th scope="row">{t('Second leg')}</th>
                  <td>09:50–10:35</td>
                  <td>{t('20 km')}</td>
                </tr>
                <tr>
                  <th scope="row">{t('Third leg')}</th>
                  <td>10:45–11:30</td>
                  <td>{t('20 km')}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            {t(
              'Select all three in Stitch. Their source distances total 60 km, with two hours and thirty minutes between the first start and final finish. Stitch preserves the five-minute and ten-minute gaps between recordings. Strava may recalculate the merged activity’s distance and moving time after upload.',
            )}
          </p>
          <p>
            {t(
              'If you kept riding while recording was stopped, that section was never recorded. Stitch leaves it missing; it cannot recover the route from the planned Garmin course.',
            )}
          </p>
        </>
      ),
    },
    {
      id: 'merge-with-stitch',
      title: 'Merge the synced activities with Stitch',
      body: (
        <>
          <ol class="article-steps">
            <li>
              <h3>{t('Connect Strava and select the parts')}</h3>
              <p>
                {t(
                  'Connect with Strava, then select two to eight activities from the same outing. Check their names, dates and sport types. Stitch places them in time order.',
                )}
              </p>
            </li>
            <li>
              <h3>{t('Review the preview and gaps')}</h3>
              <p>
                {t(
                  'Check the recorded routes, times and totals. Each recording keeps its own boundary; no invented track connects the gaps. Review the suggested combined title and descriptions, and edit them if needed.',
                )}
              </p>
            </li>
            <li>
              <h3>{t('Keep copies if you want them')}</h3>
              <p>
                {t(
                  'Download the merged file. Save any photos you want to keep in the photo ZIP, and download the activity backup if you want reconstructed copies of each part. You can keep these downloads without uploading a new activity.',
                )}
              </p>
            </li>
            <li>
              <h3>{t('Confirm the upload when ready')}</h3>
              <p>
                {t(
                  'Review the gaps and your Strava default visibility, then choose Continue to upload. Follow the preparation steps and, if you choose to replace the originals, delete the selected activities yourself in Strava. Strava can restore them for 30 days. Confirm you deleted them and choose Verify and upload to Strava. Stitch checks the originals are gone, then starts the upload without another submit step.',
                )}
              </p>
            </li>
            <li>
              <h3>{t('Check the new activity on Strava')}</h3>
              <p>
                {t(
                  'Once processing finishes, open the merged activity and check its map, totals, sport and visibility. Add saved photos manually. For a rejected or duplicate upload, use the',
                )}{' '}
                <a href={link(routes.duplicateGuide.href())}>{t('duplicate-upload guide')}</a>{' '}
                {t('before retrying.')}
              </p>
            </li>
          </ol>
        </>
      ),
    },
    {
      id: 'what-changes',
      title: 'What stays on Garmin?',
      body: (
        <>
          <p>
            {t(
              'Stitch creates a new Strava activity. It does not merge, edit or delete the entries in Garmin Connect. Deleting the Strava originals is a separate step you take yourself. Your preview is private to your connected Stitch account and expires after 24 hours.',
            )}
          </p>
          <p>
            {t(
              'The merged file uses recorded data available through Strava, including timestamps and supported GPS and sensor samples. It is not a complete copy of the original Garmin FIT files. Power, original laps and device metadata are not transferred. Keep your Garmin device files if those details matter; see the',
            )}{' '}
            <a href={link(routes.guide.href() + '#what-is-preserved')}>
              {t('full data-preservation table')}
            </a>
            .
          </p>
          <p>
            {t(
              'Photos can be saved separately and added back manually. Kudos and comments do not transfer to the merged activity. If you delete the originals, Strava can',
            )}{' '}
            <a href="https://support.strava.com/en-us/articles/15401877-how-do-i-restore-a-deleted-activity">
              {t('restore them for 30 days')}
            </a>
            {t(', though without their kudos and comments.')}
          </p>
        </>
      ),
    },
    {
      id: 'compatible-recordings',
      title: 'Check which sports match',
      body: (
        <>
          <p>
            {t(
              'Stitch supports two to eight recordings with matching Strava sport types and up to',
            )}{' '}
            {maxPoints.toLocaleString(localeTag())}{' '}
            {t(
              'recorded samples in total. Run and Trail Run are different types, as are Ride and Virtual Ride. A ride followed by a run needs separate stitches.',
            )}
          </p>
          <p>
            {t(
              'The recordings must not overlap. A Garmin watch and bike computer recording the same ride at the same time cannot be combined with Stitch. Each activity needs recorded timestamps; a manually entered duration alone is not enough.',
            )}
          </p>
          <p>
            {t(
              'To combine two Garmin rides or merge an accidentally stopped Garmin run, sync both parts first and follow the same steps above. The',
            )}{' '}
            <a href={link(routes.rideGuide.href())}>{t('split-ride guide')}</a> {t('and')}{' '}
            <a href={link(routes.runGuide.href())}>{t('split-run guide')}</a>{' '}
            {t('explain sport-specific gaps and totals. For recordings without GPS, read about')}{' '}
            <a href={link(routes.indoorGuide.href())}>{t('joining indoor workouts with FIT')}</a>.
          </p>
        </>
      ),
    },
  ],
  duplicateGuide: () => [
    {
      id: 'uploading-activity',
      title: 'Check the upload message',
      body: (
        <>
          <p>
            Strava{' '}
            <a href="https://developers.strava.com/docs/uploads/">
              {t('processes uploads in a queue')}
            </a>
            {t(
              '. Your watch may still be syncing when you try to upload a second copy. Match the status you see to the next step below.',
            )}
          </p>
          <dl class="upload-decisions">
            <div>
              <dt>{t('Still processing or pending')}</dt>
              <dd>
                {t(
                  'Wait for the first upload to finish. Check the same upload again before sending another copy.',
                )}
              </dd>
            </div>
            <div>
              <dt>{t('The activity is already on Strava')}</dt>
              <dd>
                <a href="#check-first">{t('Check the date, sport and route')}</a>
                {t('. If it’s the complete recording you wanted, you’re done.')}
              </dd>
            </div>
            <div>
              <dt>{t('Strava flags one of the original parts')}</dt>
              <dd>
                {t(
                  'Compare the named activity with your merged preview. If you want to replace it,',
                )}
                <a href="#backup"> {t('save your backups')}</a> {t('before following the')}{' '}
                <a href="#retry">{t('retry steps')}</a>.
              </dd>
            </div>
            <div>
              <dt>{t('“Upload finished with errors”')}</dt>
              <dd>
                {t(
                  'Read the full message. This wording alone doesn’t identify a duplicate. Keep the file and contact the uploader’s support team if the result is unclear.',
                )}
              </dd>
            </div>
          </dl>
          <p>
            {t(
              'In Stitch, return to the existing preview to check its upload status. If it needs review,',
            )}{' '}
            <a href={link(routes.support.href())}>{t('contact Stitch support')}</a>
            {t('. Keep your originals while the outcome is uncertain.')}
          </p>
        </>
      ),
    },
    {
      id: 'check-first',
      title: 'Look for the new activity',
      body: (
        <>
          <p>
            {t(
              'Open your activity list on Strava and look for the combined activity before trying again. An interrupted browser session or delayed response does not necessarily mean an upload failed. If the activity exists, check its title, sport, route and visibility instead of creating another copy.',
            )}
          </p>
          <p>
            {t(
              'A duplicate error is different from an upload that is still processing or whose outcome is unknown. In Stitch, use the existing upload status. An uncertain upload is held for review so repeated clicks do not create multiple activities.',
            )}
          </p>
        </>
      ),
    },
    {
      id: 'why-duplicate',
      title: 'Why Strava sees a duplicate',
      body: (
        <>
          <p>
            {t(
              'The merged file contains timestamps and samples already present in the original recordings. Giving it a different title does not remove that overlap. Strava’s',
            )}{' '}
            <a href="https://support.strava.com/en-us/articles/15401839-how-do-i-merge-or-combine-activities-on-strava">
              {t('merging guidance')}
            </a>{' '}
            {t(
              'explains that the originals may need to be removed before uploading a combined file, losing their kudos and comments.',
            )}
          </p>
          <aside class="article-note">
            <strong>{t('An illustrative example.')}</strong>{' '}
            {t(
              'You have “Ride to the café” and “Ride home”. Stitch combines their recorded data into one file. Even though the new file covers the whole outing, its two parts are already on Strava. Changing the name to “Sunday ride” does not make those samples new.',
            )}
          </aside>
          <p>
            {t(
              'Stitch preserves your original times. It does not shift a recording’s date to disguise a duplicate.',
            )}
          </p>
        </>
      ),
    },
    {
      id: 'backup',
      title: 'Back up your originals',
      body: (
        <>
          <p>
            {t(
              'Deleted originals aren’t gone straight away. Strava keeps them for 30 days, and you can',
            )}{' '}
            <a href="https://support.strava.com/en-us/articles/15401877-how-do-i-restore-a-deleted-activity">
              {t('restore them from Recently Deleted')}
            </a>{' '}
            {t(
              'on the Strava website. Restored activities come back with their recorded data, but without photos, titles, descriptions, kudos or comments.',
            )}
          </p>
          <p>
            {t(
              'Stitch’s backup bundle is optional. It holds reconstructed copies of each part, which helps after those 30 days. Keep original device files too if you have them.',
            )}
          </p>
          <p>
            {t(
              'Stitch’s backup is reconstructed from the data available through Strava. It is not an archive of the original Strava pages or a complete replacement for device files. It cannot restore kudos, comments, power, original laps, swimming lengths or workout sets.',
            )}
          </p>
          <p>
            {t(
              'Photos have a separate backup: save the available images in Stitch’s photo gallery, then download the photo ZIP. Photos are not included in GPX or FIT files; add them manually to the new activity in Strava after uploading. Videos are not backed up, and downloaded images may not be at their original camera resolution.',
            )}
          </p>
          <p>
            {t(
              'If that history matters more than having one activity, keep the originals and retain the merged download. You do not have to replace anything on Strava.',
            )}
          </p>
        </>
      ),
    },
    {
      id: 'retry',
      title: 'Retry a confirmed duplicate',
      body: (
        <>
          <ol class="article-steps">
            <li>
              <h3>{t('Save anything you want to keep')}</h3>
              <p>
                {t(
                  'Choose Continue to upload to open the preparation steps. Save any photos you want in the photo ZIP. The activity backup is optional.',
                )}
              </p>
            </li>
            <li>
              <h3>{t('Choose whether to delete the originals')}</h3>
              <p>
                {t(
                  'If you decide to replace them, delete only the relevant source activities yourself in Strava. Strava can restore them for 30 days if you change your mind.',
                )}
              </p>
            </li>
            <li>
              <h3>{t('Verify and upload in Stitch')}</h3>
              <p>
                {t(
                  'Confirm that you deleted the originals. Choose Verify and upload to Strava. Stitch checks that the originals are no longer available, then starts the upload using the title and description you reviewed.',
                )}
              </p>
            </li>
            <li>
              <h3>{t('Check the uploaded activity')}</h3>
              <p>
                {t(
                  'After processing completes, open the new activity on Strava. Check its title, description, gaps and visibility, and add your saved photos manually.',
                )}
              </p>
            </li>
          </ol>
          <p>
            {t(
              'If the upload still fails, read the specific error before changing anything else. Invalid files, authorization problems and uploads still processing need different fixes. Strava documents the asynchronous process in its',
            )}{' '}
            <a href="https://developers.strava.com/docs/uploads/">{t('upload documentation')}</a>.
          </p>
        </>
      ),
    },
  ],
  indoorGuide: () => [
    {
      id: 'recorded-time',
      title: 'Check for recorded times',
      body: (
        <>
          <p>
            {t(
              'Each activity needs at least two recorded timestamps from Strava. A manually entered workout with a duration is not a recorded timeline. Stitch cannot generate the missing samples from a total such as “45 minutes”.',
            )}
          </p>
          <p>
            {t(
              'Choose two to eight activities of the same exact sport type. Two swims can belong in one stitch; a swim followed by a ride cannot. Virtual Ride and Ride also need separate stitches.',
            )}
          </p>
          <p>
            {t(
              'When any selected recording lacks a complete GPS route, Stitch exports FIT. An empty map is expected for an indoor activity and does not, by itself, prevent the timeline from being joined.',
            )}
          </p>
        </>
      ),
    },
    {
      id: 'pool-example',
      title: 'A swim split into two parts',
      body: (
        <>
          <p>{t('This illustrative session has two Swim activities with recorded timestamps:')}</p>
          <div
            class="table-scroll"
            role="region"
            aria-label={t('Illustrative split swim')}
            tabIndex={0}
          >
            <table>
              <caption>{t('A split swim with a five-minute break')}</caption>
              <thead>
                <tr>
                  <th scope="col">{t('Part')}</th>
                  <th scope="col">{t('Recorded time')}</th>
                  <th scope="col">GPS</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">{t('First swim')}</th>
                  <td>07:00–07:20</td>
                  <td>{t('None')}</td>
                </tr>
                <tr>
                  <th scope="row">{t('Second swim')}</th>
                  <td>07:25–07:45</td>
                  <td>{t('None')}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            {t(
              'Stitch keeps the two recorded periods and the five-minute gap. The output uses FIT and does not invent coordinates. It does not turn the break into swimming time or recreate pool lengths.',
            )}{' '}
            <a
              href={link(routes.demo.href() + '?sport=swim')}
              data-funnel="example_click"
              data-funnel-placement="guide"
            >
              {t('Try the two swims and inspect the FIT file')}
            </a>
            .
          </p>
          <p>
            {t('On a trainer?')}{' '}
            <a
              href={link(routes.demo.href() + '?sport=indoor')}
              data-funnel="example_click"
              data-funnel-placement="guide"
            >
              {t('Preview two indoor rides')}
            </a>{' '}
            {t(
              'with 40 minutes of riding and a four-minute break. Both recordings are Virtual Ride, so you can join them without a map.',
            )}
          </p>
          <p>
            {t(
              'If either entry has only manually entered totals, this example cannot be stitched. If the recordings overlap, choose a different set rather than counting the same period twice.',
            )}
          </p>
        </>
      ),
    },
    {
      id: 'what-carries',
      title: 'What carries over?',
      body: (
        <>
          <p>
            {t(
              'Stitch carries the recorded timeline and supported samples returned by Strava, including available heart rate and cadence. Recorded distance is included when complete across the selected activities; FIT also contains source summary distances.',
            )}
          </p>
          <p>
            {t(
              'Original swimming lengths, stroke detail, workout sets, power and device metadata are not transferred. The FIT laps mark source activities, not the original lengths or training intervals. If those details are essential, keep the original activity and device file.',
            )}
          </p>
          <p>
            {t(
              'The preview uses source totals. Strava may calculate the imported activity’s totals differently, so check the final result on Strava. See the',
            )}{' '}
            <a href={link(routes.guide.href() + '#what-is-preserved')}>
              {t('full preservation table')}
            </a>{' '}
            {t('for the supported fields.')}
          </p>
        </>
      ),
    },
    {
      id: 'join',
      title: 'Review and upload the session',
      body: (
        <>
          <ol>
            <li>{t('Sync both recordings to Strava and connect your account to Stitch.')}</li>
            <li>{t('Select matching sport types and review the times, gap and source totals.')}</li>
            <li>
              {t(
                'Download the FIT file to keep the originals. For a replacement, choose Continue to upload and save your files and photos before deleting the originals yourself in Strava. Return to Stitch, confirm removal and choose Verify and upload to Strava.',
              )}
            </li>
            <li>{t('Check the new Strava activity and its visibility after processing.')}</li>
          </ol>
          <p>
            {t(
              'Your preview is private to your connected account in Stitch and expires after 24 hours. An upload uses your Strava default visibility. Your original activities remain in place unless you remove them yourself. If Strava reports a duplicate, follow our',
            )}{' '}
            <a href={link(routes.duplicateGuide.href())}>{t('duplicate-upload guide')}</a>.
          </p>
        </>
      ),
    },
  ],
  runGuide: () => [
    {
      id: 'restart',
      title: 'Restart your recording',
      body: (
        <>
          <p>
            {t(
              'If you accidentally finished the recording, start a new recording for the rest of the run and sync both parts to Strava. Stitch can join data that was recorded; it cannot recover the route you covered while the watch was stopped.',
            )}
          </p>
          <p>
            {t('For a run recorded on a Garmin watch, follow our')}{' '}
            <a
              href={link(routes.garminGuide.href())}
              data-funnel="guide_click"
              data-funnel-placement="guide"
            >
              {t('guide to merging Garmin activities into Strava')}
            </a>{' '}
            {t('to get the separate recordings synced before joining them.')}
          </p>
          <p>
            {t(
              'Use activities of the same exact type. Run, Trail Run and Virtual Run are different Strava types, even though they all describe running. A warm-up Run and a main Run can be selected together when they do not overlap.',
            )}
          </p>
          <p>
            {t(
              'Two watches recording the same run at the same time are a different case. Stitch rejects overlapping recordings and does not combine one device’s GPS with another device’s sensors.',
            )}
          </p>
        </>
      ),
    },
    {
      id: 'gap-example',
      title: 'An accidentally stopped 10 km run',
      body: (
        <>
          <p>
            {t(
              'Imagine you tap Finish at 5 km while waiting at a crossing. Three minutes later you start a second Run and record the last 5 km. Once both runs appear in Strava, select the 08:00 and 08:33 recordings in Stitch and choose',
            )}{' '}
            <strong>{t('Preview stitched activity')}</strong>.
          </p>
          <figure class="split-run">
            <ol>
              <li>
                <strong>{t('First 5 km')}</strong>
                <span>08:00–08:30</span>
              </li>
              <li>
                <strong>{t('3 min gap')}</strong>
                <span>08:30–08:33</span>
              </li>
              <li>
                <strong>{t('Last 5 km')}</strong>
                <span>08:33–09:03</span>
              </li>
            </ol>
            <figcaption>
              <strong>{t('10 km recorded')}</strong>{' '}
              {t('in 60 minutes, with 63 minutes from start to finish.')}
            </figcaption>
          </figure>
          <p>
            {t(
              'Look for the three-minute gap in the timeline. If you waited at the crossing, the break explains the difference. If you kept running with the watch stopped, the missing stretch stays blank. Stitch keeps the original timestamps and adds no distance between the endpoints.',
            )}
          </p>
          <p>
            <a
              href={link(routes.demo.href() + '?sport=run')}
              data-funnel="example_click"
              data-funnel-placement="guide"
            >
              {t('Preview this 10 km run without an account')}
            </a>
            {t('. When both parts look right,')}{' '}
            <a href={link(routes.guide.href() + '#phone')}>{t('follow the phone walkthrough')}</a>{' '}
            {t('to save your file or prepare an upload.')}
          </p>
        </>
      ),
    },
    {
      id: 'pace',
      title: 'Check pace and time after uploading',
      body: (
        <>
          <p>
            {t(
              'Moving time and elapsed time answer different questions. The preview uses the original activities’ totals and preserves their timestamps. Strava can recalculate time, distance and pace after importing the new activity.',
            )}
          </p>
          <p>
            {t(
              'Stitch preserves supported samples that Strava returns, such as available heart rate and cadence. It does not reconstruct original laps, intervals or running power. The resulting activity also starts without the originals’ photos, kudos and comments.',
            )}
          </p>
          <p>
            {t(
              'For a treadmill run without GPS, a recorded timeline can still be joined using FIT. A manually entered run cannot. Read about',
            )}{' '}
            <a href={link(routes.indoorGuide.href())}>{t('activities without GPS')}</a>.
          </p>
        </>
      ),
    },
    {
      id: 'combine',
      title: 'Combine your runs with Stitch',
      body: (
        <>
          <ol>
            <li>{t('Connect Strava and select two to eight matching running activities.')}</li>
            <li>{t('Review their chronological order, route, gap and totals.')}</li>
            <li>
              {t('To keep both runs on Strava, download the merged GPX or FIT file and stop here.')}
            </li>
            <li>
              {t('For one run on Strava, check the title, gap and default visibility. Choose')}{' '}
              <strong>{t('Continue to upload')}</strong>
              {t('. Nothing uploads yet.')}
            </li>
            <li>
              {t(
                'Save your files and photos. Delete the two originals yourself in Strava only if you’re happy to lose their comments and kudos.',
              )}
            </li>
            <li>
              {t('Return to Stitch, confirm removal and choose')}{' '}
              <strong>{t('Verify and upload to Strava')}</strong>.
            </li>
          </ol>
          <p>
            {t(
              'Stitch suggests a title from the originals and separates existing descriptions with new lines. You can edit both before uploading. The preview is private to your connected account, and uploads happen only after you confirm.',
            )}
          </p>
          <p>
            {t('If Strava flags the upload,')}{' '}
            <a href={link(routes.duplicateGuide.href())}>{t('check the duplicate message')}</a>{' '}
            {t('before trying again.')}
          </p>
        </>
      ),
    },
  ],
  rideGuide: () => [
    {
      id: 'consecutive',
      title: 'Check the times and ride type',
      body: (
        <>
          <p>
            {t(
              'Stitch can join the outward ride and the ride home, or the recordings before and after a bike computer restart. Sync each part to Strava first, then select between two and eight activities.',
            )}
          </p>
          <p>
            {t(
              'If you saved separate recordings on a Garmin Edge while changing courses, see how to',
            )}{' '}
            <a
              href={link(routes.garminGuide.href())}
              data-funnel="guide_click"
              data-funnel-placement="guide"
            >
              {t('merge Garmin rides into one Strava activity')}
            </a>{' '}
            {t(
              'after syncing. Changing navigation courses alone does not necessarily split a recording.',
            )}
          </p>
          <p>
            {t(
              'The sport types must match exactly. Ride, Mountain Bike Ride, Gravel Ride, E-bike Ride and Virtual Ride are separate types. Stitch preserves that exact type on a direct upload.',
            )}
          </p>
          <p>
            {t(
              'A bike computer and watch recording the same ride simultaneously are not consecutive parts. Stitch rejects their overlap. It does not fuse one device’s power stream with another device’s GPS.',
            )}
          </p>
        </>
      ),
    },
    {
      id: 'cafe-example',
      title: 'A ride split by a café stop',
      body: (
        <>
          <div
            class="table-scroll"
            role="region"
            aria-label={t('Illustrative split ride')}
            tabIndex={0}
          >
            <table>
              <caption>{t('Two recordings from one outing')}</caption>
              <thead>
                <tr>
                  <th scope="col">{t('Part')}</th>
                  <th scope="col">{t('Recorded time')}</th>
                  <th scope="col">{t('Distance')}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">{t('Ride to the café')}</th>
                  <td>09:00–10:15</td>
                  <td>{t('30 km')}</td>
                </tr>
                <tr>
                  <th scope="row">{t('Ride home')}</th>
                  <td>10:45–12:00</td>
                  <td>{t('30 km')}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            {t(
              'In this illustrative example, the source distances total 60 km and the outing spans three hours. Stitch retains the thirty-minute break between the recordings; it does not move the return ride backwards in time.',
            )}
          </p>
          <p>
            {t(
              'If you travelled while recording was stopped, the missing portion stays missing. Review the endpoints on the map: the separate line colours identify each original recording and no invented route bridges the gap.',
            )}
          </p>
        </>
      ),
    },
    {
      id: 'sensors',
      title: 'Review your sensor data',
      body: (
        <>
          <p>
            {t(
              'Available GPS positions, timestamps, elevation, heart rate, cadence and temperature can carry across. Recorded distance is included when complete across the selected activities. Strava may recalculate the new ride’s distance, elevation and moving time after import.',
            )}
          </p>
          <p>
            {t(
              'Power, original laps, device metadata, photos, kudos and comments do not transfer. If your original ride is important for power analysis or lap-based training, retain it and its device file. Stitch’s reconstructed backup is not a complete device-file archive.',
            )}
          </p>
          <p>
            {t(
              'A trainer ride can be joined without a map when it has recorded timestamps and matches the other activities’ sport type. Read the',
            )}{' '}
            <a href={link(routes.indoorGuide.href())}>{t('indoor workout guide')}</a>{' '}
            {t('for FIT exports and data limitations.')}
          </p>
        </>
      ),
    },
    {
      id: 'upload',
      title: 'Save or upload the ride',
      body: (
        <>
          <p>
            {t(
              'Connect Strava, choose the ride parts, and review the route and each gap. Download the merged GPX when every recording has GPS, or FIT when GPS is missing. Creating or downloading a preview does not change your Strava activities.',
            )}
          </p>
          <p>
            {t(
              'Before uploading, edit the suggested combined title and descriptions if you like. Descriptions are placed in chronological order with new lines between them. Check your Strava default visibility and choose Continue to upload. Save your files and photos before deleting the original rides yourself in Strava. Return to Stitch, confirm removal and choose Verify and upload to Strava.',
            )}
          </p>
          <p>
            {t(
              'Stitch is privacy first: your previews are private to your connected account and expire after 24 hours. If Strava rejects the merged ride as a duplicate, use the',
            )}{' '}
            <a href={link(routes.duplicateGuide.href())}>
              {t('backup and duplicate-upload guidance')}
            </a>{' '}
            {t('before removing anything.')}
          </p>
        </>
      ),
    },
  ],
}
