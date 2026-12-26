import { beforeEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import PracticeView from '../PracticeView.vue'
import { getAssessment } from '../../content'
import { useLearningProgress, publicTestPlugin } from '../../__tests__/publicHarness'

async function open() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/practice/:moduleSlug/:lessonSlug', component: PracticeView },
      { path: '/learn/:lessonSlug?', name: 'learn', component: { template: '<div />' } },
    ],
  })
  await router.push('/practice/programming-basics/program')
  await router.isReady()
  return mount(PracticeView, {
    global: { plugins: [router, publicTestPlugin] },
    attachTo: document.body,
  })
}
describe('unaided practice', () => {
  beforeEach(() => {
    window.localStorage.clear()
    useLearningProgress().resetProgress()
  })
  const bank = getAssessment('program-check')!
  function student(wrapper: Awaited<ReturnType<typeof open>>) {
    return {
      /** Answer the question with this number, which has to be the one on the screen. */
      async answer(turn: number, correct: boolean) {
        const item = bank.items[turn]!
        if (item.type !== 'multiple-choice') throw new Error('test requires A/B/C')
        const option = correct
          ? item.correctAnswer
          : item.options.find((itemOption) => itemOption !== item.correctAnswer)
        const input = wrapper
          .findAll('input[type="radio"]')
          .find((radio) => radio.attributes('value') === option)
        await input!.setValue(true)
        await wrapper.get('.assessment-runner__button').trigger('click')
      },
      next: () => wrapper.get('.practice-actions button').trigger('click'),
    }
  }
  const counter = (n: number) => `2 right answers and you are done: ${n} of 2`

  it('keeps each right answer, also after a mistake', async () => {
    const wrapper = await open()
    const { answer, next } = student(wrapper)
    expect(wrapper.text()).toContain('Answer 2 different questions correctly')
    expect(wrapper.text()).toContain(counter(0))
    await answer(0, true)
    expect(wrapper.text()).toContain(counter(1))
    // After an answer there is one button and not a dead second one. The keyboard is there already.
    expect(wrapper.find('.assessment-runner__button').exists()).toBe(false)
    expect(document.activeElement?.textContent?.trim()).toBe('Next question →')
    expect(useLearningProgress().isSkillMastered('program')).toBe(false)
    await next()
    await answer(1, false)
    expect(wrapper.text()).toContain('Not yet.')
    expect(wrapper.text()).toContain(counter(1))
    await next()
    await answer(2, true)
    expect(wrapper.text()).toContain('Done! Tomorrow the app asks you a short question about it.')
    expect(document.activeElement?.textContent?.trim()).toBe('Continue learning →')
    expect(useLearningProgress().isSkillMastered('program')).toBe(true)
    wrapper.unmount()
  })

  it('brings a missed question back after the others and never one that was right', async () => {
    const wrapper = await open()
    const { answer, next } = student(wrapper)
    expect(bank.items).toHaveLength(3)
    await answer(0, false)
    await next()
    await answer(1, false)
    await next()
    await answer(2, true)
    await next()
    await answer(0, false)
    await next()
    await answer(1, true)
    expect(wrapper.text()).toContain('Done!')
    expect(useLearningProgress().isSkillMastered('program')).toBe(true)
    wrapper.unmount()

    // The first answer is right. Then only the two others come back.
    useLearningProgress().resetProgress()
    const other = await open()
    const second = student(other)
    await second.answer(0, true)
    for (const turn of [1, 2]) {
      await second.next()
      await second.answer(turn, false)
    }
    await second.next()
    await second.answer(1, true)
    expect(other.text()).toContain('Done!')
    other.unmount()
  })
})
