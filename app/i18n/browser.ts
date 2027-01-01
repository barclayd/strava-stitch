import { language } from './languages.ts'
export const current = () =>
  typeof document === 'undefined'
    ? 'en'
    : (language(document.documentElement.lang.split('-')[0]) ?? 'en')
let translations: { ui: Record<string, string>; pages: Record<string, string> } | undefined
export function dictionary() {
  if (current() === 'en') return
  return (translations ??= {
    pages: {},
    ui: JSON.parse(document.getElementById('stitch-copy')?.textContent || '{}'),
  })
}

export const imperial = () =>
  typeof document !== 'undefined' && document.documentElement.dataset.units === 'mi'
