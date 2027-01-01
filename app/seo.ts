import { languages } from './i18n/languages.ts'
import { localizedPath } from './i18n/paths.ts'
import { mergeVideo } from './merge-video.ts'

// Public search identity is fixed; never derive canonical URLs from request headers or activity data.
export const publicOrigin = 'https://stravastitch.com'
export const guideAuthor = 'Dan Barclay'
export const guideUpdated = '2026-12-29'
export const guideHeading = 'How to merge Strava activities on your phone or computer'
export const publicPages = {
  home: {
    path: '/',
    title: 'Combine Strava Activities for Free | Stitch',
    description:
      'Already on Strava? Merge two to eight activities on your phone for free. Preview without exporting files or installing an app. Upload only when you confirm.',
    image: '/images/stitch-social.png',
    imageAlt:
      'Stitch: Combine your Strava activities in seconds. Free to use, always. Two activities with the pause preserved.',
  },
  guide: {
    path: '/guides/merge-strava-activities',
    title: 'How to Merge Strava Activities on Your Phone or Computer | Stitch',
    description:
      'Merge two to eight Strava activities for free on iPhone, Android or desktop. Follow the screenshots to check gaps, download GPX or FIT, or upload to Strava.',
    image: '/images/merge-guide-social.png',
    imageAlt: 'Two separate activities become one, with the pause between them preserved.',
  },
  video: {
    path: '/videos/merge-strava-activities',
    title: 'How to Merge Two Strava Activities into One Ride | Stitch Video',
    description:
      'Watch two recordings become one 26.5 km ride on Strava. See how to preview the gap, back up the originals and upload the merged activity with Stitch.',
    image: '/images/merge-video.jpg',
    imageAlt: 'One ride, two saves? A phone shows two recordings of 13.53 km and 12.98 km.',
  },
  agents: {
    path: '/agents',
    title: 'Merge Strava Activities with an AI Assistant | Stitch MCP',
    description:
      'Ask Claude, Codex, ChatGPT or Gemini how to combine split runs and rides with Stitch. Check the merge rules, try a sample and finish privately on your phone.',
    image: '/images/merge-guide-social.png',
    imageAlt: 'Two separate activities become one, with the pause between them preserved.',
  },
  files: {
    path: '/merge-gpx',
    title: 'Merge GPX Files Privately on Your Phone or Computer | Stitch',
    description:
      'Combine two to eight consecutive GPX recordings into one file for free. Check the gaps and download the result. Your original files stay in this browser.',
    image: '/images/merge-guide-social.png',
    imageAlt: 'Two track segments with a gap between them.',
  },
  terms: {
    path: '/terms',
    title: 'Terms of Service | Stitch',
    description:
      'Read the terms for using Stitch, including how to review a merge, protect your originals, work with an assistant and contact Barksoft Ltd.',
    image: '/images/stitch-social.png',
    imageAlt: 'Stitch combines two activities with the pause preserved.',
    updated: '2026-12-14',
  },
  privacy: {
    path: '/privacy',
    title: 'Privacy, Your Data & Support | Stitch',
    description:
      'Privacy first: how Stitch protects your activities, keeps previews private, handles uploads and backups, and lets you remove your data. Support from Barksoft Ltd.',
    image: '/images/stitch-social.png',
    imageAlt:
      'Stitch: Combine your Strava activities in seconds. Free to use, always. Two activities with the pause preserved.',
  },
  support: {
    path: '/support',
    title: 'Stitch Support & Contact',
    description:
      'Get help choosing activities, checking an upload or recovering a backup. Contact Barksoft Ltd. about Stitch on iPhone, iPad, Android or the web.',
    image: '/images/stitch-social.png',
    imageAlt: 'Two recordings combined into one activity in Stitch.',
  },
  appPrivacy: {
    path: '/app-privacy',
    title: 'App Privacy & Your Choices | Stitch',
    description:
      'See which data Stitch uses when you connect Strava, what stays on your device, and how to turn off analytics, remove your connection or request your data.',
    image: '/images/stitch-social.png',
    imageAlt: 'Two recordings combined into one activity in Stitch.',
  },
  ...guideTopics,
} as const
export type PublicPage = keyof typeof publicPages
export type PageSeo = {
  title: string
  description: string
  canonical: string
  image: string
  imageAlt: string
  type: 'website' | 'article' | 'video.other'
  modified?: string
  indexable: boolean
  structuredData?: Record<string, unknown>
}
export const noIndex = 'noindex, nofollow'
export const indexRobots = 'index, follow, max-image-preview:large'
export function isPublicPath(path: string): boolean {
  return Object.values(publicPages).some((page) => page.path === path)
}
export function canIndex(url: URL, personalized = false): boolean {
  return url.origin === publicOrigin && isPublicPath(url.pathname) && !url.search && !personalized
}
export function pageSeo(page: PublicPage, url: URL, personalized = false): PageSeo {
  const value = publicPages[page]
  const article = page === 'guide' || page in guideTopics
  return {
    ...value,
    canonical: publicOrigin + value.path,
    image: publicOrigin + value.image,
    type: article ? 'article' : page === 'video' ? 'video.other' : 'website',
    modified: article
      ? (page === 'guide' ? guideUpdated : guideTopics[page as GuideTopic].updated) +
        'T00:00:00+00:00'
      : undefined,
    indexable: canIndex(url, personalized),
    structuredData:
      page === 'home'
        ? homeSchema()
        : page === 'video'
          ? videoSchema()
          : page === 'agents' || page === 'files'
            ? toolSchema(page)
            : article
              ? guideSchema(page as 'guide' | GuideTopic)
              : undefined,
  }
}
// JSON-LD is raw text inside a script element, so a literal closing tag must never be possible.
export function serializeJsonLd(value: Record<string, unknown>): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
}
const publisher = {
  '@type': 'Organization',
  '@id': publicOrigin + '/#organization',
  name: 'Barksoft Ltd.',
  url: publicOrigin + publicPages.support.path,
}
function homeSchema(): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      publisher,
      application(),
      {
        '@type': 'WebSite',
        '@id': publicOrigin + '/#website',
        mainEntity: { '@id': publicOrigin + '/#app' },
        name: 'Stitch',
        url: publicOrigin + '/',
        description: publicPages.home.description,
        publisher: { '@id': publisher['@id'] },
        inLanguage: 'en-GB',
      },
    ],
  }
}
function application() {
  return {
    '@type': 'WebApplication',
    '@id': publicOrigin + '/#app',
    name: 'Stitch',
    url: publicOrigin + '/',
    description: publicPages.home.description,
    applicationCategory: 'SportsApplication',
    operatingSystem: 'Web browser',
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'GBP' },
    publisher: { '@id': publisher['@id'] },
    featureList: [
      'Merge two to eight activities of the same sport',
      'Preview time gaps',
      'GPX and FIT export',
      'Merge local GPX files',
    ],
    subjectOf: [publicPages.guide, publicPages.agents, publicPages.video].map((page) => ({
      '@id': publicOrigin + page.path,
    })),
  }
}
function toolSchema(key: 'agents' | 'files') {
  const page = publicPages[key],
    url = publicOrigin + page.path
  return {
    '@context': 'https://schema.org',
    '@graph': [
      publisher,
      application(),
      {
        '@type': 'WebPage',
        '@id': url,
        url,
        name: page.title,
        description: page.description,
        inLanguage: 'en-GB',
        about: { '@id': publicOrigin + '/#app' },
        isPartOf: { '@id': publicOrigin + '/#website' },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Stitch', item: publicOrigin + '/' },
          {
            '@type': 'ListItem',
            position: 2,
            name: key === 'agents' ? 'AI assistants' : 'Merge GPX files',
            item: url,
          },
        ],
      },
    ],
  }
}
function videoSchema(): Record<string, unknown> {
  const url = publicOrigin + publicPages.video.path
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'VideoObject',
        '@id': url + '#video',
        mainEntityOfPage: url,
        name: mergeVideo.title,
        description: publicPages.video.description,
        thumbnailUrl: publicOrigin + publicPages.video.image,
        uploadDate: mergeVideo.published,
        duration: mergeVideo.duration,
        embedUrl: mergeVideo.embed,
        sameAs: mergeVideo.url,
        inLanguage: 'en-GB',
        transcript: mergeVideo.chapters.map((chapter) => chapter.text).join(' '),
      },
    ],
  }
}
function guideSchema(page: 'guide' | GuideTopic): Record<string, unknown> {
  const value = publicPages[page]
  const url = publicOrigin + value.path
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Article',
        '@id': url + '#article',
        headline: page === 'guide' ? guideHeading : guideTopics[page].heading,
        description: value.description,
        mainEntityOfPage: url,
        url,
        dateModified:
          (page === 'guide' ? guideUpdated : guideTopics[page].updated) + 'T00:00:00+00:00',
        author: { '@type': 'Person', name: guideAuthor },
        publisher,
        inLanguage: 'en-GB',
        image: {
          '@type': 'ImageObject',
          url: publicOrigin + '/images/merge-guide.png',
          width: 1200,
          height: 675,
        },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Stitch', item: publicOrigin + '/' },
          {
            '@type': 'ListItem',
            position: 2,
            name: 'Merge Strava activities',
            item: publicOrigin + publicPages.guide.path,
          },
          ...(page === 'guide'
            ? []
            : [{ '@type': 'ListItem', position: 3, name: guideTopics[page].label, item: url }]),
        ],
      },
    ],
  }
}
export function sitemap(origin: string): string {
  const entries = origin === publicOrigin ? Object.entries(publicPages) : []
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    languages
      .flatMap((language) =>
        entries.map(
          ([key, page]) =>
            `  <url><loc>${publicOrigin}${localizedPath(key as PublicPage, page.path, language)}</loc>${key === 'guide' ? `<lastmod>${guideUpdated}</lastmod>` : 'updated' in page ? `<lastmod>${page.updated}</lastmod>` : ''}</url>`,
        ),
      )
      .join('\n') +
    '\n</urlset>\n'
  )
}
export function robots(origin: string): string {
  // Authentication and noindex protect private pages; disallow would hide noindex from crawlers.
  return origin === publicOrigin
    ? `User-agent: *\nAllow: /\n\nSitemap: ${publicOrigin}/sitemap.xml\n`
    : 'User-agent: *\nDisallow: /\n'
}
import { guideTopics, type GuideTopic } from './guide-topics.ts'
