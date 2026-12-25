import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory } from 'vue-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { LearningProgress } from '../../lib/learningEngine'
import { dividedCurriculum } from '../../lib/__tests__/smallFixture'
import { definitionCards, degreeCards } from '../../lib/flashcardEngine'
import { keepPlace, place } from '../../lib/place'
import { createLearningApp } from '../../workspaceApp'

const { document: curriculum, add } = dividedCurriculum()
add()
const cards = [
  ...definitionCards(curriculum.lessons),
  ...degreeCards(curriculum.degreeModules ?? []),
]
async function open(path: string, state: Partial<LearningProgress> | null = null) {
  const { router, workspace } = createLearningApp(
    {
      curriculum,
      learning: { load: () => state, save: () => {} },
      flashcards: { cards, persistence: { load: () => ({}), save: () => true } },
    },
    createMemoryHistory(),
  )
  const { default: App } = await import('../../App.vue')
  const { learningWorkspacePlugin } = await import('../../lib/workspace')
  await router.push(path)
  const wrapper = mount(App, {
    global: { plugins: [learningWorkspacePlugin(workspace), router] },
    attachTo: document.body,
  })
  await flushPromises()
  const press = async (name: string) => {
    const button = wrapper.findAll('button, a').find((item) => item.text().trim() === name)
    if (!button) throw new Error(`No ${name} in ${wrapper.text()}`)
    await button.trigger('click')
    await vi.waitFor(() => flushPromises())
    await flushPromises()
  }
  const type = async (value: string) => {
    await wrapper.findAll('input[type=text]').pop()!.setValue(value)
    await wrapper.findAll('form').pop()!.trigger('submit')
  }
  /** Solve both steps of a lesson in the fixture. */
  const steps = async () => {
    await press('This one')
    await press('Continue')
    await type('2')
    await press('Continue')
  }
  return { wrapper, router, workspace, press, type, steps }
}

beforeEach(() => {
  localStorage.clear()
  window.scrollTo = () => {}
})

