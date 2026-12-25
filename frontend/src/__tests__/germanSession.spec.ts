import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory } from 'vue-router'
import { afterEach, expect, it, vi } from 'vitest'
import german from '../i18n/de.json'

afterEach(() => {
  localStorage.clear()
  vi.resetModules()
})

it('counts the steps of a German session by their kind and not by their label', async () => {
  window.scrollTo = () => {}
  localStorage.setItem('osblp.language', 'de')
  vi.resetModules()
  const { createLearningApp } = await import('../workspaceApp')
  const { learningWorkspacePlugin } = await import('../lib/workspace')
  const { publicOptions } = await import('../public/options')
  const { default: App } = await import('../App.vue')
  const { router, workspace } = createLearningApp(
    {
      ...publicOptions,
      learning: { load: () => null, save: () => {} },
      flashcards: {
        cards: publicOptions.flashcards!.cards,
        persistence: { load: () => ({}), save: () => true },
      },
    },
    createMemoryHistory(),
  )
  const { progress, session, catalog } = workspace
  progress.setLearningGoal(['input-output'])
  progress.startDailyLesson('lesson:program', Date.now())
  const bank = catalog.getAssessment(catalog.getLesson('program')!.assessmentId)!
  const items = bank.items.slice(0, bank.passRule.minCorrect)
  progress.completeAssessment(bank.id, {
    passed: true,
    correctCount: items.length,
    totalCount: items.length,
    itemResults: items.map((item) => ({ itemId: item.id, skillId: item.skillId, correct: true })),
  })
  await router.push('/learn')
  const wrapper = mount(App, {
    global: { plugins: [learningWorkspacePlugin(workspace), router] },
    attachTo: document.body,
  })
  await flushPromises()
  await wrapper
    .findAll('button, a')
    .find((item) => item.text().trim() === german['Start Learning Session'])!
    .trigger('click')
  await vi.waitFor(() => expect(session.state.active).toBe(true))
  await flushPromises()
  expect(session.state).toMatchObject({ phase: 'newCards', label: german['Daily card'] })
  wrapper.unmount()
})
