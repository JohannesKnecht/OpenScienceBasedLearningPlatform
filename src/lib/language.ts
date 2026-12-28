import german from '../i18n/de.ts'
import one from '../i18n/one.ts'

export const languages = ['en', 'de'] as const
export type Language = (typeof languages)[number]

const words: Record<string, string> = german

const only = typeof document === 'undefined' ? undefined : document.documentElement.dataset.language
export const canChooseLanguage = !only

type Address = Pick<Location, 'pathname' | 'search' | 'hash'>
const named = /^lang(uage)?=([a-z]*)/i

function split(text: string) {
  const [first = '', ...rest] = text.split('?')
  return [first, rest.join('?').split('&').filter(Boolean)] as const
}

export function languageOf({ search, hash }: Omit<Address, 'pathname'>) {
  const parts = [...split(search)[1], ...split(hash)[1]]
  const name = parts.map((part) => named.exec(part)?.[2]).find(Boolean)
  return languages.find((id) => id === name?.toLowerCase())
}

export function addressIn({ pathname, search, hash }: Address, next?: Language) {
  const clean = (text: string, more: string[] = []) => {
    const [first, parts] = split(text)
    const rest = [...parts.filter((part) => !named.test(part)), ...more]
    return first + (rest.length ? '?' + rest.join('&') : '')
  }
  return pathname + clean(search, next && ['language=' + next]) + clean(hash)
}

function initialLanguage(): Language {
  if (typeof location === 'undefined') return 'en'
  const requested = languageOf(location)
  if (requested) return requested
  return navigator.language.startsWith('de') ? 'de' : 'en'
}

export const language: Language = initialLanguage()
if (typeof document !== 'undefined') document.documentElement.lang = language
export const locale = language === 'de' ? 'de-DE' : 'en-US'

export function chooseLanguage(next: Language) {
  history.replaceState(history.state, '', addressIn(location, next))
  location.reload()
}

type Values = Record<string, string | number>

// Many words change with the number, so one thing has a text of its own.
function forOne(text: string, values: Values): string {
  const [, single] = Object.entries(one[text] ?? {}).find(([name]) => values[name] === 1) ?? []
  return single ? forOne(single, values) : text
}

export function translate(text: string, values: Values = {}, into: Language = language) {
  const key = forOne(text, values)
  const found = into === 'de' ? (words[key] ?? key) : key
  return found.replace(/\{(\w+)\}/g, (whole, name: string) => String(values[name] ?? whole))
}
export const t = (text: string, values?: Values) => translate(text, values)
