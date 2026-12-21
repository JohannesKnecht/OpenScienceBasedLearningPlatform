import { mount, RouterLinkStub } from '@vue/test-utils'
import { expect, it } from 'vitest'
import ThresholdLab from '../public/ThresholdLab.vue'
import { evaluateThreshold, recordings } from '../public/threshold'

it('flags the whole tied group at the threshold and charges only for errors', () => {
  expect(evaluateThreshold(recordings, 6, 1, 4)).toMatchObject({
    hits: 2,
    falseAlarms: 2,
    misses: 2,
    correctSkips: 18,
    cost: 10,
  })
  expect(evaluateThreshold(recordings, 5, 1, 4)).toEqual({
    hits: 3,
    falseAlarms: 3,
    misses: 1,
    correctSkips: 17,
    flagged: 6,
    actual: 4,
    precision: 1 / 2,
    recall: 3 / 4,
    cost: 7,
  })
})

it('distinguishes undefined rates from zero when the denominator vanishes', () => {
  expect(evaluateThreshold(recordings, 10, 1, 4)).toMatchObject({
    flagged: 0,
    precision: null,
    recall: 0,
    cost: 16,
  })
  expect(evaluateThreshold(recordings, 0, 1, 4)).toMatchObject({
    flagged: 24,
    precision: 1 / 6,
    recall: 1,
    cost: 20,
  })
  expect(evaluateThreshold([{ score: 9, calls: 0, others: 1 }], 8, 1, 4)).toMatchObject({
    precision: 0,
    recall: null,
  })
})

it.each([
  [1, [8]],
  [3, [5, 8]],
  [4, [5]],
  [8, [3]],
] as const)('finds every best threshold with a miss penalty of %i', (penalty, expected) => {
  const costs = recordings.map(({ score }) => evaluateThreshold(recordings, score, 1, penalty).cost)
  expect(costs.flatMap((cost, index) => (cost === Math.min(...costs) ? [index] : []))).toEqual(
    expected,
  )
})

it('updates feedback, rates and the target from the same threshold and costs', async () => {
  const wrapper = mount(ThresholdLab, { global: { stubs: { RouterLink: RouterLinkStub } } })
  const slider = wrapper.get('input')
  await slider.setValue('5')
  expect(wrapper.text()).toContain('Added 1 hit and 1 false alarm')
  expect(wrapper.text()).toContain('75%')
  expect(wrapper.text()).toContain('Lowest cost')
  const [alarm, miss] = wrapper.findAll('select')
  await miss!.setValue('8')
  expect(wrapper.text()).toContain('reach 8 points')
  await alarm!.setValue('2')
  expect(wrapper.text()).toContain('14 points')
  expect(wrapper.text()).toContain('Lowest cost')
  await slider.setValue('10')
  expect(wrapper.text()).toContain('Undefined')
  expect(wrapper.get('[aria-label="Raise threshold"]').attributes('disabled')).toBeDefined()
  await wrapper.get('[aria-label="Lower threshold"]').trigger('click')
  expect(slider.element.value).toBe('9')
})
