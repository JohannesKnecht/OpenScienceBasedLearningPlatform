import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory } from 'vue-router'
import { afterEach, expect, it, vi } from 'vitest'
import german from '../i18n/de.json'
import type { LearningProgress } from '../lib/learningEngine'

// Each test loads the whole app with all its texts anew.
vi.setConfig({ testTimeout: 30_000 })
afterEach(() => {
  localStorage.clear()
  vi.resetModules()
})

/** The app in German. These courses have only English texts. */
async function open(untranslated: string[], state: Partial<LearningProgress>) {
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
      untranslated: new Set(untranslated),
      learning: { load: () => state, save: () => {} },
      flashcards: { cards: publicOptions.flashcards!.cards },
    },
    createMemoryHistory(),
  )
  await router.push('/learn')
  const wrapper = mount(App, {
    global: { plugins: [learningWorkspacePlugin(workspace), router] },
    attachTo: document.body,
  })
  await flushPromises()
  const press = async (text: string) => {
    await wrapper
      .findAll('button')
      .find((item) => item.text().trim() === text)!
      .trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()
  }
  return { router, workspace, wrapper, press }
}
// A learner who reads German has to know why a course is English.
const note = german['This course is not translated yet. Its texts are in English.']

it('leads a German learner through a round', async () => {
  const DAY = 86_400_000
  const idea = { gap: 1, due: Date.now() - DAY, last: Date.now() - 2 * DAY, asked: 1 }
  const { workspace, wrapper, press } = await open(['ee-two-port'], {
    solvedUnits: ['ee-two-port:node-balance'],
    ideas: { 'ee-two-port:node-balance': idea },
  })
  await press(german['Start'])
  await vi.waitFor(() => expect(wrapper.text()).toContain(german['Last seen a few days ago']))
  expect(wrapper.text()).toContain(
    german['First a warm-up with something you know. Then something new.'],
  )
  expect(wrapper.text()).toContain(note)
  await press(german['Reveal answer'])
  await press(german['Not yet'])
  expect(workspace.progress.progressState.tries).toBe('0')
  expect(wrapper.text()).toContain(german['Later in this round you get another question about it.'])
  await press(german['Continue'])
  await vi.waitFor(() => expect(wrapper.text()).not.toContain(german['Last seen a few days ago']))
  wrapper.unmount()
})

it.each([true, false])(
  'tells also in a base lesson whether it is English (%s)',
  async (english) => {
    const { router, wrapper, press } = await open(english ? ['school-life'] : [], {
      targetLessonIds: ['life-living'],
    })
    await press(german['Start'])
    expect(router.currentRoute.value.path).toBe('/learn/life-living')
    expect(wrapper.text().includes(note)).toBe(english)
    wrapper.unmount()
  },
)
