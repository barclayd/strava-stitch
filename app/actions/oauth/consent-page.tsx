import { t } from '../../i18n/translate.ts'
import type { Handle } from 'remix/component'
import { Alert, Shell } from '../../ui/shell.tsx'
import { StravaConnect } from '../../ui/strava.tsx'
import { routes } from '../../routes.ts'

export type ConsentClient = {
  name: string
  verified: boolean
  redirectHost: string
  loopback: boolean
}

export function ConsentPage(
  handle: Handle<{
    csrf: string
    firstname?: string
    client: ConsentClient
    handle?: string
    error?: string
  }>,
) {
  return () => {
    const { client, firstname, csrf } = handle.props
    return (
      <Shell csrf={csrf} firstname={firstname} title={t('Connect an assistant — Stitch')}>
        <main id="main" class="prose-page consent-page">
          <h1>
            {t('Allow')} {client.name} {t('to use Stitch?')}
          </h1>
          <Alert message={handle.props.error} />
          <p class="lead">
            {client.name}{' '}
            {t(
              'is asking to create private Stitch previews from your Strava activities. You still review every preview and confirm every upload yourself.',
            )}
          </p>
          <dl class="consent-client">
            <div>
              <dt>{t('App')}</dt>
              <dd>
                {client.name}
                {!client.verified && <span> {t('(name supplied by the app, not verified)')}</span>}
              </dd>
            </div>
            <div>
              <dt>{t('Returns you to')}</dt>
              <dd>{client.redirectHost}</dd>
            </div>
          </dl>
          {client.loopback && (
            <p class="alert" role="note">
              {t(
                'This app runs on your own computer. Only continue if you started this connection yourself, for example from Claude Code.',
              )}
            </p>
          )}
          <div class="consent-scope">
            <section>
              <h2>{t('It can')}</h2>
              <ul>
                <li>{t('Read the activities you name, to build a private 24-hour preview')}</li>
                <li>{t('See your recent previews and whether their upload has finished')}</li>
              </ul>
            </section>
            <section>
              <h2>{t('It can’t')}</h2>
              <ul>
                <li>{t('Upload, edit or delete anything on Strava')}</li>
                <li>{t('Download your GPS routes, backups or photos')}</li>
                <li>{t('See your Strava password or tokens')}</li>
              </ul>
            </section>
          </div>
          {handle.props.handle ? (
            <>
              <form
                data-rmx-document
                method="post"
                action={routes.oauth.decide.href()}
                class="consent-actions"
              >
                <input type="hidden" name="_csrf" value={csrf} />
                <input type="hidden" name="handle" value={handle.props.handle} />
                <button class="button button-dark" type="submit" name="decision" value="allow">
                  {t('Allow')}
                </button>
                <button class="button button-outline" type="submit" name="decision" value="deny">
                  {t('Cancel')}
                </button>
              </form>
              <p class="muted">
                {t('Signed in as')} {firstname}
                {t(
                  '. Access ends when you remove your Stitch connection, or after two weeks without use.',
                )}
              </p>
            </>
          ) : (
            <form data-rmx-document method="post" action={routes.auth.connect.href()}>
              <p>{t('Connect Strava first. You’ll come back here to decide.')}</p>
              <input type="hidden" name="_csrf" value={csrf} />
              <StravaConnect source="assistant" />
            </form>
          )}
        </main>
      </Shell>
    )
  }
}

export function ConsentError(handle: Handle<{ csrf: string; message: string }>) {
  return () => (
    <Shell csrf={handle.props.csrf} title={t('Connection problem — Stitch')}>
      <main id="main" class="prose-page">
        <h1>{t('This connection request can’t continue.')}</h1>
        <p class="lead">{handle.props.message}</p>
        <p>{t('Start again from your assistant.')}</p>
      </main>
    </Shell>
  )
}
