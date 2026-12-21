import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { expect, it, vi } from 'vitest'
import { publicTestPlugin } from '../../__tests__/publicHarness'
import LearnOverviewView from '../LearnOverviewView.vue'
import LearningGuide from '../../components/LearningGuide.vue'

it('offers a collapsed learning guide below activity and hides it during study', async () => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/learn', name: 'learn', component: LearnOverviewView }],
  })
  await router.push('/learn')
  const view = mount(LearnOverviewView, { global: { plugins: [router, publicTestPlugin] } })
  const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
  try {
    const guide = view.getComponent(LearningGuide)
    expect(guide.get('summary').text()).toBe('How this learning app works')
    expect(guide.attributes('open')).toBeUndefined()
    expect(view.get('.activity').element.nextElementSibling).toBe(guide.element)
    await guide.get('summary').trigger('click')
    expect(guide.attributes('open')).toBeDefined()
    expect(guide.findAll('dt').map((item) => item.text())).toEqual([
      'Active recall',
      'Spaced repetition',
      'Interleaving',
      'Mastery learning',
      'Knowledge graph',
      'Cognitive load',
    ])
    await router.push('/learn?session=active')
    await flushPromises()
    expect(view.findComponent(LearningGuide).exists()).toBe(false)
  } finally {
    view.unmount()
    scroll.mockRestore()
  }
})
