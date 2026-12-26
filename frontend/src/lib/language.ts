import german from '../i18n/de.json'

export const languages = ['en', 'de'] as const
export type Language = (typeof languages)[number]

const key = 'osblp.language'
const words: Record<string, string> = german

// A downloaded app holds the texts of one language and names it in its first element.
const only = typeof document === 'undefined' ? undefined : document.documentElement.dataset.language
export const canChooseLanguage = !only

function saved(): Language {
  try {
    const choice = only ?? localStorage.getItem(key)
    if (choice) return choice === 'de' ? 'de' : 'en'
    // The first visit begins in the language of the phone. A learner from the time before keeps the English app.
    const known = localStorage.getItem('osblp.learning.progress.v1')
    const first = !known && navigator.language.startsWith('de') ? 'de' : 'en'
    localStorage.setItem(key, first)
    return first
  } catch {
    // Blocked storage must not stop the app. It then starts in English.
    return 'en'
  }
}

/** Fixed for one page view. All decks, titles and texts are built from it at the start. */
export const language: Language = saved()
if (typeof document !== 'undefined') document.documentElement.lang = language
export const locale = language === 'de' ? 'de-DE' : 'en-US'

/** Progress belongs to IDs, so a learner can change the language at any time. */
export function chooseLanguage(next: Language) {
  try {
    localStorage.setItem(key, next)
  } catch {
    return
  }
  location.reload()
}

/** The English text is the key. A missing translation shows the English text. */
export function translate(
  text: string,
  values: Record<string, string | number> = {},
  into: Language = language,
) {
  const found = into === 'de' ? (words[text] ?? text) : text
  return found.replace(/\{(\w+)\}/g, (whole, name: string) => String(values[name] ?? whole))
}
export const t = (text: string, values?: Record<string, string | number>) => translate(text, values)
