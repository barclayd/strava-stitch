import { publicOrigin, type PageSeo } from '../seo.ts'
import { mergeVideo } from '../merge-video.ts'
import { link, localeTag, t } from './translate.ts'
import { current } from './source.ts'

export function localSeo(seo: PageSeo): PageSeo {
  if (current() === 'en') return seo
  const url = (value: string) => {
    if (value.startsWith(publicOrigin + '/images/')) {
      return value.replace(
        /\/images\/((?:merge-guide(?:-social)?|stitch-social)\.png)$/,
        '/images/' + current() + '/$1',
      )
    }
    return publicOrigin + link(value.slice(publicOrigin.length))
  }
  const structuredData =
    seo.structuredData &&
    JSON.parse(
      JSON.stringify(seo.structuredData, (key, value) => {
        if (typeof value !== 'string') return value
        if (key === 'inLanguage') return localeTag()
        if (key === 'transcript')
          return mergeVideo.chapters.map((chapter) => t(chapter.text)).join(' ')
        if (value.startsWith(publicOrigin + '/') && !value.startsWith(publicOrigin + '/#'))
          return url(value)
        // Keep schema.org identifiers, dates, the publisher and external links intact.
        if (value === 'Stitch' || value === 'Barksoft Ltd.' || value === 'Dan Barclay') return value
        if (
          ['name', 'description', 'headline', 'text', 'operatingSystem'].includes(key) ||
          /^\d+$/.test(key)
        )
          return t(value)
        return value
      }),
    )
  return {
    ...seo,
    canonical: url(seo.canonical),
    image: url(seo.image),
    title: t(seo.title),
    description: t(seo.description),
    imageAlt: t(seo.imageAlt),
    structuredData,
  }
}
