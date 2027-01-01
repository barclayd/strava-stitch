export const languages = ['en', 'de', 'es', 'fr', 'it', 'nl'] as const
export type Language = (typeof languages)[number]
export const names = {
  en: 'English',
  de: 'Deutsch',
  es: 'Español',
  fr: 'Français',
  it: 'Italiano',
  nl: 'Nederlands',
}
export const locales = {
  en: 'en-GB',
  de: 'de-DE',
  es: 'es-ES',
  fr: 'fr-FR',
  it: 'it-IT',
  nl: 'nl-NL',
}
export const language = (value: unknown) => languages.find((code) => code === value)

// Respect the order of equally weighted preferences. Never infer language from location.
export function preferredLanguage(header: string | null) {
  const choices = (header ?? '').split(',').map((item) => {
    const match =
      /^\s*([a-z]{2})(?:-[a-z0-9-]+)?\s*(?:;\s*q=(0(?:\.\d{0,3})?|1(?:\.0{0,3})?))?\s*$/i.exec(item)
    return { code: language(match?.[1].toLowerCase()), weight: Number(match?.[2] ?? 1) }
  })
  return choices
    .filter((item) => item.code && item.weight > 0)
    .sort((a, b) => b.weight - a.weight)[0]?.code
}
