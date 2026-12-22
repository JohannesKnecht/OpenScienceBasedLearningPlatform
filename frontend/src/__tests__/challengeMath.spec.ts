// @vitest-environment node
import { renderToString } from 'katex'
import { expect, it } from 'vitest'
import { authoredFlashcards, curriculum } from '../content'

function validateMath(value: unknown, path: string) {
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
  check(value, path)
  return { failures, count }
}

// Keep each field within the normal test timeout as the catalog grows.
// Iterate over actual modules so a newly added field is covered automatically.
const { degreeModules = [], ...core } = curriculum

it('renders inline and display math in lessons, exercises and cards', () => {
  const { failures, count } = validateMath({ core, authoredFlashcards }, 'content')
  expect(failures).toEqual([])
  expect(count).toBeGreaterThan(0)
})

for (const field of new Set(degreeModules.map((course) => course.fieldId))) {
  it('renders math in every course of ' + field, () => {
    const courses = degreeModules.filter((course) => course.fieldId === field)
    expect(courses.flatMap((course) => validateMath(course, course.id).failures)).toEqual([])
  })
}
