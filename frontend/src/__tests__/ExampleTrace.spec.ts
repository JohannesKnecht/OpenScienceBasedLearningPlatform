import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import ExampleTrace from '../components/ExampleTrace.vue'
import type { WorkedExample } from '../content/model'

const example: WorkedExample = {
  id: 'boxes',
  prompt: 'Each box holds three balls. How many balls are in two boxes?',
  trace: [
    { instruction: 'Set `boxes = 2`', label: 'Value of `boxes`', result: '2', alternative: '3' },
    { instruction: 'Multiply 2 by 3', label: 'Number of balls', result: '6', alternative: '5' },
  ],
  steps: ['The name `boxes` holds the box count.', 'Each of the two boxes adds three balls.'],
}

describe('guided worked examples', () => {
  it('reveals only the current instruction and keeps previous results for the next prediction', async () => {
    const wrapper = mount(ExampleTrace, { props: { example } })
    expect(wrapper.text()).toContain('Step 1 of 2')
    expect(wrapper.get('li[aria-current="step"] code').text()).toBe('boxes = 2')
    expect(wrapper.get('.question code').text()).toBe('boxes')
    expect(wrapper.find('li b').exists()).toBe(false)
    expect(wrapper.html()).not.toContain('Multiply 2 by 3')
    expect(wrapper.html()).not.toContain('holds the box count')
    expect(wrapper.html()).not.toContain('adds three balls')

    await wrapper.get('.choices button:last-child').trigger('click')
    expect(wrapper.text()).toContain('The result is 2. The name boxes holds the box count.')
    expect(wrapper.get('p strong + .study-text code').text()).toBe('boxes')
    expect(wrapper.findAll('.choices button:disabled')).toHaveLength(2)
    expect(wrapper.html()).not.toContain('Multiply 2 by 3')
    await wrapper.get('p + button').trigger('click')
    expect(wrapper.text()).toContain('Step 2 of 2')
    expect(wrapper.get('li:first-child b').text()).toBe('2')
    expect(wrapper.get('li[aria-current="step"]').text()).toContain('Multiply 2 by 3')
    expect(wrapper.find('li[aria-current="step"] b').exists()).toBe(false)
    expect(wrapper.html()).not.toContain('adds three balls')
    await wrapper.get('.choices button:last-child').trigger('click')
    expect(wrapper.text()).toContain('Correct. Each of the two boxes adds three balls.')
    expect(wrapper.emitted('prediction')).toEqual([
      [0, false, false],
      [1, true, false],
    ])
  })

  it('remembers a closed hint only for its own step and clears all results on retry', async () => {
    const wrapper = mount(ExampleTrace, { props: { example } })
    await wrapper.get('summary').trigger('click')
    expect(wrapper.get('details code').text()).toBe('boxes')
    expect(wrapper.html()).not.toContain('Multiply 2 by 3')
    await wrapper.get('summary').trigger('click')
    await wrapper.get('.choices button').trigger('click')
    await wrapper.get('p + button').trigger('click')
    expect(wrapper.find('details[open]').exists()).toBe(false)
    await wrapper.get('summary').trigger('click')
    await wrapper.get('.choices button').trigger('click')
    expect(wrapper.get('p + button').text()).toBe('Try again')
    await wrapper.get('p + button').trigger('click')
    expect(wrapper.text()).toContain('Step 1 of 2')
    expect(wrapper.html()).not.toContain('Multiply 2 by 3')
    expect(wrapper.find('li b').exists()).toBe(false)
    expect(wrapper.find('details .study-text').exists()).toBe(false)
    await wrapper.get('.choices button').trigger('click')
    expect(wrapper.emitted('prediction')).toEqual([
      [0, true, true],
      [1, false, true],
      [0, true, false],
    ])
  })

  it('resets the current step when switching examples and preserves mathematical symbols', async () => {
    const wrapper = mount(ExampleTrace, { props: { example } })
    await wrapper.get('.choices button').trigger('click')
    await wrapper.get('p + button').trigger('click')
    await wrapper.setProps({
      example: {
        id: 'energy',
        prompt: 'What energy is stored at 2 V in a 1 F capacitor?',
        trace: [
          { instruction: 'Apply ½CV²', label: 'Stored energy', result: '2 J', alternative: '4 J' },
        ],
        steps: ['½ × 1 × 2² = 2 J.'],
      },
    })
    expect(wrapper.text()).toContain('Step 1 of 1')
    const instruction = wrapper.get('.instruction')
    expect(instruction.text()).toContain('Apply')
    expect(instruction.get('math mfrac').text()).toBe('12')
    expect(instruction.get('math msup').text()).toBe('V2')
    expect(wrapper.text()).not.toContain('boxes')
    await wrapper.get('.choices button').trigger('click')
    const feedback = wrapper.get('p strong + .study-text')
    expect(feedback.get('math annotation').text()).toContain('\\times 1 \\times 2^{2} = 2')
    expect(feedback.text()).toContain(' J.')
  })
})
