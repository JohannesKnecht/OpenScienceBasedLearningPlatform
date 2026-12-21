import { describe, it, expect, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import App from '../App.vue'
import { useLearningProgress } from '../lib/progress'
import { getAssessment, getLesson } from '../content'
import DiagnosticView from '../views/DiagnosticView.vue'
import GraphView from '../views/GraphView.vue'
import LearnOverviewView from '../views/LearnOverviewView.vue'
import LessonView from '../views/LessonView.vue'
import PracticeView from '../views/PracticeView.vue'

async function open(path: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', redirect: '/learn' },
      { path: '/learn', name: 'learn', component: LearnOverviewView },
      { path: '/graph', name: 'graph', component: GraphView },
      { path: '/diagnostic', name: 'diagnostic', component: DiagnosticView },
      { path: '/learn/:lessonSlug', name: 'lesson', component: LessonView },
      { path: '/practice/:lessonSlug', name: 'practice', component: PracticeView },
    ],
  })
  await router.push(path)
  await router.isReady()
  return { wrapper: mount(App, { global: { plugins: [router] } }), router }
}

describe('learning workspace', () => {
  beforeEach(() => {
    window.localStorage.clear()
    useLearningProgress().resetProgress()
  })

  it('starts on a programming warm-up without counting it as mastery', async () => {
    const { wrapper, router } = await open('/')
    expect(router.currentRoute.value.path).toBe('/learn')
    expect(
      wrapper
        .get('nav[aria-label="Primary navigation"]')
        .findAll('a')
        .map((link) => link.get('span:last-child').text()),
    ).toEqual(['Learn', 'Graph'])
    expect(wrapper.text()).toContain('Python reads the old value first')
    expect(wrapper.text()).toContain('seats = 3')
    await wrapper.get('input[value="5"]').setValue(true)
    await wrapper.get('.assessment-runner__button').trigger('click')
    expect(wrapper.text()).toContain('Correct!')
    expect(useLearningProgress().isSkillMastered('assignment')).toBe(false)
    expect(wrapper.get('.quick-continue').attributes('href')).toBe('/learn/assignment')
    wrapper.unmount()
  })

  it('does not award mastery for a wrong answer', async () => {
    const { wrapper } = await open('/learn')
    await wrapper.get('input[value="3"]').setValue(true)
    await wrapper.get('.assessment-runner__button').trigger('click')
    expect(wrapper.text()).toContain('Not quite')
    expect(useLearningProgress().isSkillMastered('assignment')).toBe(false)
    wrapper.unmount()
  })

  it('shows linked nodes by default and lets a learner choose a goal from the graph', async () => {
    const { wrapper } = await open('/graph?course=software-basics')
    expect(wrapper.findAll('.map-arrows > path').length).toBeGreaterThan(0)
    const testNode = wrapper
      .findAll('.graph-node')
      .find((node) => node.attributes('data-lesson-id') === 'unit-tests')
    expect(testNode).toBeDefined()
    await testNode?.trigger('click')
    expect(wrapper.get('#selected-lesson').text()).toBe(getLesson('unit-tests')?.title)
    expect(wrapper.text()).toContain('Start prerequisite')
    expect(wrapper.findAll('.map-arrows > path.on-path').length).toBeGreaterThan(0)
    const goal = wrapper.findAll('button').find((button) => button.text() === 'Set as goal')
    await goal?.trigger('click')
    expect(wrapper.text()).toContain('Remove goal')
    wrapper.unmount()
  })

  it('checks a due review directly in Learn without changing route', async () => {
    const progress = useLearningProgress()
    progress.completeAssessment('assignment-check', {
      passed: true,
      correctCount: 2,
      totalCount: 2,
      itemResults: getAssessment('assignment-check')!
        .items.slice(0, 2)
        .map((item) => ({ itemId: item.id, skillId: item.skillId, correct: true })),
    })
    progress.progressState.skillProgress.assignment!.reviewDueAt = '2020-01-01T00:00:00.000Z'
    const { wrapper, router } = await open('/learn')
    const review = wrapper.get('.inline-review')
    expect(review.text()).toContain('Spaced review')
    await review.get('input[value="4"]').setValue(true)
    await review.get('.assessment-runner__button').trigger('click')
    expect(review.text()).toContain('Correct!')
    expect(router.currentRoute.value.path).toBe('/learn')
    expect(progress.dueReviewSkillIds.value).not.toContain('assignment')
    await review.get('.review-actions button').trigger('click')
    expect(wrapper.find('.inline-review').exists()).toBe(false)
    expect(wrapper.text()).toContain('Evaluate numeric expressions')
    wrapper.unmount()
  })

  it('keeps individual lessons and optional placement independently accessible', async () => {
    const { wrapper, router } = await open('/learn/assignment')
    expect(wrapper.text()).toContain('Worked example')
    await router.push('/practice/assignment')
    await flushPromises()
    expect(wrapper.text()).toContain('Unaided practice')
    await router.push('/diagnostic')
    await flushPromises()
    expect(wrapper.text()).toContain('Entry diagnostic')
    wrapper.unmount()
  })
})
