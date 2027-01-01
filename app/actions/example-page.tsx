import { t, link } from '../i18n/translate.ts'
import type { Handle } from 'remix/component'
import { Shell } from '../ui/shell.tsx'
import { ExampleFlow, type ExamplePreview } from './public/example-flow.tsx'
import { routes } from '../routes.ts'

export function ExamplePage(handle: Handle<{ csrf: string; example: ExamplePreview }>) {
  return () => {
    const { sample } = handle.props.example
    return (
      <Shell
        csrf={handle.props.csrf}
        title={sample ? sample.heading + ' — Stitch' : t('Explore an example stitch — Stitch')}
        clientFeatures="example"
        analyticsPage="example"
      >
        <main id="main" class="main-content review-main">
          <a data-rmx-document class="back-link" href={link(routes.home.href())}>
            {t('← Back to Stitch')}
          </a>
          <div class="review-heading">
            <div>
              <h1>{sample?.heading ?? t('Every part, together.')}</h1>
              <p>
                {sample?.intro ??
                  t(
                    'Explore a sample ride, review the pause, and make the title and story your own.',
                  )}
              </p>
            </div>
          </div>
          <ExampleFlow {...handle.props} initialStep={1} />
        </main>
      </Shell>
    )
  }
}
