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
  await router.push('/practice/programming-basics/assignment')
  await router.isReady()
  return mount(PracticeView, { global: { plugins: [router, publicTestPlugin] } })
}
describe('unaided practice', () => {
  beforeEach(() => {
    window.localStorage.clear()
    useLearningProgress().resetProgress()
  })
  it('breaks a streak on a mistake, then accepts two different correct answers', async () => {
    const wrapper = await open()
    const bank = getAssessment('assignment-check')!
    async function answer(turn: number, correct: boolean) {
      const item = bank.items[turn % bank.items.length]!
      if (item.type !== 'multiple-choice') throw new Error('test requires A/B/C')
      const option = correct
        ? item.correctAnswer
        : item.options.find((itemOption) => itemOption !== item.correctAnswer)
      const input = wrapper
        .findAll('input[type="radio"]')
        .find((radio) => radio.attributes('value') === option)
      await input!.setValue(true)
      await wrapper.get('.assessment-runner__button').trigger('click')
    }
    const next = () => wrapper.get('.practice-actions button').trigger('click')
    await answer(0, true)
    expect(wrapper.text()).toContain('1 of 2 correct in a row')
    expect(useLearningProgress().isSkillMastered('assignment')).toBe(false)
    await next()
    await answer(1, false)
    expect(wrapper.text()).toContain('0 of 2 correct in a row')
    await next()
    await answer(2, true)
    await next()
    await answer(3, true)
    expect(wrapper.text()).toContain('Practice complete')
    expect(useLearningProgress().isSkillMastered('assignment')).toBe(true)
    wrapper.unmount()
  })
})