describe('a small lesson', () => {
  it('fills the page, goes step by step and ends with the gained skill', async () => {
    const { wrapper, router, workspace, press, type } = await open(
      '/play/cs-structures/contract/alpha',
    )
    expect(wrapper.find('nav[aria-label="Primary navigation"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('Which one is alpha?')
    // The next step stays hidden until the learner solves this one.
    expect(wrapper.text()).not.toContain('How many parts has alpha?')
    await press('Another one')
    expect(wrapper.text()).toContain('It has another shape.')
    expect(wrapper.text()).not.toContain('Continue')
    await press('This one')
    expect(wrapper.text()).toContain('It fits.')
    await press('Continue')
    await type('5')
    expect(wrapper.text()).toContain('Not yet.')
    await type('2')
    expect(wrapper.text()).toContain('Count both.')
    await press('Continue')
    expect(wrapper.text()).toContain('Keep alpha in mind.')
    expect(workspace.progress.progressState.solvedUnits ?? []).toEqual([])

    await press('Now without help')
    expect(wrapper.get('.play ol').isVisible()).toBe(false)
    await press('Look at the steps again')
    expect(wrapper.get('.play ol').isVisible()).toBe(true)
    await press('Hide the steps')
    await type('2')
    await press('Save & continue')
    expect(wrapper.text()).toContain('Now you can')
    expect(wrapper.text()).toContain('Use alpha.')
    expect(wrapper.text()).toContain('1 of 3 lessons')
    expect(workspace.progress.progressState.solvedUnits).toEqual(['cs-structures:contract/alpha'])

    await press('Continue')
    expect(router.currentRoute.value.path).toBe('/play/cs-structures/contract/beta')
    expect(wrapper.text()).toContain('Which one is beta?')
    wrapper.unmount()
  })

  it('goes on at the same step after the phone has dropped the page', async () => {
    const path = '/play/cs-structures/contract/alpha'
    const before = await open(path)
    await before.press('This one')
    await before.press('Continue')
    before.wrapper.unmount()

    const { wrapper, press, type } = await open(path)
    expect(wrapper.get('progress').attributes('value')).toBe('1')
    expect(wrapper.get('.option.right').text()).toBe('This one')
    expect(wrapper.text()).toContain('How many parts has alpha?')
    await type('2')
    await press('Continue')
    await press('Now without help')
    await type('2')
    await press('Save & continue')
    wrapper.unmount()

    // A finished lesson starts from the beginning when somebody opens it again.
    const again = await open(path)
    expect(again.wrapper.text()).not.toContain('How many parts has alpha?')
    again.wrapper.unmount()
  })

  it('keeps the place in a lesson for a week', () => {
    const day = 86_400_000
    keepPlace('course:lesson', 3, 0)
    expect(place('course:lesson', 6 * day)).toBe(3)
    expect(place('course:other', 6 * day)).toBe(0)
    // After that the learner has forgotten too much to go on in the middle.
    expect(place('course:lesson', 8 * day)).toBe(0)
  })

  it('lets a learner who knows the topic prove it with the last problem', async () => {
    const { wrapper, router, workspace, press, type } = await open(
      '/play/cs-structures/contract/alpha',
    )
    const unit = curriculum.degreeModules!.find((row) => row.id === 'cs-structures')!.units![0]!
    await press('I know this topic already')
    expect(wrapper.text()).toContain('the whole topic counts as known')
    await type('wrong')
    expect(wrapper.text()).toContain('We go through this topic step by step.')
    await press('Continue')
    expect(router.currentRoute.value.fullPath).toBe('/play/cs-structures/contract/alpha')
    expect(workspace.progress.progressState.solvedUnits ?? []).toEqual([])

    await press('I know this topic already')
    await type(unit.answers![0]!)
    await press('Continue')
    expect(wrapper.text()).toContain('3 of 3 lessons')
    expect(workspace.progress.isUnitSolved('cs-structures:contract/beta')).toBe(true)
    wrapper.unmount()
  })

  it('ends a topic of a base course with its check', async () => {
    const { wrapper, workspace, press, steps } = await open('/play/computer-science/program')
    await steps()
    await press('Now without help')
    const bank = workspace.catalog.getAssessment('program-check')!
    for (const item of bank.items.slice(0, 2)) {
      if (item.type !== 'multiple-choice') throw new Error('Expected a choice')
      const at = item.options.indexOf(item.correctAnswer)
      await wrapper.findAll('.assessment-runner input[type=radio]')[at]!.setValue()
      await press('Check answer')
      if (item === bank.items[0]) await press('Next question →')
    }
    await press('Continue learning →')
    expect(wrapper.text()).toContain('Now you can')
    expect(wrapper.text()).toContain('3 of 3 lessons')
    expect(workspace.progress.getLessonState('program')).toBe('mastered')
    wrapper.unmount()
  })

  it('is the next step of a session and returns to it', async () => {
    const { wrapper, router, workspace, press, type, steps } = await open('/learn')
    workspace.progress.toggleModule('cs-structures')
    await flushPromises()
    await press('Start Learning Session')
    expect(router.currentRoute.value.fullPath).toBe(
      '/play/cs-structures/contract/alpha?session=active',
    )
    expect(workspace.session.state).toMatchObject({ active: true, phase: 'lesson' })
    await steps()
    await press('Now without help')
    await type('2')
    await press('Save & continue')
    await press('Continue')
    // Its cards follow at once.
    expect(router.currentRoute.value.path).toBe('/learn')
    expect(wrapper.text()).toContain('What is alpha?')
    expect(workspace.session.state.phase).toBe('newCards')
    wrapper.unmount()
  })

  it('stays part of the session after the phone has dropped the page', async () => {
    const before = await open('/learn')
    before.workspace.progress.toggleModule('cs-structures')
    await flushPromises()
    await before.press('Start Learning Session')
    const path = before.router.currentRoute.value.fullPath
    expect(path).toBe('/play/cs-structures/contract/alpha?session=active')
    const saved = () => JSON.parse(JSON.stringify(before.workspace.progress.progressState))
    const unsolved = saved()
    await before.steps()
    await before.press('Now without help')
    await before.type('2')
    await before.press('Save & continue')
    const solved = saved()
    before.wrapper.unmount()
    localStorage.clear()

    const { router, workspace, press, type, steps, wrapper } = await open(path, unsolved)
    expect(router.currentRoute.value.fullPath).toBe(path)
    await steps()
    await press('Now without help')
    await type('2')
    await press('Save & continue')
    await press('Continue')
    expect(router.currentRoute.value.fullPath).toBe('/learn?session=active')
    expect(workspace.session.state).toMatchObject({ active: true, phase: 'newCards' })
    wrapper.unmount()

    // The page was dropped after the last answer. Nobody does this lesson twice.
    const after = await open(path, solved)
    expect(after.router.currentRoute.value.fullPath).toBe('/learn?session=active')
    expect(after.workspace.session.state.phase).toBe('newCards')
    after.wrapper.unmount()

    // Another lesson never joins the session by its address.
    const other = path.replace('alpha', 'beta')
    const free = await open(other, unsolved)
    expect(free.router.currentRoute.value.fullPath).toBe(other.split('?')[0])
    free.wrapper.unmount()
  })

  it('is listed under its topic on the course page', async () => {
    const { wrapper, router, press } = await open('/courses/module/cs-structures', {
      solvedUnits: ['cs-structures:contract/alpha'],
    })
    expect(wrapper.text()).toContain('1 / 3')
    const links = wrapper.findAll('.steps a')
    expect(links.map((link) => link.classes('solved'))).toEqual([true, false, false])
    expect(links[1]!.classes('next')).toBe(true)
    await press('Continue with “Small beta”')
    expect(router.currentRoute.value.path).toBe('/play/cs-structures/contract/beta')
    wrapper.unmount()
  })

  it('replaces the page of the published lesson', async () => {
    const { router, wrapper } = await open('/learn/program')
    expect(router.currentRoute.value.path).toBe('/play/computer-science/program')
    wrapper.unmount()
  })
})
