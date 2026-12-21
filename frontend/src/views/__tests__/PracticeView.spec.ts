import { beforeEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import PracticeView from '../PracticeView.vue'
import { useLearningProgress } from '../../lib/progress'

describe('PracticeView', () => {
  beforeEach(() => {
    if (typeof window.localStorage?.clear === 'function') {
      window.localStorage.clear()
    }
    useLearningProgress().resetProgress()
  })

  it('passes a lesson check and marks the lesson skill as mastered', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        {
          path: '/practice/:moduleSlug/:lessonSlug',
          component: PracticeView,
        },
      ],
    })

    await router.push('/practice/programming-basics/assignment')
    await router.isReady()

    const wrapper = mount(PracticeView, {
      global: {
        plugins: [router],
        stubs: {
          RouterLink: {
            template: '<a><slot /></a>',
          },
        },
      },
    })

    const radios = wrapper.findAll('input[type="radio"]')
    await radios[0]?.setValue(true)

    await wrapper.get('button').trigger('click')

    const { progressState, isSkillMastered, getLessonState } = useLearningProgress()
    expect(isSkillMastered('assignment')).toBe(true)
    expect(getLessonState('assignment')).toBe('mastered')
    expect(progressState.xp).toBeGreaterThan(0)
    expect(wrapper.text()).toContain('Lesson check passed')
  })
})
