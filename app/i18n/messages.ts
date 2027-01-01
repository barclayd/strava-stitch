import type { Language } from './languages.ts'
import de from './de.ts'
import es from './es.ts'
import fr from './fr.ts'
import it from './it.ts'
import nl from './nl.ts'

export const messages = { en: undefined, de, es, fr, it, nl }
export type Catalogue = { ui: Record<string, string>; pages: Record<string, string> }
export function interactiveMessages(language: Language) {
  return messages[language]?.ui ?? {}
}
