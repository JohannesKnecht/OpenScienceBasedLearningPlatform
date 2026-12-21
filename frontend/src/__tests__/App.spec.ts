import { describe, it, expect, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import App from '../App.vue'
import { useLearningProgress } from '../lib/progress'
import DiagnosticView from '../views/DiagnosticView.vue'
import GraphView from '../views/GraphView.vue'
import LearnOverviewView from '../views/LearnOverviewView.vue'
import LessonView from '../views/LessonView.vue'
import PracticeView from '../views/PracticeView.vue'
import ReviewView from '../views/ReviewView.vue'

async function open(path: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', redirect: '/learn' },
      { path: '/learn', name: 'learn', component: LearnOverviewView },
      { path: '/graph', name: 'graph', component: GraphView },
      { path: '/diagnostic', name: 'diagnostic', component: DiagnosticView },
      { path: '/review/:skillId?', name: 'review', component: ReviewView },
      { path: '/learn/:lessonSlug', name: 'lesson', component: LessonView },
      { path: '/practice/:lessonSlug', name: 'practice', component: PracticeView },
    ],
  })
  await router.push(path)
  await router.isReady()
  return { wrapper: mount(App, { global: { plugins: [router] } }), router }
}

describe('public demo workspace', () => {
  beforeEach(() => {
    window.localStorage.clear()
    useLearningProgress().resetProgress()
  })

  it('starts on a real lesson and records a correct answer without setup', async () => {
    const { wrapper, router } = await open('/')
    expect(router.currentRoute.value.path).toBe('/learn')
    expect(wrapper.text()).toContain('The imaginary line it turns around')
    expect(wrapper.text()).toContain('A skating top spins')
    const question = wrapper.get('fieldset')
    expect(question.find('input[value="Rotation"]').exists()).toBe(true)
    await question.get('input[value="Rotation"]').setValue(true)
    await wrapper.get('.assessment-runner__button').trigger('click')
    expect(wrapper.text()).toContain('Correct!')
    expect(useLearningProgress().isSkillMastered('rotation')).toBe(true)
    expect(wrapper.get('.quick-continue').attributes('href')).toBe('/learn/orbit')
    wrapper.unmount()
  })

  it('does not award mastery for a wrong answer', async () => {
    const { wrapper } = await open('/learn')
    await wrapper.get('input[value="Straight-line motion"]').setValue(true)
    await wrapper.get('.assessment-runner__button').trigger('click')
    expect(wrapper.text()).toContain('Not quite')
    expect(useLearningProgress().isSkillMastered('rotation')).toBe(false)
    wrapper.unmount()
  })

  it('can filter the graph and choose a goal without starting an assessment', async () => {
    const { wrapper } = await open('/graph?course=earth-sky')
    const filter = wrapper.get('input[type="search"]')
    await filter.setValue('condensation')
    expect(wrapper.findAll('.index-node').length).toBeGreaterThan(0)
    await wrapper.get('.index-node').trigger('click')
    expect(wrapper.get('#selected-lesson').text().toLowerCase()).toContain('condensation')
    const goal = wrapper.findAll('button').find((button) => button.text() === 'Set as goal')
    expect(goal).toBeDefined()
    await goal?.trigger('click')
    expect(wrapper.text()).toContain('Remove goal')
    wrapper.unmount()
  })

  it('keeps the assessment and optional placement independently accessible', async () => {
    const { wrapper, router } = await open('/learn/rotation')
    expect(wrapper.text()).toContain('Worked example')
    await router.push('/practice/rotation')
    await flushPromises()
    expect(wrapper.text()).toContain('Check lesson')
    await router.push('/diagnostic')
    await flushPromises()
    expect(wrapper.text()).toContain('Entry diagnostic')
    wrapper.unmount()
  })
})
