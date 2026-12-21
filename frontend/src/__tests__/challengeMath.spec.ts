// @vitest-environment node
import { renderToString } from 'katex'
import { expect, it } from 'vitest'
import { authoredFlashcards, curriculum } from '../content'

it('validates authored inline and display math in all lessons, exercises, modules and cards', () => {
  const failures: string[] = []
  let count = 0
  function check(value: unknown, path: string) {
    if (value && typeof value === 'object') {
      for (const [key, child] of Object.entries(value)) check(child, path + '.' + key)
      return
    }
    if (typeof value !== 'string' || !value.includes('$')) return
    const block = value
    const plain = block
      .replace(/`[^`]*`/g, '')
      .replace(/\$\$([^$]+)\$\$|\$(\S(?:[^$\n]*?\S)?)\$/g, (source, display, inline) => {
        try {
          renderToString(display ?? inline, {
            displayMode: Boolean(display),
            trust: false,
            throwOnError: true,
            strict: 'error',
            maxExpand: 256,
            maxSize: 12,
          })
          count++
        } catch {
          failures.push(path + ' ' + source)
        }
        return ''
      })
    if (/\$(?!\d)/.test(plain)) failures.push(path + ' unmatched delimiter in ' + plain)
  }
  check(curriculum, 'curriculum')
  check(authoredFlashcards, 'flashcards')
  expect(failures).toEqual([])
  expect(count).toBeGreaterThan(0)
})
