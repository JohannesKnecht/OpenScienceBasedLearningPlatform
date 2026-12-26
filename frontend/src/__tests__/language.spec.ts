import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import german from '../i18n/de.json'
import { language, translate } from '../lib/language'

const words: Record<string, string> = german
const root = join(import.meta.dirname, '..')
const sources = readdirSync(root, { recursive: true, encoding: 'utf8' })
  .filter((file) => /\.(vue|ts)$/.test(file) && !file.includes('__tests__'))
  .map((file) => ({ file, text: readFileSync(join(root, file), 'utf8') }))
const keys = new Set<string>()
for (const { text } of sources) {
  for (const match of text.matchAll(/(?<![\w.])t\(\s*(?:'((?:[^'\\]|\\.)*)'|`([^`]*)`|"([^"]*)")/g))
    keys.add((match[1] ?? match[2] ?? match[3]!).replace(/\\(.)/g, '$1'))
}

describe('language', () => {
  afterEach(() => {
    localStorage.clear()
    vi.resetModules()
  })

  it('has a German text for every key and no unused entry', () => {
    expect(keys.size).toBeGreaterThan(300)
    expect([...keys].filter((key) => !words[key])).toEqual([])
    // Some keys stand in a list and reach t() as a variable.
    const code = sources.map((source) => source.text).join('\n')
    const used = (key: string) => keys.has(key) || code.includes(`'${key}'`)
    expect(Object.keys(words).filter((key) => !used(key))).toEqual([])
  })

  it('keeps every placeholder', () => {
    const names = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort()
    const lost = Object.entries(words).filter(([key, text]) => `${names(text)}` !== `${names(key)}`)
    expect(lost).toEqual([])
  })

  it.each([
    ['de-AT', undefined, 'Kurse'],
    ['fr', undefined, 'Courses'],
    // Somebody who has learned in English so far finds the app in English.
    ['de', '{}', 'Courses'],
  ])('starts in the language of a phone in %s', async (phone, progress, title) => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue(phone)
    if (progress) localStorage.setItem('osblp.learning.progress.v1', progress)
    vi.resetModules()
    expect((await import('../lib/language')).t('Courses')).toBe(title)
    // The first lesson saves progress. The language stays.
    localStorage.setItem('osblp.learning.progress.v1', '{}')
    vi.resetModules()
    expect((await import('../lib/language')).t('Courses')).toBe(title)
    vi.restoreAllMocks()
  })

  it('starts in English and follows the saved choice', async () => {
    expect(language).toBe('en')
    expect(translate('Courses', {}, 'de')).toBe('Kurse')
    expect(translate('No such text {n}', { n: 2 }, 'de')).toBe('No such text 2')
    localStorage.setItem('osblp.language', 'de')
    vi.resetModules()
    expect((await import('../lib/language')).t('Courses')).toBe('Kurse')
  })
})
