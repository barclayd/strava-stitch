import { imperial } from '../i18n/translate.ts'
import { localeTag, link } from '../i18n/translate.ts'
import { current } from '../i18n/source.ts'
import { languages, locales } from '../i18n/languages.ts'
import { pageLink } from '../i18n/routes.ts'
import { localSeo } from '../i18n/metadata.ts'
import { publicOrigin } from '../seo.ts'
import { interactiveMessages } from '../i18n/messages.ts'
import type { Handle, RemixNode } from 'remix/component'
import { css, unsafeHTML } from 'remix/component'
import { entryHref, entryPreloads, type ClientFeatures } from '../assets.ts'
import { guideAuthor, indexRobots, noIndex, serializeJsonLd, type PageSeo } from '../seo.ts'
import type { AnalyticsPage } from '../analytics.ts'
import { runtime } from '../data/runtime.ts'

export interface DocumentProps {
  children?: RemixNode
  head?: RemixNode
  title?: string
  seo?: PageSeo
  clientFeatures?: ClientFeatures
  analyticsPage?: AnalyticsPage
}
export function Document(handle: Handle<DocumentProps>) {
  return () => {
    const {
      children,
      head,
      title = 'Stitch',
      seo: original,
      clientFeatures,
      analyticsPage,
    } = handle.props
    const seo = original && localSeo(original)
    const lang = current()
    const isVideo = seo?.type === 'video.other'
    return (
      <html lang={localeTag()} data-units={imperial() ? 'mi' : undefined}>
        <head>
          <meta charSet="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <meta name="color-scheme" content="light" />
          <meta name="theme-color" content="#345e51" />
          <meta name="robots" content={seo?.indexable ? indexRobots : noIndex} />
          {seo && (
            <>
              <meta name="description" content={seo.description} />
              <link rel="canonical" href={seo.canonical} />
              {original &&
                languages.map((code) => (
                  <link
                    key={code}
                    rel="alternate"
                    hrefLang={code}
                    href={
                      publicOrigin + pageLink(original.canonical.slice(publicOrigin.length), code)
                    }
                  />
                ))}
              {original && <link rel="alternate" hrefLang="x-default" href={original.canonical} />}
              {seo.indexable && (
                <>
                  <link
                    rel="api-catalog"
                    href="/.well-known/api-catalog"
                    type="application/linkset+json"
                  />
                  <link
                    rel="service-desc"
                    href="/openapi.json"
                    type="application/vnd.oai.openapi+json"
                  />
                  <link rel="service-doc" href={link('/agents')} type="text/html" />
                </>
              )}
              <meta property="og:title" content={seo.title} />
              <meta property="og:description" content={seo.description} />
              <meta property="og:type" content={seo.type} />
              <meta property="og:url" content={seo.canonical} />
              <meta property="og:site_name" content="Stitch" />
              <meta property="og:locale" content={locales[lang].replace('-', '_')} />
              <meta property="og:image" content={seo.image} />
              <meta property="og:image:secure_url" content={seo.image} />
              <meta property="og:image:type" content={isVideo ? 'image/jpeg' : 'image/png'} />
              <meta property="og:image:width" content={isVideo ? '1920' : '1200'} />
              <meta property="og:image:height" content={isVideo ? '1080' : '630'} />
              <meta property="og:image:alt" content={seo.imageAlt} />
              <meta name="twitter:card" content="summary_large_image" />
              <meta name="twitter:title" content={seo.title} />
              <meta name="twitter:description" content={seo.description} />
              <meta name="twitter:image" content={seo.image} />
              <meta name="twitter:image:alt" content={seo.imageAlt} />
              {seo.type === 'article' && <meta name="author" content={guideAuthor} />}
              {seo.modified && <meta property="article:modified_time" content={seo.modified} />}
              {seo.structuredData && (
                <script
                  type="application/ld+json"
                  innerHTML={unsafeHTML(serializeJsonLd(seo.structuredData))}
                />
              )}
            </>
          )}
          <link
            data-rmx-key="site-font"
            rel="preload"
            href="/fonts/dm-sans.woff2"
            as="font"
            type="font/woff2"
            crossOrigin="anonymous"
          />
          <link
            data-rmx-key="site-icon-png"
            rel="icon"
            type="image/png"
            sizes="96x96"
            href="/favicon-96.png?v=2"
          />
          <link
            data-rmx-key="site-icon"
            rel="icon"
            type="image/svg+xml"
            sizes="any"
            href="/favicon.svg?v=2"
          />
          <link
            data-rmx-key="site-touch-icon"
            rel="apple-touch-icon"
            sizes="180x180"
            href="/apple-touch-icon.png?v=2"
          />
          <title data-rmx-key="page-title">{seo?.title ?? title}</title>
          {head}
          {seo?.type === 'article' && (
            <script data-rmx-key="guide-reader" src="/client/guide-reader.js" defer></script>
          )}
          {(clientFeatures ? entryPreloads[clientFeatures] : []).map((href) => (
            <link
              key={href}
              data-rmx-key={`modulepreload:${href}`}
              rel="modulepreload"
              href={href}
            />
          ))}
          {analyticsPage && (
            <script data-rmx-key="language-menu" type="module" src="/client/language.js"></script>
          )}
          {lang !== 'en' && clientFeatures && (
            <script
              id="stitch-copy"
              type="application/json"
              innerHTML={unsafeHTML(serializeJsonLd(interactiveMessages(lang)))}
            />
          )}
          {clientFeatures && (
            <script data-rmx-key="client-runtime" type="module" src={entryHref}></script>
          )}
          {analyticsPage && runtime().analytics.enabled && (
            <>
              <meta
                data-rmx-key="analytics-context"
                name="stitch-analytics"
                content={analyticsPage}
                data-render={crypto.randomUUID()}
              />
              <script
                data-rmx-key="site-analytics"
                type="module"
                src="/client/analytics.js"
              ></script>
            </>
          )}
          {clientFeatures && clientFeatures !== 'files' && clientFeatures !== 'agents' && (
            <link data-rmx-key="map-styles" rel="stylesheet" href="/maps/maplibre.css" />
          )}
          {/* Keep this keyed stylesheet last so frame reconciliation neither replaces nor moves it. */}
          <link data-rmx-key="site-styles" rel="stylesheet" href="/styles.css" />
        </head>
        <body mix={css({ margin: 0 })}>{children}</body>
      </html>
    )
  }
}
