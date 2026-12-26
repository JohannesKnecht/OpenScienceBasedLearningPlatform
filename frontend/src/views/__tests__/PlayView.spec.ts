import { beforeEach, describe, expect, it } from 'vitest'
import { openApp as open } from '../../__tests__/appHarness'
import { keepPlace, place } from '../../lib/place'

beforeEach(() => localStorage.clear())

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
    expect(wrapper.get('h1').text()).toBe('Use alpha')
    expect(wrapper.text()).toContain('1 of 3 lessons')
    expect(workspace.progress.progressState.solvedUnits).toEqual(['cs-structures:contract/alpha'])

    await press('Continue')
    expect(router.currentRoute.value.path).toBe('/play/cs-structures/contract/beta')
    expect(wrapper.text()).toContain('Which one is beta?')
    wrapper.unmount()
  })

  it('praises an own answer, also after a mistake, but not a solution that somebody has only seen', async () => {
    const path = '/play/cs-structures/contract/alpha'
    const end = async (solve: (page: Awaited<ReturnType<typeof open>>) => Promise<void>) => {
      const page = await open(path)
      await page.steps()
      await page.press('Now without help')
      await solve(page)
      await page.press('Save & continue')
      const { wrapper } = page
      const result = [wrapper.find('.tick').exists(), wrapper.get('.end').text()] as const
      wrapper.unmount()
      return result
    }
    const alone = await end(({ type }) => type('2'))
    expect(alone[0]).toBe(true)
    expect(alone[1]).toMatch(/^Now you can/)
    const later = await end(async ({ type }) => {
      await type('7')
      await type('2')
    })
    expect(later).toEqual(alone)
    const seen = await end(async ({ type, press }) => {
      await type('7')
      await press('Show me how')
    })
    expect(seen[0]).toBe(false)
    expect(seen[1]).toMatch(/^You have seen how it works/)
    expect(seen[1]).toContain('Tomorrow you try it with another example.')
  })

  it('leaves the place in the new lesson alone when a learner looks back from a round', async () => {
    keepPlace('cs-structures:contract/beta', 1)
    const { wrapper, lesson, buttons } = await open('/play/cs-structures/contract/alpha?from=round')
    await lesson('2')
    expect(buttons()).toContain('Go on with the round')
    expect(place('cs-structures:contract/beta')).toBe(1)
    wrapper.unmount()
  })

  it('goes on at the same step after the phone has dropped the page', async () => {
    const path = '/play/cs-structures/contract/alpha'
    const before = await open(path)
    await before.press('This one')
    await before.press('Continue')
    before.wrapper.unmount()

    const { wrapper, press, type } = await open(path)
    expect(Number(wrapper.get('progress').attributes('value'))).toBeCloseTo(1 / 3)
    expect(wrapper.get('.option.right').text()).toBe('This one✓')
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
    const first = '/play/cs-structures/contract/alpha'
    const page = await open(first)
    await page.press('I know this topic already')
    expect(page.wrapper.text()).toContain('the whole topic counts as known')
    await page.type('wrong')
    expect(page.wrapper.text()).toContain('We go through this topic step by step.')
    await page.press('Continue')
    // The app teaches the topic now and does not ask the same thing again.
    expect(page.path()).toBe(first + '?known=no')
    expect(page.buttons()).not.toContain('I know this topic already')
    expect(page.workspace.progress.progressState.solvedUnits ?? []).toEqual([])
    page.wrapper.unmount()

    const { wrapper, workspace, press, type } = await open(first)
    const unit = workspace.catalog.getRow('cs-structures:contract')!
    await press('I know this topic already')
    await type(('answers' in unit && unit.answers?.[0]) || '')
    await press('Continue')
    expect(wrapper.text()).toContain('Topic finished. Now you can')
    expect(wrapper.text()).toContain('3 of 3 lessons')
    expect(workspace.progress.isUnitSolved('cs-structures:contract/beta')).toBe(true)
    wrapper.unmount()
  })

  it('gives a topic a week too that counted as known before the learner proved it', async () => {
    const page = await open('/play/cs-structures/contract/alpha?known=yes')
    const { progress, catalog } = page.workspace
    progress.skipTopics(['cs-structures:contract'])
    await page.router.replace('/learn')
    await page.router.replace('/play/cs-structures/contract?known=yes')
    const unit = catalog.getRow('cs-structures:contract')!
    await page.type(('answers' in unit && unit.answers?.[0]) || '')
    await page.press('Continue')
    const idea = progress.progressState.ideas!['cs-structures:contract']
    expect(idea).toMatchObject({ gap: 7, skipped: true })
    expect(idea).not.toHaveProperty('assumed')
    page.wrapper.unmount()
  })

  it('lets a learner skip one small lesson that they know, or else teaches it', async () => {
    const page = await open('/play/cs-structures/contract/beta')
    await page.press('I can do this already')
    expect(page.wrapper.text()).toContain('Then you can skip this lesson.')
    await page.type('0')
    expect(page.wrapper.text()).toContain('We go through it step by step.')
    await page.press('Continue')
    expect(page.path()).toBe('/play/cs-structures/contract/beta?known=no')
    expect(page.wrapper.text()).toContain('Which one is beta?')
    expect(page.buttons()).not.toContain('I can do this already')
    page.wrapper.unmount()

    const again = await open('/play/cs-structures/contract/beta')
    await again.press('I can do this already')
    await again.type('3')
    await again.press('Continue')
    expect(again.wrapper.text()).toContain('Now you can')
    const { progress } = again.workspace
    expect(progress.isUnitSolved('cs-structures:contract/beta')).toBe(true)
    expect(progress.isUnitSolved('cs-structures:contract')).toBe(false)
    // The next question can wait a week, because nobody has just read about it.
    expect(progress.progressState.ideas!['cs-structures:contract/beta']!.gap).toBe(7)
    again.wrapper.unmount()
  })

  it('shows the way to the first step after a miss in the check of a base topic', async () => {
    const page = await open('/play/computer-science/program?known=yes')
    const { wrapper, workspace, press } = page
    const [item] = workspace.catalog.getAssessment('program-check')!.items
    if (item?.type !== 'multiple-choice') throw new Error('Expected a choice')
    const wrong = item.options.findIndex((option) => option !== item.correctAnswer)
    await wrapper.findAll('.assessment-runner input[type=radio]')[wrong]!.setValue()
    await press('Check answer')
    expect(wrapper.text()).toContain('We go through this topic step by step.')
    expect(page.buttons()).not.toContain('Next question →')
    await press('Continue')
    expect(page.path()).toBe('/play/computer-science/program/alpha?known=no')
    wrapper.unmount()
  })

  it('asks about a base topic after a week if the learner has proved it', async () => {
    const page = await open('/play/computer-science/program?known=yes')
    const bank = page.workspace.catalog.getAssessment('program-check')!
    for (const item of bank.items.slice(0, bank.passRule.minCorrect)) {
      if (item.type !== 'multiple-choice') throw new Error('Expected a choice')
      const at = item.options.indexOf(item.correctAnswer)
      await page.wrapper.findAll('.assessment-runner input[type=radio]')[at]!.setValue()
      await page.press('Check answer')
      if (page.buttons().includes('Next question →')) await page.press('Next question →')
    }
    const { progress } = page.workspace
    expect(progress.isUnitSolved('computer-science:program')).toBe(true)
    expect(progress.progressState.ideas!['computer-science:program']!.gap).toBe(7)
    page.wrapper.unmount()
  })

  it('goes on with the steps of the next small lesson after the learner has skipped one', async () => {
    const page = await open('/learn', { selectedModules: ['cs-structures'] })
    page.workspace.progress.startAt('cs-structures', [], new Map())
    await page.press('Start')
    await page.press('I know this topic already')
    await page.press('Start with the first step')
    await page.lesson('2')
    await page.press('One more lesson')
    await page.press('I can do this already')
    await page.type('3')
    await page.press('Continue')
    // The round goes on with its lesson. Nothing is asked before it.
    expect(page.path()).toBe('/play/cs-structures/contract?session=active')
    page.wrapper.unmount()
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

  it('ends a topic with its own problem, also if a base lesson has the same ID', async () => {
    const { wrapper, workspace, press, type, steps } = await open('/play/civil-delay/assignment')
    const { catalog, progress } = workspace
    expect(catalog.getLesson('assignment')!.title).not.toBe(
      catalog.getRow('civil-delay:assignment')!.title,
    )
    await steps()
    await press('Now without help')
    const topic = catalog.getRow('civil-delay:assignment')!
    await type(('answers' in topic && topic.answers?.[0]) || '')
    await press('Save & continue')
    expect(wrapper.text()).toContain('3 of 3 lessons')
    expect(progress.progressState.solvedUnits).toEqual(['civil-delay:assignment'])
    // Computer science knows nothing about it.
    expect(progress.getLessonState('assignment')).not.toBe('mastered')
    expect(progress.progressState.lastLessonId).toBeNull()
    wrapper.unmount()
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
