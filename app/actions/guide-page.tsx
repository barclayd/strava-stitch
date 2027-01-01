import { current } from '../i18n/source.ts'
import { t, link, localeTag } from '../i18n/translate.ts'
import type { Handle } from 'remix/component'
import { maxPoints } from './stitches/merge.ts'
import { routes } from '../routes.ts'
import { guideHeading, guideUpdated, type PageSeo } from '../seo.ts'
import { GuideArticle } from '../ui/guide-article.tsx'

const image = (name: string) => '/images/' + (current() === 'en' ? '' : current() + '/') + name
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
      intro={t(
        'Choose two to eight consecutive activities of the same sport. Check the route and any gaps, then send one merged activity to Strava.',
      )}
      updated={guideUpdated}
      sections={sections}
    >
      <section
        class="merge-walkthrough"
        id="phone"
        tabIndex={-1}
        aria-labelledby="quick-start-heading"
      >
        <h2 id="quick-start-heading">{t('How to merge on your phone')}</h2>
        <p>
          {t('Open')} <a href={link(routes.home.href())}>Stitch</a>{' '}
          {t('in Safari on iPhone or Chrome on Android. Choose')}{' '}
          <strong>{t('Connect with Strava')}</strong>{' '}
          {t(
            'and approve access. The same steps work on a computer. These screenshots use two sample rides.',
          )}{' '}
          <a
            data-rmx-document
            class="inline-link"
            href={link(routes.video.href())}
            data-funnel="video_click"
            data-funnel-placement="guide"
          >
            {t('Watch the video (1:02)')}
          </a>
        </p>
        <ol>
          <li>
            <h3>{t('Choose both recordings')}</h3>
            <p>
              {t('Tap each part of your outing. Check the dates and the order, then tap')}
              <strong> {t('Preview stitched activity')}</strong>.
            </p>
            <div class="walkthrough-screen">
              <img
                src={image('guide-select-activities.webp')}
                alt={t(
                  'Out into the hills and The way home selected as parts 1 and 2, with Preview stitched activity enabled.',
                )}
                width="728"
                height="818"
                decoding="async"
              />
            </div>
          </li>
          <li>
            <h3>{t('Check the gap')}</h3>
            <p>
              {t(
                'Scroll past the map to the timeline. Here the rider stopped for 3 minutes and 8 seconds. The 123 m between the endpoints stays unrecorded.',
              )}
            </p>
            <div class="walkthrough-screen">
              <img
                src={image('guide-review-join.webp')}
                alt={t(
                  'The timeline shows a gap of 3 minutes 8 seconds between the two 35-minute rides.',
                )}
                width="728"
                height={current() === 'en' ? 746 : 792}
                decoding="async"
                loading="lazy"
              />
            </div>
          </li>
          <li>
            <h3>{t('Choose how to finish')}</h3>
            <p>
              {t('To send the merged activity to Strava, review the gap and visibility, then tap')}{' '}
              <strong>{t('Continue to upload')}</strong>
              {t('. To keep a file instead, choose')} <strong>{t('Download GPX')}</strong> {t('or')}{' '}
              <strong>{t('Download FIT')}</strong>.
            </p>
            <div class="walkthrough-screen">
              <img
                src={image('guide-download-gpx.webp')}
                alt={t(
                  'Download GPX appears below the combined distance of 26.51 km and moving time of 1 hour 10 minutes.',
                )}
                width="728"
                height="438"
                decoding="async"
                loading="lazy"
              />
              <img
                src={image('guide-upload-checks.webp')}
                alt={t('The gap and default visibility confirmations enable Continue to upload.')}
                width="728"
                height={{ en: 444, fr: 496, de: 546, nl: 496, es: 496, it: 444 }[current()]}
                decoding="async"
                loading="lazy"
              />
            </div>
          </li>
        </ol>
        <p>
          <strong>{t('Before replacing the originals,')}</strong>{' '}
          {t(
            'save your photos and any files you need. You delete the originals yourself in Strava, then return to Stitch and choose',
          )}
          <strong> {t('Verify and upload to Strava')}</strong>
          {t(
            '. Kudos and comments won’t transfer. You can also keep both originals and just download the file.',
          )}
        </p>
        <a class="inline-link" href="#join-your-activities">
          {t('See the full upload steps')} <span aria-hidden="true">↓</span>
        </a>
      </section>
      <section id="can-you-merge" tabIndex={-1}>
        <h2>{t('Can you merge activities on Strava?')}</h2>
        <p>
          {t('Strava’s')}{' '}
          <a href="https://support.strava.com/en-us/articles/15401839-how-do-i-merge-or-combine-activities-on-strava">
            {t('merging instructions')}
          </a>{' '}
          {t(
            'point to third-party tools. With Stitch, you can join recordings already on your Strava account and upload one new activity for free.',
          )}
        </p>
        <p>
          {t('This works for a')}{' '}
          <a
            href={link(routes.rideGuide.href())}
            data-funnel="guide_click"
            data-funnel-placement="guide"
          >
            {t('ride split by a café stop')}
          </a>
          {t(', an')}{' '}
          <a
            href={link(routes.runGuide.href() + '#gap-example')}
            data-funnel="guide_click"
            data-funnel-placement="guide"
          >
            {t('accidentally stopped run')}
          </a>
          {t(
            ', or a restart after changing your route. If two devices recorded the same stretch at the same time, the tracks overlap and Stitch can’t join them.',
          )}
        </p>
      </section>
      <section id="choose-a-method" tabIndex={-1}>
        <h2>{t('Which way should you merge your activities?')}</h2>
        <div
          class="table-scroll"
          role="region"
          aria-label={t('Compare activity merging methods')}
          tabIndex={0}
        >
          <table>
            <caption>{t('Choose a method for your recordings')}</caption>
            <thead>
              <tr>
                <th scope="col">{t('Your recordings')}</th>
                <th scope="col">{t('Where to start')}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">{t('Separate parts already on Strava')}</th>
                <td>
                  {t(
                    'Use Stitch to select two to eight consecutive activities of the same sport directly from your account. You can preview the join without exporting each activity first.',
                  )}
                </td>
              </tr>
              <tr>
                <th scope="row">{t('GPX, FIT, or TCX files on your device')}</th>
                <td>
                  <a data-rmx-document href={link(routes.files.href())}>
                    {t('Merge original GPX files in your browser')}
                  </a>
                  {t(
                    '. For FIT or TCX, sync the individual recordings to Strava first or use a file merging tool such as GOTOES.',
                  )}
                </td>
              </tr>
              <tr>
                <th scope="row">{t('Two devices recording the same outing at once')}</th>
                <td>
                  {t(
                    'Choose a tool that handles overlapping recordings. Strava’s guidance lists GOTOES for this. Stitch rejects overlaps instead of combining simultaneous tracks.',
                  )}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p>
          <a href={link(routes.compareGuide.href())}>
            {t('Compare Stitch, GOTOES, FIT File Tools and Sport Track Merger')}
          </a>
          {t('. Check which data carries over before replacing your originals.')}
        </p>
      </section>
      <section id="before-you-start" tabIndex={-1}>
        <h2>{t('Before you start')}</h2>
        <ul>
          <li>
            <strong>{t('Sync every part.')}</strong>{' '}
            {t('Check that each recording appears on Strava. If any are missing, follow the')}{' '}
            <a
              href={link(routes.garminGuide.href())}
              data-funnel="guide_click"
              data-funnel-placement="guide"
            >
              {t('Garmin sync guide')}
            </a>{' '}
            {t('or the')} <a href={link(routes.appleGuide.href())}>{t('Apple Watch guide')}</a>.
          </li>
          <li>
            <strong>{t('Match the sport exactly.')}</strong>{' '}
            {t('Run and Trail Run count as different sports, as do Ride and E-bike Ride.')}
          </li>
          <li>
            <strong>{t('Check the times.')}</strong>{' '}
            {t(
              'Each part needs at least two recorded timestamps and must start after the previous part ends. You can combine up to',
            )}{' '}
            {maxPoints.toLocaleString(localeTag())}{' '}
            {t('recorded samples in total. Manual entries have no recorded timeline.')}
          </li>
          <li>
            <strong>{t('Check any gaps.')}</strong>{' '}
            {t('Missing GPS points stay missing. You can still')}{' '}
            <a
              href={link(routes.indoorGuide.href())}
              data-funnel="guide_click"
              data-funnel-placement="guide"
            >
              {t('combine indoor workouts or swims without GPS')}
            </a>
            .
          </li>
          <li>
            <strong>{t('Keep your originals.')}</strong>{' '}
            {t(
              'Save your device files if you have them. Stitch’s backup contains GPX or FIT copies reconstructed from Strava.',
            )}
          </li>
        </ul>
      </section>
      <section id="join-your-activities" tabIndex={-1}>
        <h2>{t('How to preview and upload your merged activity')}</h2>
        <ol class="article-steps">
          <li>
            <h3>{t('Connect your Strava account')}</h3>
            <p>
              {t('Open')} <a href={link(routes.home.href())}>Stitch</a> {t('and choose')}{' '}
              <strong>{t('Connect with Strava')}</strong>
              {t(
                '. Review the permissions. Stitch can read your activities, including private ones, and upload a new activity when you confirm.',
              )}
            </p>
          </li>
          <li>
            <h3>{t('Select the parts of your activity')}</h3>
            <p>
              {t(
                'Search by name, date or sport. Select each part of the outing. Stitch puts them in time order. Check the dates, then choose',
              )}{' '}
              <strong>{t('Preview stitched activity')}</strong>.
            </p>
          </li>
          <li>
            <h3>{t('Review the route and every join')}</h3>
            <p>
              {t(
                'Compare the map, times and distances with your outing. The timeline shows each break. Stitch leaves gaps in the route wherever you weren’t recording.',
              )}
            </p>
          </li>
          <li>
            <h3>{t('Save a copy if you want one')}</h3>
            <p>
              {t(
                'Download GPX for a route with GPS, or FIT if any part lacks GPS. To keep both originals on Strava, stop here. If you plan to replace them, save the photo ZIP and activity backups first.',
              )}
            </p>
          </li>
          <li>
            <h3>{t('Confirm an upload when you’re ready')}</h3>
            <p>
              {t(
                'Edit the suggested title and description. Check the gap and your default Strava visibility, then choose',
              )}{' '}
              <strong>{t('Continue to upload')}</strong>
              {t('. Stitch can’t set “Only You” for you.')}
            </p>
            <p>
              {t(
                'When you’re ready, delete the originals yourself in Strava. Kudos and comments won’t transfer. Return to Stitch, confirm their removal and choose',
              )}{' '}
              <strong>{t('Verify and upload to Strava')}</strong>.
            </p>
            <p>
              {t(
                'Wait for confirmation. Open the merged activity in Strava and check its sport, map, totals and visibility. If Strava reports a duplicate,',
              )}{' '}
              <a href="#duplicates">{t('check the upload before retrying')}</a>.
            </p>
          </li>
        </ol>
      </section>
      <section id="what-is-preserved" tabIndex={-1}>
        <h2>{t('What carries across when you combine activities?')}</h2>
        <p>
          {t(
            'A merged GPX or FIT is a new activity file. It can carry the recorded timeline and supported samples available from Strava, but it is not a complete copy of the original activity pages.',
          )}
        </p>
        <div
          class="table-scroll"
          role="region"
          aria-label={t('Data preserved in a merged activity')}
          tabIndex={0}
        >
          <table>
            <caption>{t('What Stitch includes in its exports')}</caption>
            <thead>
              <tr>
                <th scope="col">{t('Data')}</th>
                <th scope="col">{t('What to expect')}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">{t('GPS and timestamps')}</th>
                <td>
                  {t(
                    'Original times and available positions, with separate boundaries for the activities. GPS is never invented for indoor recordings.',
                  )}
                </td>
              </tr>
              <tr>
                <th scope="row">{t('Elevation and sensors')}</th>
                <td>
                  {t(
                    'Available elevation, temperature, heart rate, and cadence samples, at the precision the file supports. Recorded distance is included when complete across all selected activities; FIT also includes summary distances.',
                  )}
                </td>
              </tr>
              <tr>
                <th scope="row">{t('Distance, time, elevation totals')}</th>
                <td>
                  {t('The preview uses source totals. Strava may recalculate them after import.')}
                </td>
              </tr>
              <tr>
                <th scope="row">
                  {t('Power, original laps, pool lengths, workout sets, device metadata')}
                </th>
                <td>
                  {t(
                    'Not transferred. FIT laps mark source activities; they do not reconstruct pool lengths or workout intervals.',
                  )}
                </td>
              </tr>
              <tr>
                <th scope="row">{t('Photos')}</th>
                <td>
                  {t(
                    'Available photos can be saved in a separate photo ZIP. Save any you want before deleting originals, then add them manually to the merged activity in Strava. Photos are not included in GPX or FIT files.',
                  )}
                </td>
              </tr>
              <tr>
                <th scope="row">{t('Kudos and comments')}</th>
                <td>
                  {t('Not transferred, and not brought back if you restore a deleted original.')}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p>
          {t(
            'FIT timer pauses mark the gaps between source recordings. Strava does not provide the original pause events within each activity, so those are not reconstructed from moving-time totals. Strava may calculate moving time differently after import.',
          )}
        </p>
      </section>
      <section id="pauses-and-gaps" tabIndex={-1}>
        <h2>{t('What happens to pauses and missing sections?')}</h2>
        <figure class="guide-figure">
          <picture>
            <source srcSet={image('merge-guide.svg')} type="image/svg+xml" />
            <img
              src={image('merge-guide.png')}
              alt={t(
                'Two activity tracks are placed in time order. The pause between them stays a gap.',
              )}
              width="1200"
              height="675"
              loading="lazy"
              decoding="async"
            />
          </picture>
          <figcaption>
            {t(
              'An illustrative join. Stitch keeps the original timestamps and leaves the gap between activities unconnected.',
            )}
          </figcaption>
        </figure>
        <p>
          {t(
            'If you finish at 10:35 and restart at 10:38, the three-minute break counts towards elapsed time. If you kept moving, the distance you covered in those minutes stays unrecorded.',
          )}
        </p>
        <p>
          {t(
            'Strava may calculate moving time differently after upload. Compare the result with the preview. If the parts overlap, Stitch will ask you to choose different recordings.',
          )}
        </p>
      </section>
      <section id="duplicates" tabIndex={-1}>
        <h2>{t('What if Strava rejects the upload as a duplicate?')}</h2>
        <p>
          {t('If your upload is still processing,')}{' '}
          <a href={link(routes.duplicateGuide.href() + '#uploading-activity')}>
            {t('check its status')}
          </a>{' '}
          {t(
            'before retrying or removing anything. Strava may flag a duplicate when the original recordings are still on your account.',
          )}
        </p>
        <p>
          {t('If you’ve already removed the originals, Strava keeps them for 30 days. You can')}{' '}
          <a href="https://support.strava.com/en-us/articles/15401877-how-do-i-restore-a-deleted-activity">
            {t('restore them from Recently Deleted')}
          </a>{' '}
          {t('on the Strava website. Photos, kudos and comments won’t come back.')}
        </p>
        <p>
          {t('Follow the')}{' '}
          <a
            href={link(routes.duplicateGuide.href())}
            data-funnel="guide_click"
            data-funnel-placement="guide"
          >
            {t('Strava duplicate-upload guide')}
          </a>{' '}
          {t(
            'to check whether an upload already succeeded, inspect your backups, and retry a confirmed duplicate.',
          )}
        </p>
      </section>
      <section id="questions" tabIndex={-1}>
        <h2>{t('Common questions')}</h2>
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
          <summary>{t('Is Stitch free to use?')}</summary>
          <p>
            {t(
              'Yes. Free to use, always. Previewing, downloading, and uploading through Stitch are all included. You can connect Strava to use your own activities or explore the example preview without an account.',
            )}
          </p>
        </details>
        <details>
          <summary>{t('Can I merge GPX, FIT, or TCX files directly?')}</summary>
          <p>
            {t('You can')}{' '}
            <a data-rmx-document href={link(routes.files.href())}>
              {t('merge original GPX tracks locally')}
            </a>{' '}
            {t(
              'with timestamps and coordinates. For FIT or TCX, sync each recording to Strava first. If you are using an',
            )}{' '}
            <a data-rmx-document href={link(routes.agents.href())}>
              {t('AI assistant')}
            </a>
            {t(', keep files and activity links out of the conversation.')}
          </p>
        </details>
        <details>
          <summary>{t('Can I combine a ride and a run?')}</summary>
          <p>
            {t(
              'No. Each stitch uses one exact sport type, so runs go with runs and rides go with rides. Mixed-sport sessions and simultaneous recordings from two devices are not supported.',
            )}
          </p>
        </details>
        <details>
          <summary>{t('Can I stitch indoor workouts or swims?')}</summary>
          <p>
            {t(
              'Yes, when Strava provides recorded timestamps. Stitch uses FIT if GPS is absent. It preserves available samples, but cannot recreate swimming lengths, strength sets, or data that Strava does not return. A manually entered duration alone is not a recorded timeline.',
            )}
          </p>
        </details>
        <details>
          <summary>{t('Will my private activities become public?')}</summary>
          <p>
            {t(
              'Stitch is privacy first. Your activity data and previews are available only to your connected account. Uploading creates a new Strava activity using your Strava account’s default visibility. Check that setting before uploading. Read',
            )}{' '}
            <a href={link(routes.privacy.href())}>{t('how Stitch handles your data')}</a>{' '}
            {t('for storage, backups, and disconnecting.')}
          </p>
          <p>
            {t(
              'Previews expire after 24 hours. Our interaction counts contain no activity data or identifiers that follow you between visits, and you can remove your connection and previews at any time.',
            )}
          </p>
        </details>
      </section>
    </GuideArticle>
  )
}
