import { t, link } from '../i18n/translate.ts'
import type { Handle } from 'remix/component'
import { BackToStitch, Shell } from '../ui/shell.tsx'
import { routes } from '../routes.ts'
import type { PageSeo } from '../seo.ts'

export function PrivacyPage(
  handle: Handle<{ csrf: string; firstname?: string; seo: PageSeo; analyticsOptOut: boolean }>,
) {
  return () => (
    <Shell {...handle.props} title={t('Your data — Stitch')} analyticsPage="privacy">
      <main id="main" class="prose-page">
        <BackToStitch firstname={handle.props.firstname} />
        <h1>
          {t('Your activities.')}
          <br />
          {t('Your data.')}
        </h1>
        <p class="lead">
          {t(
            'Privacy first, at every step. Stitch uses your Strava activities to create the combined activity you ask for. Your activities and previews are shown only to your connected account, and nothing uploads until you explicitly confirm.',
          )}
        </p>
        <p>
          {t(
            'Stitch is operated by Barksoft Ltd. and is free to use, always. It is an independent application and is not developed or endorsed by Strava.',
          )}
        </p>
        <h2>{t('AI assistants and local files')}</h2>
        <p>
          {t(
            'The public Stitch API and MCP server provide guidance and synthetic examples. They cannot read your Strava account, upload activities or delete them. Keep private files, activity links and credentials out of chat. Your assistant provider applies its own privacy terms. We count successful tool calls using fixed labels without recording prompts or arguments in analytics.',
          )}
        </p>
        <p>
          {t('When you')}{' '}
          <a data-rmx-document href={link(routes.files.href())}>
            {t('merge GPX files locally')}
          </a>
          {t(
            ', the browser reads the files and creates the download on this device. Stitch receives no file contents, filenames or coordinates from this tool. The downloaded file contains location data.',
          )}
        </p>
        <h2 id="mobile">{t('Using the mobile apps')}</h2>
        <p>
          {t('See')}{' '}
          <a href={link(routes.appPrivacy.href())}>{t('app privacy and your choices')}</a>{' '}
          {t(
            'for a summary of what we collect and how to change your settings on iPhone, iPad or Android.',
          )}
        </p>
        <p>
          {t(
            'When you connect from the iOS or Android app, you approve access in your browser. Stitch keeps your Strava tokens on the server. The iOS Keychain or Android Keystore protects a separate Stitch session on your device. This session ends after 90 days of inactivity or 12 months from sign-in, whichever comes first. Signing out ends the session on that device. Removing the connection signs you out on all devices.',
          )}
        </p>
        <p>
          {t(
            'The apps process local GPX files on your device. Preview photos are temporary. Save and check your backups before removing any originals. Files you export to another app or storage provider are under your control and can contain private locations and photos.',
          )}
        </p>
        <h2>{t('What we access')}</h2>
        <p>
          {t(
            'With your permission, Stitch uses Strava’s API to read your profile and activities, including GPS data from private activities and available elevation, heart rate, cadence, distance, and temperature samples. Upload permission lets Stitch create an activity after you explicitly confirm. Strava does not provide activity deletion through its API.',
          )}
        </p>
        <p>
          {t(
            'Choosing a bike is optional. Strava requires full profile access to share your bike list. We use the list to show your bikes and apply your choice to the new ride. We don’t store the full profile or bike list. Your selection stays with the encrypted preview.',
          )}
        </p>
        <h2>{t('What we keep')}</h2>
        <p>
          {t(
            'Cloudflare hosts Stitch and its encrypted storage. We keep your athlete ID, first name, permissions, and encrypted access and refresh tokens to maintain your connection until you remove it. Your browser stores an essential session cookie. Signed-in sessions end after 90 days of inactivity or 12 months from sign-in, whichever comes first. Anonymous sessions last up to 7 days. Stitch previews and their activity data become unavailable after 24 hours and are purged by hourly maintenance. You can download your stitched GPX or FIT and a backup bundle containing reconstructed originals.',
          )}
        </p>
        <p>
          {t(
            'Photo backups retrieve available images from Strava through Stitch. Photo references are encrypted with the preview on our server; image files are kept in this browser, not in our server storage. Browser copies are available during the 24-hour preview and expired copies are cleared when you next use this feature. Signing out or removing your connection clears browser copies when JavaScript and browser storage are available. Your downloaded ZIP files remain on your device. You can also clear browser copies in your browser’s site data settings. Browser storage can be cleared by the browser, so download and check your files before removing originals. Photos must be added to the new activity manually.',
          )}
        </p>
        <p>
          {t(
            'Stitch has no advertising and no built-in AI. Strava may collect and use API usage information for its business purposes, including improving its services, support, and checking compliance. See the',
          )}{' '}
          <a href="https://www.strava.com/legal/privacy">{t('Strava Privacy Policy')}</a>{' '}
          {t('for Strava’s own processing of your information.')}
        </p>
        <h2 id="assistants">{t('Connecting an assistant')}</h2>
        <p>
          {t(
            'You can choose to connect an AI assistant, such as Claude, to Stitch. You approve each assistant on Stitch, and it can only create previews from the activities it names and check their progress. It cannot upload, edit, or delete anything on Strava. For each preview, Stitch gives the assistant the activities’ names, start times, distances and moving times, the combined totals, the gaps between them, and a link to the preview. It never sends GPS routes, sensor samples, photos, backups, or your Strava tokens. The assistant’s provider handles what it receives under its own terms. An approval ends after two weeks without use, or straight away when you remove your Stitch connection.',
          )}
        </p>
        <h2>{t('Language preferences')}</h2>
        <p>
          {t(
            'We use your browser language to suggest a translation. A session cookie keeps the site in the same language while you connect to Strava. If you choose a language or dismiss the suggestion, we remember your choice in a cookie for one year. Analytics include the displayed language and language choices, never your browser’s language list.',
          )}
        </p>
        <p>
          {t(
            'We count page performance by device type and language. Your unit preference is saved on this device.',
          )}
        </p>
        <h2 id="analytics">{t('Understanding how Stitch is used')}</h2>
        <p>
          {t(
            'We use Cloudflare Analytics Engine to count page views, button clicks, successful Strava connections, selection problems, previews, downloads and upload outcomes. We use fixed labels for errors, processing time ranges, file format, backups and bike assignment. We also record a broad device category (mobile, desktop, tablet, or unknown), inferred from browser headers, to understand which experience needs improvement. We do not store those headers in analytics. The mobile apps report iOS or Android with the same event labels. You can turn off analytics separately in each app. Events do not contain your identity, IP address, activity details, descriptions, GPS data, search terms, or full URLs. We do not use tracking cookies or identifiers to follow you between visits. Events are kept for three months.',
          )}
        </p>
        <p>
          {t(
            'The homepage loads YouTube only when you press Play. We count video starts and finishes. If you connect to Strava from the same page after playback starts, we count that too. We keep a yes or no flag with the pending connection request for up to ten minutes.',
          )}
        </p>
        <p>
          {t(
            'For up to 30 minutes we use your existing session to remember a broad referral category (such as Google or YouTube) and the last Stitch guide you visited. These labels can accompany a private preview until it expires. We count its final outcome at expiry, including downloads without uploads. We also count uploads from assistant previews. No referral address or bike identifier goes into analytics.',
          )}
        </p>
        <p>
          {t(
            'We honour your browser’s Do Not Track and Global Privacy Control signals. Cloudflare still processes ordinary network requests to host and protect the service.',
          )}
        </p>
        <div class="analytics-preference">
          <h3>{t('Interaction counts for this browser')}</h3>
          <p>
            {t(
              'Exclude this browser when testing Stitch, or whenever you prefer not to be counted. This stops page, click, video, connection, preview, download and upload events from this browser.',
            )}
          </p>
          <p>
            {t(
              'We save your analytics exclusion preference in a cookie for one year. It contains no identifier, stays in place when you sign out, and can be removed here at any time. Set it separately in each browser or device you use.',
            )}
          </p>
          <p role="status">
            {handle.props.analyticsOptOut
              ? t('This browser is excluded from interaction counts.')
              : t('This browser follows your Do Not Track and Global Privacy Control settings.')}
          </p>
          <form data-rmx-document method="post" action={routes.analyticsPreference.href()}>
            <input type="hidden" name="_csrf" value={handle.props.csrf} />
            <button
              type="submit"
              class="button button-outline"
              name="analytics"
              value={handle.props.analyticsOptOut ? 'include' : 'exclude'}
            >
              {handle.props.analyticsOptOut
                ? t('Remove this browser’s exclusion')
                : t('Exclude this browser')}
            </button>
          </form>
          <p>{t('Removing the exclusion still respects your browser’s privacy settings.')}</p>
        </div>
        <h2>{t('Maps and your routes')}</h2>
        <p>
          {t(
            'Street maps use OpenStreetMap data hosted with Stitch on Cloudflare. Your browser draws your activity routes over that background; we do not send your route, title or description to a separate map provider. Map requests still reveal the area being viewed to our hosting provider, which processes ordinary requests to deliver the service.',
          )}
        </p>
        <h2>{t('What a backup contains')}</h2>
        <p>
          {t(
            'GPX and FIT files contain original timestamps and available GPS, elevation, and supported sensor data from Strava, at the precision each format supports. Sport details are included in the backup bundle. These are reconstructed files, not the original files from your device. Photos, comments, kudos, original laps, pool lengths, workout sets, power, and device metadata are not transferred. Strava may recalculate distance, moving time, and elevation when importing.',
          )}
        </p>
        <h2>{t('Uploading and visibility')}</h2>
        <p>
          {t(
            'Uploads use your Strava account’s default activity visibility. Stitch cannot choose “Only You” through Strava’s documented upload API. Review your default privacy setting before uploading.',
          )}
        </p>
        <h2 id="disconnect">{t('Disconnect whenever you like')}</h2>
        <p>
          {t(
            'Remove your connection data and previews from Stitch below. You will see a confirmation when removal completes. To revoke Strava authorization as well, visit',
          )}{' '}
          <a href="https://www.strava.com/settings/apps">{t('Strava → Settings → My Apps')}</a>
          {t(
            '. Stitch also receives Strava’s deauthorization events and verifies revoked access before removing the connection and previews. Files you have downloaded remain on your device.',
          )}
        </p>
        {handle.props.firstname && (
          <form data-rmx-document method="post" action={routes.auth.disconnect.href()}>
            <input type="hidden" name="_csrf" value={handle.props.csrf} />
            <button type="submit" class="button button-outline">
              {t('Remove my data from Stitch')}
            </button>
          </form>
        )}
        <h2 id="support">{t('Support & data requests')}</h2>
        <p>
          {t('Visit')} <a href={link(routes.support.href())}>{t('Stitch support')}</a>{' '}
          {t('or email Barksoft Ltd. at')}{' '}
          <a href="mailto:admin@danbarclay.dev">admin@danbarclay.dev</a>{' '}
          {t(
            'for help with Stitch, access to your stored data, or removal requests. Please do not send passwords, access tokens, or private activity files in your first message. For settings and activities held by Strava, visit',
          )}{' '}
          <a href="https://www.strava.com/settings">{t('your Strava account')}</a>.
        </p>
      </main>
    </Shell>
  )
}
