export { imperial } from './source.ts'
import { current, dictionary } from './source.ts'
import { locales } from './languages.ts'
import { pageLink } from './routes.ts'

export const localeTag = () => locales[current()]
export const link = (href: string) => pageLink(href, current())
export function t(message: string, ...values: (string | number)[]) {
  const messages = dictionary()
  const label =
    messages && Object.hasOwn(messages.ui, message)
      ? messages.ui[message]
      : messages && Object.hasOwn(messages.pages, message)
        ? messages.pages[message]
        : message
  return values.length
    ? label.replace(/\{(\d+)\}/g, (match, index) => String(values[Number(index)] ?? match))
    : label
}
