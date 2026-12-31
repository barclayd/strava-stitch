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
          <h1>Stitch support</h1>
          <p class="lead">
            Need a hand with a merge? Email{' '}
            <a href="mailto:admin@danbarclay.dev">admin@danbarclay.dev</a>.
          </p>
          <p>
            Tell us which device you’re using, what you tried and any error message you saw. Please
            leave out passwords, access tokens, private routes and activity files.
          </p>
        </header>
        <nav aria-label="On this page">
          <a href="#selection">Activities</a>
          <a href="#upload">Uploads</a>
          <a href="#backups">Backups</a>
          <a href="#contact">Contact</a>
        </nav>
        <h2 id="selection">Why is an activity greyed out?</h2>
        <p>
          Choose two to eight recordings of the same sport that don’t overlap. A ride and a virtual
          ride count as different sports. Clear your selection to switch sports. If two devices
          recorded the same stretch,{' '}
          <a data-rmx-document href={routes.duplicateGuide.href()}>
            check for duplicates
          </a>{' '}
          first.
        </p>
        <h2 id="upload">My upload is still processing</h2>
        <p>
          Stitch checks the status automatically. Give Strava time to process the file, then check
          your activity list on Strava before trying again. If the merged activity is already there,
          you’re done.
        </p>
        <h2 id="backups">How do I keep my originals?</h2>
        <p>
          Save the merged file and leave your originals on Strava. If you decide to replace them,
          save and check your backups first. Stitch never deletes your activities. If you remove
          them in Strava, you may lose comments and kudos permanently.
        </p>
        <p>
          Follow the{' '}
          <a data-rmx-document href={routes.guide.href()}>
            step-by-step guide
          </a>{' '}
          or <a href={routes.video.href()}>watch two rides become one</a>.
        </p>
        <h2 id="contact">Contact and data requests</h2>
        <p>
          For help, access to your data or a removal request, email{' '}
          <a href="mailto:admin@danbarclay.dev">admin@danbarclay.dev</a>. You can also{' '}
          <a href={routes.appPrivacy.href()}>manage your app privacy settings</a> or remove your
          connection.
        </p>
        <p>
          Stitch is operated by{' '}
          <a href="https://find-and-update.company-information.service.gov.uk/company/16059631">
            Barksoft Ltd.
          </a>
          , registered in England and Wales under company number 16059631.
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
          <h1>App privacy</h1>
          <p class="lead">
            Try the sample rides or merge GPX files on your device without connecting Strava. Your
            local files stay on your device unless you choose to share them.
          </p>
        </header>
        <nav aria-label="On this page">
          <a href="#account">Your data</a>
          <a href="#analytics">Analytics</a>
          <a href="#disconnect">Disconnect</a>
        </nav>
        <h2 id="account">What’s linked to your account?</h2>
        <p>
          When you connect Strava, Stitch uses your first name and athlete ID to show your own
          activities. To build a preview, we use activity titles and descriptions, fitness data such
          as distance and cadence, available health data such as heart rate, and precise GPS
          locations along your route.
        </p>
        <p>
          You can optionally allow full Strava profile access to choose a bike for a merged ride.
          Stitch uses the bike list for this choice and keeps the selection with your preview. You
          can upload without sharing the list.
        </p>
        <p>
          Stitch keeps references to activity photos with the preview so you can back them up. Image
          files are held temporarily on your device. Map requests reveal the area you’re viewing to
          our hosting provider.
        </p>
        <p>
          Previews expire after 24 hours. Stitch only uploads after you confirm. Your default Strava
          visibility applies to the new activity.
        </p>
        <h2 id="analytics">Turn off analytics</h2>
        <p>
          We count interactions such as taps, previews and upload outcomes to see where people get
          stuck. These events are kept for three months and aren’t linked to your identity. We don’t
          track you across other companies’ apps or websites.
        </p>
        <p>
          On iPhone or iPad, open the menu, choose <strong>Privacy preferences</strong> and turn on{' '}
          <strong>Exclude this device from interaction counts</strong>. On Android, open the menu
          and turn off <strong>Anonymous analytics</strong>. You can{' '}
          <a href={routes.privacy.href() + '#analytics'}>change your browser preference</a>{' '}
          separately.
        </p>
        <h2 id="disconnect">Remove your connection and previews</h2>
        <p>
          Open the account menu and choose <strong>Remove connection</strong> on iPhone or iPad, or{' '}
          <strong>Disconnect Strava and remove my data</strong> on Android. Confirm the removal.
          This clears your connection and previews from Stitch. Your Strava activities and files you
          saved elsewhere stay where they are.
        </p>
        <p>
          You can also <a href={routes.privacy.href() + '#disconnect'}>disconnect on the web</a> or
          revoke access in{' '}
          <a href="https://www.strava.com/settings/apps">Strava’s My Apps settings</a>.
        </p>
        <p>
          To request a copy of your data or ask us to remove it, email{' '}
          <a href="mailto:admin@danbarclay.dev">admin@danbarclay.dev</a>. Read the{' '}
          <a href={routes.privacy.href()}>full privacy policy</a> or visit{' '}
          <a href={routes.support.href() + '#contact'}>Stitch support</a> for company details.
        </p>
      </main>
    </Shell>
  )
}
