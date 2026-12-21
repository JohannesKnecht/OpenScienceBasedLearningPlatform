// @vitest-environment node
import { renderToString } from 'katex'
import { expect, it } from 'vitest'
import { curriculum } from '../content'

it('validates authored inline and display math across the public problems', () => {
  const failures: string[] = []
  let count = 0
  for (const course of curriculum.courses) {
    for (const challenge of course.challenges ?? []) {
      const blocks = [
        challenge.task,
        ...challenge.checks,
        ...(challenge.parts ?? []).flatMap((part) => [part.prompt, part.solution]),
      ]
      for (const block of blocks) {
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
              failures.push(course.id + ' ' + source)
            }
            return ''
          })
        if (/\$(?!\d)/.test(plain)) failures.push(course.id + ' unmatched delimiter in ' + plain)
      }
    }
  }
  expect(failures).toEqual([])
  expect(count).toBeGreaterThan(0)
})
