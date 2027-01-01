import { t, link } from '../i18n/translate.ts'
import type { Handle } from 'remix/component'
import { routes } from '../routes.ts'
import type { PageSeo } from '../seo.ts'
import { BackToStitch, Shell } from '../ui/shell.tsx'

type Props = { csrf: string; firstname?: string; seo: PageSeo }

export function SupportPage(handle: Handle<Props>) {
  return () => (
    <Shell {...handle.props} analyticsPage="support">
      <main id="main" class="prose-page terms-page">
        <header>
          <BackToStitch firstname={handle.props.firstname} />
          <h1>{t('Stitch support')}</h1>
          <p class="lead">
            {t('Need a hand with a merge? Email')}{' '}
            <a href="mailto:admin@danbarclay.dev">admin@danbarclay.dev</a>.
          </p>
          <p>
            {t(
              'Tell us which device you’re using, what you tried and any error message you saw. Please leave out passwords, access tokens, private routes and activity files.',
            )}
          </p>
        </header>
        <nav aria-label={t('On this page')}>
          <a href="#selection">{t('Activities')}</a>
          <a href="#upload">{t('Uploads')}</a>
          <a href="#backups">{t('Backups')}</a>
          <a href="#contact">{t('Contact')}</a>
        </nav>
        <h2 id="selection">{t('Why is an activity greyed out?')}</h2>
        <p>
          {t(
            'Choose two to eight recordings of the same sport that don’t overlap. A ride and a virtual ride count as different sports. Clear your selection to switch sports. If two devices recorded the same stretch,',
          )}{' '}
          <a data-rmx-document href={link(routes.duplicateGuide.href())}>
            {t('check for duplicates')}
          </a>{' '}
          {t('first.')}
        </p>
        <h2 id="upload">{t('My upload is still processing')}</h2>
        <p>
          {t(
            'Stitch checks the status automatically. Give Strava time to process the file, then check your activity list on Strava before trying again. If the merged activity is already there, you’re done.',
          )}
        </p>
        <h2 id="backups">{t('How do I keep my originals?')}</h2>
        <p>
          {t(
            'Save the merged file and leave your originals on Strava. If you decide to replace them, save and check your backups first. Stitch never deletes your activities. If you remove them in Strava, you may lose comments and kudos permanently.',
          )}
        </p>
        <p>
          {t('Follow the')}{' '}
          <a data-rmx-document href={link(routes.guide.href())}>
            {t('step-by-step guide')}
          </a>{' '}
          {t('or')} <a href={link(routes.video.href())}>{t('watch two rides become one')}</a>.
        </p>
        <h2 id="contact">{t('Contact and data requests')}</h2>
        <p>
          {t('For help, access to your data or a removal request, email')}{' '}
          <a href="mailto:admin@danbarclay.dev">admin@danbarclay.dev</a>
          {t('. You can also')}{' '}
          <a href={link(routes.appPrivacy.href())}>{t('manage your app privacy settings')}</a>{' '}
          {t('or remove your connection.')}
        </p>
        <p>
          {t('Stitch is operated by')}{' '}
          <a href="https://find-and-update.company-information.service.gov.uk/company/16059631">
            {t('Barksoft Ltd.')}
          </a>
          {t(', registered in England and Wales under company number 16059631.')}
        </p>
      </main>
    </Shell>
  )
}

export function AppPrivacyPage(handle: Handle<Props>) {
  return () => (
    <Shell {...handle.props} analyticsPage="appPrivacy">
      <main id="main" class="prose-page terms-page">
        <header>
          <BackToStitch firstname={handle.props.firstname} />
          <h1>{t('App privacy')}</h1>
          <p class="lead">
            {t(
              'Try the sample rides or merge GPX files on your device without connecting Strava. Your local files stay on your device unless you choose to share them.',
            )}
          </p>
        </header>
        <nav aria-label={t('On this page')}>
          <a href="#account">{t('Your data')}</a>
          <a href="#analytics">{t('Analytics')}</a>
          <a href="#disconnect">{t('Disconnect')}</a>
        </nav>
        <h2 id="account">{t('What’s linked to your account?')}</h2>
        <p>
          {t(
            'When you connect Strava, Stitch uses your first name and athlete ID to show your own activities. To build a preview, we use activity titles and descriptions, fitness data such as distance and cadence, available health data such as heart rate, and precise GPS locations along your route.',
          )}
        </p>
        <p>
          {t(
            'You can optionally allow full Strava profile access to choose a bike for a merged ride. Stitch uses the bike list for this choice and keeps the selection with your preview. You can upload without sharing the list.',
          )}
        </p>
        <p>
          {t(
            'Stitch keeps references to activity photos with the preview so you can back them up. Image files are held temporarily on your device. Map requests reveal the area you’re viewing to our hosting provider.',
          )}
        </p>
        <p>
          {t(
            'Previews expire after 24 hours. Stitch only uploads after you confirm. Your default Strava visibility applies to the new activity.',
          )}
        </p>
        <h2 id="analytics">{t('Turn off analytics')}</h2>
        <p>
          {t(
            'We count interactions such as taps, previews and upload outcomes to see where people get stuck. These events are kept for three months and aren’t linked to your identity. We don’t track you across other companies’ apps or websites.',
          )}
        </p>
        <p>
          {t('On iPhone or iPad, open the menu, choose')}{' '}
          <strong>{t('Privacy preferences')}</strong> {t('and turn on')}{' '}
          <strong>{t('Exclude this device from interaction counts')}</strong>
          {t('. On Android, open the menu and turn off')}{' '}
          <strong>{t('Anonymous analytics')}</strong>
          {t('. You can')}{' '}
          <a href={link(routes.privacy.href() + '#analytics')}>
            {t('change your browser preference')}
          </a>{' '}
          {t('separately.')}
        </p>
        <h2 id="disconnect">{t('Remove your connection and previews')}</h2>
        <p>
          {t('Open the account menu and choose')} <strong>{t('Remove connection')}</strong>{' '}
          {t('on iPhone or iPad, or')} <strong>{t('Disconnect Strava and remove my data')}</strong>{' '}
          {t(
            'on Android. Confirm the removal. This clears your connection and previews from Stitch. Your Strava activities and files you saved elsewhere stay where they are.',
          )}
        </p>
        <p>
          {t('You can also')}{' '}
          <a href={link(routes.privacy.href() + '#disconnect')}>{t('disconnect on the web')}</a>{' '}
          {t('or revoke access in')}{' '}
          <a href="https://www.strava.com/settings/apps">{t('Strava’s My Apps settings')}</a>.
        </p>
        <p>
          {t('To request a copy of your data or ask us to remove it, email')}{' '}
          <a href="mailto:admin@danbarclay.dev">admin@danbarclay.dev</a>
          {t('. Read the')} <a href={link(routes.privacy.href())}>{t('full privacy policy')}</a>{' '}
          {t('or visit')}{' '}
          <a href={link(routes.support.href() + '#contact')}>{t('Stitch support')}</a>{' '}
          {t('for company details.')}
        </p>
      </main>
    </Shell>
  )
}
