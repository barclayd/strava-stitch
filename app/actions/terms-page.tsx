import { t, link, localeTag } from '../i18n/translate.ts'
import type { Handle } from 'remix/component'
import { BackToStitch, Shell } from '../ui/shell.tsx'
import { routes } from '../routes.ts'
import { publicPages, type PageSeo } from '../seo.ts'

export function TermsPage(handle: Handle<{ csrf: string; firstname?: string; seo: PageSeo }>) {
  return () => (
    <Shell {...handle.props} analyticsPage="terms">
      <main id="main" class="prose-page terms-page">
        <header>
          <BackToStitch firstname={handle.props.firstname} />
          <h1>{t('Terms of service')}</h1>
          <p class="terms-date">
            {t('Effective')}{' '}
            <time dateTime={publicPages.terms.updated}>
              {new Date(publicPages.terms.updated).toLocaleDateString(localeTag(), {
                dateStyle: 'long',
                timeZone: 'UTC',
              })}
            </time>
          </p>
          <p class="lead">
            {t(
              'Stitch is a free tool from Barksoft Ltd. for combining recordings of the same activity. You choose which parts to merge and whether to upload the result. Stitch never deletes your original activities.',
            )}
          </p>
        </header>
        <nav aria-label={t('On this page')}>
          <a href="#backups">{t('Before you upload')}</a>
          <a href="#assistants">{t('AI assistants')}</a>
          <a href="#contact">{t('Contact us')}</a>
        </nav>
        <h2>{t('Using Stitch')}</h2>
        <p>
          {t(
            'These terms apply when you use the Stitch website, local GPX merger, API or assistant tools. By using Stitch, you agree to these terms. If you disagree, please stop using the service. You can read our',
          )}{' '}
          <a href={link(routes.privacy.href())}>{t('privacy notice')}</a>{' '}
          {t('to see how we handle your data.')}
        </p>
        <p>
          {t(
            'Only connect your own Strava account and use recordings and photos you have permission to process. You keep your rights in your content. You give us permission to process it to provide the features you choose. Don’t try to access anyone else’s data, bypass permission checks or disrupt the service.',
          )}
        </p>
        <h2 id="backups">{t('Before you upload')}</h2>
        <p>
          {t(
            'Check the preview, including gaps, distance and times. Stitch can’t recreate missing samples. Strava may recalculate your statistics and applies your account’s default visibility to new uploads. Check that setting before you confirm.',
          )}
        </p>
        <p>
          <strong>{t('Keep a copy before removing anything.')}</strong>{' '}
          {t(
            'You can download the merged file and keep both originals. If you choose to replace the activities on Strava, you remove the originals yourself. Deletion can be permanent. Stitch can’t restore comments, kudos or every device field, and photos need to be added again manually.',
          )}
        </p>
        <p>
          {t(
            'Download and check your backups first. Previews expire after 24 hours, and a backup reconstructed from Strava may differ from the original device file. If an upload is pending or its status is unclear, check Strava and your preview before taking any further action.',
          )}
        </p>
        <h2 id="assistants">{t('AI assistants and local files')}</h2>
        <p>
          {t('The')}{' '}
          <a href={link(routes.agents.href())} data-rmx-document>
            {t('public assistant tools')}
          </a>{' '}
          {t(
            'use general information and fictional examples. They can’t read or change your Strava account. Keep private activity links, locations, files and credentials out of public tool requests. Check any advice against the actual recordings.',
          )}
        </p>
        <p>
          {t(
            'A separately authorised account connector can create private previews and check their status. Review',
          )}{' '}
          <a href={link(routes.privacy.href() + '#assistants')}>
            {t('what the assistant receives')}
          </a>{' '}
          {t(
            'before connecting. Only you can confirm an upload on Stitch. Your assistant provider’s terms apply when you use its service.',
          )}
        </p>
        <p>
          {t('The')}{' '}
          <a href={link(routes.files.href())} data-rmx-document>
            {t('local GPX merger')}
          </a>{' '}
          {t(
            'processes your files in your browser. Keep downloaded files secure because they can reveal where and when you exercised.',
          )}
        </p>
        <h2>{t('Availability and your rights')}</h2>
        <p>
          {t('Stitch is independent of Strava. The')}{' '}
          <a href="https://www.strava.com/legal/terms">{t('Strava terms of service')}</a>{' '}
          {t(
            'apply to your use of Strava. Changes to Strava or temporary outages may interrupt a merge or upload. Stitch is designed for reviewing recordings, so keep your own archive.',
          )}
        </p>
        <p>
          {t(
            'We take reasonable care in providing Stitch. If something goes wrong, contact us so we can investigate. Nothing in these terms limits your statutory rights or excludes any responsibility we can’t lawfully exclude.',
          )}
        </p>
        <h2>{t('Changes and ending use')}</h2>
        <p>
          {t(
            'We may update these terms to reflect changes to the service or the law. We’ll explain significant changes on the site before they take effect and update the date above. You can stop using Stitch at any time and',
          )}{' '}
          <a href={link(routes.privacy.href() + '#disconnect')}>
            {t('remove your connection and previews')}
          </a>
          .
        </p>
        <h2 id="contact">{t('Contact us')}</h2>
        <p>
          {t('Visit')} <a href={link(routes.support.href())}>{t('Stitch support')}</a>{' '}
          {t('or email')} <a href="mailto:admin@danbarclay.dev">admin@danbarclay.dev</a>{' '}
          {t(
            'for help or to raise a concern. Please leave passwords, access tokens and private files out of your message.',
          )}
        </p>
        <p>
          <a href="https://find-and-update.company-information.service.gov.uk/company/16059631">
            {t('Barksoft Ltd.')}
          </a>{' '}
          {t('is registered in England and Wales under company number 16059631.')}
        </p>
      </main>
    </Shell>
  )
}
