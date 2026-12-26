import { nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { openApp } from '../../__tests__/appHarness'
import CourseExercise from '../../components/CourseExercise.vue'
import InlineReview from '../../components/InlineReview.vue'
import { curriculum } from '../../content'
import type { Assessment, CourseProblem } from '../../content/model'
import type { LearningProgress } from '../../lib/learningEngine'
import { search as nextStep } from '../../lib/placement'
import { topicsAhead } from '../../lib/round'
import { lessonsLearned } from '../../lib/smallLessons'

const start = new Date(2026, 8, 7, 18).getTime()
const day = (n: number) => vi.setSystemTime(start + n * 86_400_000)
beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers({ toFake: ['Date'] })
  day(0)
})
afterEach(() => vi.useRealTimers())

const page = '/find/cs-structures'
const structures = { selectedModules: ['cs-structures'] }
const { units = [] } = curriculum.degreeModules!.find((row) => row.id === 'cs-structures')!
type App = Awaited<ReturnType<typeof openApp>>
/** What the learner can press, without the cross at the top. */
const buttons = (app: App) =>
  app.wrapper
    .findAll('main button:not([aria-disabled]), main a')
    .map((item) => item.text().trim())
    .filter(Boolean)

/** Answer the problem on the screen. */
async function answer(app: App, right: boolean) {
  const problem = app.wrapper.getComponent(CourseExercise).props('unit') as CourseProblem
  await app.type(right ? problem.answers![0]! : 'no idea')
}
/** Answer the question with options on the screen. */
async function choose(app: App, right: boolean) {
  const [item] = (app.wrapper.getComponent(InlineReview).props('assessment') as Assessment).items
  if (item?.type !== 'multiple-choice') throw new Error('Expected options')
  const at = item.options.findIndex((option) => (option === item.correctAnswer) === right)
  await app.wrapper.findAll('.assessment-runner input[type=radio]')[at]!.setValue()
  await app.press('Check answer')
  return 1 / item.options.length
}
/** The number of the topic that the problem on the screen belongs to. */
function asked(app: App) {
  const problem = app.wrapper.getComponent(CourseExercise).props('unit') as CourseProblem
  return units.findIndex((unit) => unit.review?.task === problem.task || unit.task === problem.task)
}
/** Go through the whole search as somebody who knows the first topics. */
async function search(app: App, known: number) {
  const tries = new Map<number, boolean>()
  while (app.wrapper.findComponent(CourseExercise).exists()) {
    const topic = asked(app)
    const right = topic < known
    tries.set(topic, right)
    if (right) {
      await answer(app, true)
      await app.press('Continue')
    } else await app.press('This is new to me')
  }
  return tries
}
const keyOf = (n: number) => 'cs-structures:' + units[n]!.id
const place = (app: App) => units.findIndex((unit) => unit.title === app.wrapper.get('h1').text())

