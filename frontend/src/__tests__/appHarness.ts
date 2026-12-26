import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory } from 'vue-router'
import { vi } from 'vitest'
import App from '../App.vue'
import { fillCurriculum, splitCurriculum, withOwners } from '../content/split'
import { dividedCurriculum } from '../lib/__tests__/smallFixture'
import { createContentLoader } from '../lib/contentLoader'
import { definitionCards, degreeCards } from '../lib/flashcardEngine'
import type { LearningProgress } from '../lib/learningEngine'
import { learningWorkspacePlugin } from '../lib/workspace'
import { createLearningApp } from '../workspaceApp'

const { document: curriculum, add } = dividedCurriculum()
add()
const cards = [
  ...definitionCards(curriculum.lessons),
  ...degreeCards(curriculum.degreeModules ?? []),
]

/** The texts of the courses come only after a call of `arrive`, as on a slow connection, or never without one. */
function lateTexts(offline: boolean) {
  const { index, chunks } = splitCurriculum(structuredClone(curriculum))
  const files = withOwners(index, chunks)
  let arrive = () => {}
  const online = new Promise<void>((resolve) => {
    arrive = resolve
  })
  const content = createContentLoader(
    files.map(({ owners }, n) => ({ file: String(n), owners })),
    async (file) => {
      if (offline) throw new Error('No connection')
      await online
      fillCurriculum(index, files[Number(file)]!.part)
    },
  )
  return { curriculum: index, content, arrive }
}

/** The whole app with two topics that consist of small lessons. */
export async function openApp(
  path: string,
  state: Partial<LearningProgress> | null = null,
  late: boolean | 'offline' = false,
) {
  window.scrollTo = () => {}
  let saved = state
  const { arrive, ...source } = late
    ? lateTexts(late === 'offline')
    : { curriculum, arrive: () => {} }
  const { router, workspace } = createLearningApp(
    {
      ...source,
      learning: {
        load: () => saved,
        save: (snapshot) => {
          saved = structuredClone(snapshot)
        },
      },
      flashcards: { cards },
    },
    createMemoryHistory(),
  )
  const opened = router.push(path)
  if (!late) await opened
  const wrapper = mount(App, {
    global: { plugins: [learningWorkspacePlugin(workspace), router] },
    attachTo: document.body,
  })
  const settle = async () => {
    await flushPromises()
    await vi.dynamicImportSettled()
    await flushPromises()
  }
  await settle()
  const buttons = () => wrapper.findAll('main button, main a').map((item) => item.text().trim())
  async function press(name: string) {
    const button = wrapper.findAll('button, a').find((item) => item.text().trim() === name)
    if (!button) throw new Error(`No ${name} in ${wrapper.text()}`)
    await button.trigger('click')
    await settle()
  }
  async function type(value: string) {
    await wrapper.findAll('input[type=text]').pop()!.setValue(value)
    await wrapper.findAll('form').pop()!.trigger('submit')
    await settle()
  }
  /** Solve both steps of a lesson in the fixture. */
  async function steps() {
    await press('This one')
    await press('Continue')
    await type('2')
    await press('Continue')
  }
  /** Solve a small lesson of the fixture up to its last page. */
  async function lesson(answer: string) {
    await steps()
    await press('Now without help')
    await type(answer)
    await press('Save & continue')
  }
  return {
    wrapper,
    router,
    workspace,
    async arrive() {
      arrive()
      await settle()
    },
    buttons,
    press,
    type,
    steps,
    lesson,
    /** The progress on the device, as another start of the app finds it. */
    stored: () => structuredClone(saved),
    path: () => router.currentRoute.value.fullPath,
    text: () => wrapper.get('main').text(),
  }
}
