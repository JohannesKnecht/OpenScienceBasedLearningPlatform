import { mount } from '@vue/test-utils'
import { renderToString } from 'katex'
import { expect, it } from 'vitest'
import WorkedExample from '../components/WorkedExample.vue'
import { curriculum } from '../content'

const example = {
  insight: 'The total is conserved.',
  prompt: 'Share 12 litres over 3 minutes.',
  steps: [
    ['Count all three minutes.', 'Include the pause because time keeps passing.'],
    ['Divide by three.', 'An equal share for each minute gives the average.'],
  ] as [string, string][],
  check: 'At four litres per minute we recover twelve litres.',
}

it('keeps reasons paired with the right step and shows the check only after the last step', async () => {
  const view = mount(WorkedExample, { props: { example, guided: true } })
  expect(view.find('.reason').exists()).toBe(false)
  expect(view.text()).not.toContain(example.check)
  await view.get('button').trigger('click')
  expect(view.get('.reason').text()).toBe(example.steps[0]![1])
  expect(view.text()).not.toContain(example.check)
  await view.get('button').trigger('click')
  expect(view.findAll('.reason').map((v) => v.text())).toEqual(example.steps.map((s) => s[1]))
  expect(view.text()).toContain(example.check)
  await view.get('button').trigger('click')
  expect(view.text()).not.toContain(example.check)
  const browse = mount(WorkedExample, { props: { example, guided: false } })
  expect(browse.text()).toContain(example.check)
})

it('typesets every explicit expression in the guided study units', () => {
  const failures: string[] = []
  for (const course of curriculum.degreeModules ?? []) {
    for (const unit of course.units ?? []) {
      if (!unit.tutorial) continue
      const { primer, insight, prompt, steps, check } = unit.tutorial
      for (const text of [primer ?? '', insight, prompt, ...steps.flat(), check]) {
        const key = course.id + ':' + unit.id
        const prose = text.replace(/`[^`]*`/g, '')
        const remaining = prose.replace(
          /(\$\$?)([^$]+?)\1/g,
          (_, delimiter: string, tex: string) => {
            try {
              renderToString(tex, {
                displayMode: delimiter === '$$',
                trust: false,
                strict: 'error',
                throwOnError: true,
                maxExpand: 256,
                maxSize: 12,
              })
            } catch {
              failures.push(key + ' ' + tex)
            }
            return ''
          },
        )
        if (remaining.includes('$')) failures.push(key + ' unmatched delimiter')
      }
    }
  }
  expect(failures).toEqual([])
})