describe('the search for the place of a learner', () => {
  it('lets a beginner start with the first lesson after two problems', async () => {
    const app = await openApp('/learn', structures)
    await app.press('I know some of this')
    expect(app.path()).toBe(page)
    expect(app.text()).toContain('At most 8 problems. The first one is easy, then we jump ahead.')
    expect(buttons(app)).toEqual(['Check', 'This is new to me'])
    expect(app.wrapper.find('nav[aria-label="Primary navigation"]').exists()).toBe(false)
    await answer(app, false)
    // The solution would only spoil the topic. It comes later.
    expect(app.text()).toContain('We will get to this.')
    expect(app.buttons()).not.toContain('This is new to me')
    await app.press('Continue')
    expect(app.text()).not.toContain('At most 8 problems')
    // Somebody with a keyboard or a screen reader goes on at the new problem.
    expect(document.activeElement).toBe(app.wrapper.get('.find .body').element)
    await app.press('This is new to me')

    expect(app.text()).toContain('Good that we looked. We build it up step by step.')
    expect(app.text()).toContain('After this topic you can: Use both.')
    expect(place(app)).toBe(0)
    expect(buttons(app)).toEqual(['Start here', 'One topic later'])
    await app.press('Start here')
    expect(app.path()).toBe('/play/cs-structures/contract/alpha?session=active')
    expect(app.stored()!.ideas ?? {}).toEqual({})
    app.wrapper.unmount()
  })

  it('starts somebody later who knows the first topics', async () => {
    const app = await openApp(page, structures)
    const tries = await search(app, 20)
    expect(tries.size).toBeLessThanOrEqual(8)
    const found = place(app)
    expect(found).toBeGreaterThan(12)
    expect(found).toBeLessThan(23)
    expect(app.text()).toContain(`We take ${found} topics as known and check one of them now`)
    expect(app.wrapper.get('progress').attributes('value')).toBe('1')

    // The learner knows best. They move the place and go back.
    expect(app.text()).toContain('We would start here')
    await app.press('One topic later')
    expect(place(app)).toBe(found + 1)
    expect(app.text()).toContain('You start here')
    await app.press('One topic earlier')
    expect(app.text()).toContain('We would start here')
    await app.press('One topic earlier')
    expect(place(app)).toBe(found - 1)
    expect(app.text()).not.toContain('We would start here')
    await app.press('Start here')

    const { progress, rounds } = app.workspace
    expect(rounds.step()).toEqual({ key: keyOf(found - 1), kind: 'lesson' })
    expect(app.path()).toBe('/courses/module/cs-structures?session=active')
    const state = app.stored() as LearningProgress
    const solved = [...tries].filter(([topic, right]) => right && topic < found - 1)
    for (let n = 0; n < found - 1; n++) {
      expect(progress.isUnitSolved(keyOf(n))).toBe(true)
      // Only a solved problem shows that somebody knows a topic.
      const shown = solved.some(([topic]) => topic === n)
      expect(!state.ideas![keyOf(n)]!.assumed).toBe(shown)
    }
    expect(Object.keys(state.ideas!)).toHaveLength(found - 1)
    // Knowing something is no lesson, whether the learner has shown it or not.
    expect(lessonsLearned(state)).toBe(0)
    expect(state.xp).toBe(0)
    app.wrapper.unmount()

    // The next search would find little more. One topic after the other is quicker now.
    const later = await openApp('/learn', { ...state, round: undefined })
    expect(later.buttons()).not.toContain('I know some of this')
    later.wrapper.unmount()
  })

  describe('on the next day', () => {
    /** Skip some topics and open the first question of the next day. */
    async function tomorrow() {
      const app = await openApp(page, structures)
      await search(app, 20)
      const lesson = { key: keyOf(place(app)), kind: 'lesson' }
      await app.press('Start here')
      expect(app.workspace.rounds.current()!.steps).toEqual([lesson])
      app.wrapper.unmount()
      day(1)
      const next = await openApp('/learn', app.stored())
      await next.press('Start')
      const { steps } = next.workspace.rounds.current()!
      expect(steps).toEqual([{ key: steps[0]!.key, kind: 'check' }, lesson])
      expect(next.text()).toContain('From a topic that we take as known')
      expect(next.text()).not.toContain('Last seen')
      return { next, key: steps[0]!.key, lesson, progress: next.workspace.progress }
    }

    it('one right answer gives a skipped topic a date', async () => {
      const { next, key, lesson, progress } = await tomorrow()
      await answer(next, true)
      expect(next.text()).not.toContain('step by step')
      expect(progress.progressState.ideas![key]).toMatchObject({ gap: 14, last: Date.now() })
      expect(progress.progressState.ideas![key]).not.toHaveProperty('assumed')
      expect(next.workspace.rounds.current()!.steps[1]).toEqual(lesson)
      next.wrapper.unmount()
    })

    it('nobody hears how long they have known what the app has never asked', async () => {
      const app = await openApp('/learn', structures)
      app.workspace.progress.skipTopics([keyOf(1)])
      day(30)
      await app.press('Start')
      expect(app.workspace.rounds.step()!.kind).toBe('check')
      await answer(app, true)
      expect(app.buttons()).toContain('Continue')
      expect(app.text()).not.toContain('You still knew this')
      app.wrapper.unmount()
    })

    it('a miss brings the topic itself in place of the next one', async () => {
      const { next, key, progress } = await tomorrow()
      await answer(next, false)
      await next.press('Show me how')
      expect(next.text()).toContain('Now we go through this topic step by step.')
      expect(next.buttons()).not.toContain('Look at it again')
      expect(progress.isUnitSolved(key)).toBe(false)
      expect(progress.progressState.ideas).not.toHaveProperty(key)
      // It says nothing about what the learner forgets.
      expect(progress.progressState.tries ?? '').toBe('')
      await next.press('Continue')
      const { title } = next.workspace.catalog.getRow(key)!
      expect(next.wrapper.get('.units h2').text()).toBe(title)
      next.wrapper.unmount()
    })
  })

  it('names the skipped topics on the page of the course and promises no start from zero', async () => {
    const app = await openApp('/find/computer-science')
    await app.press('This is new to me')
    await app.press('This is new to me')
    await app.press('One topic later')
    expect(app.text()).toContain('We take one topic as known')
    await app.press('Start here')
    await app.router.push('/learn')
    expect(app.text()).not.toContain('from zero')
    await app.router.push('/courses/computer-science')
    await vi.waitFor(() => expect(app.wrapper.find('.topic').exists()).toBe(true))
    const titles = () => app.wrapper.findAll('.topic-title').map((item) => item.text())
    expect(titles()[0]).toContain('Taken as known')
    expect(titles()[1]).not.toContain('Taken as known')
    // After the first right answer it has a tick like any other topic.
    day(1)
    app.workspace.progress.answerIdea('computer-science:program', true)
    await nextTick()
    expect(titles()[0]).not.toContain('Taken as known')
    expect(titles()[0]).toContain('✓')
    expect(titles()[1]).not.toContain('✓')
    app.wrapper.unmount()
  })

  it('praises somebody who knows only something that comes later', async () => {
    const app = await openApp(page, structures)
    await answer(app, true)
    await app.press('Continue')
    while (buttons(app).includes('This is new to me')) await app.press('This is new to me')
    const praise = 'You already know some of what comes. That part will be quick.'
    expect(place(app)).toBe(0)
    expect(app.text()).toContain(praise)
    expect(app.text()).not.toContain('Good that we looked.')
    while (place(app) < 10) await app.press('One topic later')
    expect(app.text()).not.toContain(praise)
    app.wrapper.unmount()
  })

  /** The page of somebody who wants to learn biology and lacks only the topics about life. */
  async function beforeBiology() {
    const app = await openApp('/learn', null, true)
    await app.arrive()
    const { catalog, progress } = app.workspace
    const idsOf = (course: string) => catalog.getOrderedCourseLessons(course).map(({ id }) => id)
    progress.toggleSelection(idsOf('biology'))
    progress.skipTopics(idsOf('school-measurement').map((id) => 'school-measurement:' + id))
    await nextTick()
    await app.press('I know some of this')
    expect(app.path()).toBe('/find/school-life')
    return { app, first: idsOf('biology')[0]! }
  }

  it('goes on with the subject of the learner when they know enough of another one', async () => {
    const { app, first } = await beforeBiology()
    const { catalog, progress } = app.workspace
    while (buttons(app).includes('This is new to me')) await app.press('This is new to me')
    expect(app.text()).toContain('We would start here')
    let known = 0
    for (; buttons(app).includes('One topic later'); known++) await app.press('One topic later')
    expect(known).toBeGreaterThan(2)
    const enough = 'You know enough from “School Biology” for now.'
    expect(app.text()).toContain(enough)
    expect(app.text()).toContain('We go on with “Introduction to Biology”')
    expect(app.wrapper.get('h1').text()).toBe(catalog.getLesson(first)!.title)
    // The page needs the texts of this course to tell what the topic is good for.
    expect(catalog.getLesson(first)).toHaveProperty('sections')
    expect(buttons(app)).toEqual(['Go on', 'One topic earlier'])

    await app.press('One topic earlier')
    expect(app.text()).not.toContain(enough)
    await app.press('One topic later')
    await app.press('Go on')
    expect(app.path()).toBe('/learn/' + first)
    const ideas = Object.keys(progress.progressState.ideas!)
    expect(ideas.filter((key) => key.startsWith('school-life:'))).toHaveLength(known)
    // The learner wants to learn biology. The search in between was only a detour.
    expect(progress.progressState.start).toEqual({ course: 'biology', after: ideas.length })
    app.wrapper.unmount()
  })

  it('goes back far enough to change the start', async () => {
    const { app, first } = await beforeBiology()
    while (app.wrapper.findComponent(InlineReview).exists()) {
      await choose(app, true)
      await app.press('Continue')
    }
    const { catalog } = app.workspace
    expect(app.wrapper.get('h1').text()).toBe(catalog.getLesson(first)!.title)
    const [, all] = /We take (\d+) topics as known/.exec(app.text())!
    // Biology needs only some of these topics now, so one topic less would change nothing.
    await app.press('One topic earlier')
    expect(app.text()).toContain('You start here')
    const { title } = catalog
      .getOrderedCourseLessons('school-life')
      .find((lesson) => lesson.title === app.wrapper.get('h1').text())!
    const [, less] = /We take (\d+) topics as known/.exec(app.text())!
    expect(Number(less)).toBeLessThan(Number(all) - 1)
    await app.press('Start here')
    expect(app.text()).toContain(title)
    app.wrapper.unmount()
  })

  it('starts at the topic on the page even if another subject would come next', async () => {
    const app = await openApp(page, { selectedModules: ['cs-structures', 'ee-two-port'] })
    app.workspace.progress.solveUnit('cs-structures', 'contract/alpha')
    app.workspace.progress.solveUnit('cs-structures', 'contract/beta')
    app.workspace.progress.solveUnit('cs-structures', 'contract')
    await search(app, 1)
    await app.press('One topic later')
    const title = app.wrapper.get('h1').text()
    await app.press('Start here')
    expect(app.path()).toBe('/courses/module/cs-structures?session=active')
    expect(app.wrapper.get('.units h2').text()).toBe(title)
    app.wrapper.unmount()
  })

  it('shows the topic that the round has chosen and not the first one that is open', async () => {
    const app = await openApp('/learn', structures)
    const { progress, rounds } = app.workspace
    progress.skipTopics([...Array(9).keys()].map(keyOf))
    // The learner has missed a question about both topics. The latest one comes first.
    for (const topic of [3, 6]) progress.answerIdea(keyOf(topic), false, Date.now(), { open: true })
    await nextTick()
    await app.press('Start')
    for (const topic of [6, 3]) {
      expect(rounds.step()).toEqual({ key: keyOf(topic), kind: 'lesson' })
      expect(app.wrapper.get('.units h2').text()).toBe(units[topic]!.title)
      await app.press('Try the problem')
      await app.type(units[topic]!.answers![0]!)
      await app.press('Save & continue')
      expect(progress.isUnitSolved(keyOf(topic))).toBe(true)
      if (topic === 6) await app.press('One more lesson')
    }
    app.wrapper.unmount()
  })

  it('starts a new round after a finished one', async () => {
    const app = await openApp('/round', structures)
    await app.lesson('2')
    expect(app.text()).toContain('Now you can')
    await app.router.push(page)
    await vi.waitFor(() => expect(app.wrapper.findComponent(CourseExercise).exists()).toBe(true))
    await search(app, 0)
    await app.press('Start here')
    expect(app.path()).toBe('/courses/module/cs-structures?session=active')
    expect(app.wrapper.get('.units h2').text()).toBe(units[1]!.title)
    app.wrapper.unmount()
  })

  it('leaves the next page alone after the learner has gone', async () => {
    const app = await openApp('/learn', structures, true)
    const scroll = vi.spyOn(window, 'scrollTo')
    await app.router.push(page)
    await vi.waitFor(() => expect(app.wrapper.find('.find').exists()).toBe(true))
    await app.wrapper.get('.focus-bar .close').trigger('click')
    await vi.waitFor(() => expect(app.path()).toBe('/learn'))
    scroll.mockClear()
    await app.arrive()
    expect(scroll).not.toHaveBeenCalled()
    scroll.mockRestore()
    app.wrapper.unmount()
  })

  it('counts every topic that it takes as known, also those of other subjects', async () => {
    const app = await openApp('/find/calculus')
    while (buttons(app).includes('This is new to me')) await app.press('This is new to me')
    expect(app.text()).toMatch(/First come \d+ topics from “School Mathematics”\./)
    // These topics have no small lessons yet, and an older lesson has no way past it.
    expect(app.text()).not.toContain('You can skip')
    expect(app.text()).not.toContain('as known')
    await app.press('One topic later')
    expect(app.text()).toContain('We take one topic as known')
    const [, more] = /We also take (\d+) topics from other subjects as known/.exec(app.text())!
    await app.press('Start here')
    const ideas = Object.keys(app.workspace.progress.progressState.ideas!)
    expect(ideas).toHaveLength(1 + Number(more))
    app.wrapper.unmount()
  })

  it('promises a way past topics of other subjects only if there is one', async () => {
    const app = await openApp('/find/artificial-intelligence')
    while (buttons(app).includes('This is new to me')) await app.press('This is new to me')
    expect(app.text()).toMatch(/First comes? .* from “Introduction to Computer Science”\./)
    expect(app.text()).toContain('You can skip what you know.')
    await app.press('Start here')
    expect(app.path()).toBe('/play/computer-science/program/alpha?session=active')
    // There are many of them, so the learner can look for their place here too.
    expect(app.buttons()).toContain('I know some of this')
    app.wrapper.unmount()
  })

  it('stores nothing before the learner has decided', async () => {
    for (const state of [structures, null]) {
      const app = await openApp('/learn', state)
      const before = app.stored()
      await app.press('I know some of this')
      if (state) await answer(app, true)
      else await choose(app, true)
      await app.press('Continue')
      await app.wrapper.get('.focus-bar .close').trigger('click')
      await vi.waitFor(() => expect(app.path()).toBe('/learn'))
      expect(app.stored()).toEqual(before)
      app.wrapper.unmount()
    }
  })

  it('takes a quick second tap for one answer', async () => {
    const app = await openApp(page, structures)
    const { element } = app.wrapper
      .findAll<HTMLButtonElement>('button')
      .find((item) => item.text() === 'This is new to me')!
    element.click()
    element.click()
    const share = () => app.wrapper.get('progress').attributes('value')
    await vi.waitFor(() => expect(share()).toBe(String(1 / 8)))
    // Two misses in a row would end the search.
    await vi.waitFor(() => expect(buttons(app)).toContain('This is new to me'))
    expect(share()).toBe(String(1 / 8))
    app.wrapper.unmount()
  })

  it('shows no old problem while the texts of the next one are on their way', async () => {
    const app = await openApp(page, structures, true)
    expect(app.text()).toContain('Loading texts…')
    expect(app.wrapper.findComponent(CourseExercise).exists()).toBe(false)
    await app.arrive()
    await vi.waitFor(() => expect(asked(app)).toBe(1))
    expect(app.text()).not.toContain('Loading texts…')
    const button = app.wrapper
      .findAll('button')
      .find((item) => item.text() === 'This is new to me')!
    void button.trigger('click')
    await nextTick()
    expect(app.wrapper.findComponent(CourseExercise).exists()).toBe(false)
    await vi.waitFor(() => expect(asked(app)).toBe(0))
    app.wrapper.unmount()
  })

  it('trusts an answer among few options less than a typed one', async () => {
    const app = await openApp('/find/computer-science')
    const topics = topicsAhead(app.workspace, 'computer-science')
    const luck = await choose(app, true)
    await app.press('Continue')
    const { skillIds } = app.wrapper.getComponent(InlineReview).props('assessment') as Assessment
    const [id] = app.workspace.catalog.getSkill(skillIds[0]!)!.lessonIds
    const after = (luck: number) => nextStep(topics.length, [{ topic: 1, right: true, luck }])
    expect(after(luck)).toEqual({ ask: topics.indexOf('computer-science:' + id) })
    expect(after(luck)).not.toEqual(after(0.07))
    app.wrapper.unmount()
  })

  it('shows on the page of a degree course which topics count as known', async () => {
    const app = await openApp('/courses/module/cs-structures')
    app.workspace.progress.skipTopics([keyOf(0), keyOf(2)])
    await nextTick()
    const titles = app.wrapper.findAll('.topic-title').map((item) => item.text())
    expect(titles.slice(0, 4).map((text) => text.includes('Taken as known'))).toEqual([
      true,
      false,
      true,
      false,
    ])
    // Its small lessons have no tick, because the learner has not gone through them.
    const links = app.wrapper.findAll('.steps a')
    expect(links.map((link) => link.classes('solved'))).toEqual([false, false, false])
    app.wrapper.unmount()
  })

  it('goes back to the start page of a course with nothing to look for', async () => {
    for (const course of ['cs-structures', 'no-such-course']) {
      const app = await openApp('/find/' + course, {
        ...structures,
        solvedUnits: units.slice(1).map((unit) => 'cs-structures:' + unit.id),
      })
      await vi.waitFor(() => expect(app.path()).toBe('/learn'))
      app.wrapper.unmount()
    }
  })

  it('tells somebody who knows everything and goes on with the next subject', async () => {
    const app = await openApp(page, structures)
    await search(app, units.length)
    while (buttons(app).includes('One topic later')) await app.press('One topic later')
    expect(app.text()).toContain('You know all of this already.')
    await app.press('Go on')
    expect(app.workspace.progress.isUnitSolved(keyOf(units.length - 1))).toBe(true)
    app.wrapper.unmount()
  })
})
