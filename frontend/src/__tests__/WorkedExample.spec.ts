import { mount } from '@vue/test-utils'
import { expect, it } from 'vitest'
import WorkedExample from '../components/WorkedExample.vue'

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
