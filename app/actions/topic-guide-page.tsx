import { t } from '../i18n/translate.ts'
import type { Handle } from 'remix/component'
import type { PageSeo } from '../seo.ts'
import { guideTopics, type GuideTopic } from '../guide-topics.ts'
import { guideSections } from './guide-sections.tsx'
import { GuideArticle } from '../ui/guide-article.tsx'

export function TopicGuidePage(
  handle: Handle<{ csrf: string; seo: PageSeo; topic: GuideTopic; firstname?: string }>,
) {
  return () => {
    const { topic } = handle.props
    const sections = guideSections[topic]()
    return (
      <GuideArticle {...handle.props} {...guideTopics[topic]} sections={sections}>
        {sections.map((section) => (
          <section key={section.id} id={section.id} tabIndex={-1}>
            <h2>{t(section.title)}</h2>
            {section.body}
          </section>
        ))}
      </GuideArticle>
    )
  }
}
