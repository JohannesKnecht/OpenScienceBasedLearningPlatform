import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { createMemoryHistory } from 'vue-router'
import { createLearningApp } from '../workspaceApp'
import { publicOptions } from '../public/options'
import type { AssessmentItem, CurriculumDocument } from '../content/model'
import type { LearningProgress } from '../lib/learningEngine'

const cleanups: (() => void)[] = []
afterEach(() => {
  cleanups.splice(0).forEach((fn) => fn())
  vi.restoreAllMocks()
  vi.useRealTimers()
})
const settle = async () => {
  await flushPromises()
  await vi.dynamicImportSettled()
  await flushPromises()
}
async function open(path: string, curriculum: CurriculumDocument = publicOptions.curriculum) {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
  const el = document.createElement('div')
  document.body.append(el)
  let lessons: LearningProgress | null = null
  const { app, router, workspace } = createLearningApp(
    {
      ...publicOptions,
      curriculum,
      learning: {
        load: () => lessons,
        save: (snapshot) => {
          lessons = snapshot
        },
      },
      flashcards: { cards: publicOptions.flashcards!.cards },
    },
    createMemoryHistory(),
  )
  await router.push(path)
  await router.isReady()
  app.mount(el)
  cleanups.push(() => {
    app.unmount()
    el.remove()
  })
  const click = async (label: string) => {
    const link = [...el.querySelectorAll<HTMLElement>('button, a')].find((item) =>
      item.textContent?.trim().startsWith(label),
    )
    if (!link) throw new Error(`Missing button or link for "${label}"`)
    link.click()
    await settle()
  }
  async function answer(value: string) {
    const option = [...el.querySelectorAll<HTMLInputElement>('input[type=radio]')].find(
      (input) => input.value === value,
    )
    if (!option) throw new Error(`Missing answer option "${value}"`)
    option.click()
    await settle()
    await click('Check answer')
  }
  return {
    el,
    router,
    workspace,
    click,
    answer,
    lessonSnapshot: () => lessons,
  }
}

function correct(item: AssessmentItem) {
  if (item.type !== 'multiple-choice') throw new Error('test expects selectable answers')
  return item.correctAnswer
}

describe('guided learning', () => {
  it.each(['programming-basics', 'software-basics'])(
    'keeps the old %s course link',
    async (old) => {
      const { router, workspace } = await open('/graph?course=' + old)
      expect(router.currentRoute.value.query.course).toBe('computer-science')
      expect(
        workspace.catalog.getOrderedCourseLessons('computer-science').map((l) => l.id),
      ).toEqual(expect.arrayContaining(['assignment', 'cs-bfs', 'unit-tests']))
    },
  )
  it('teaches a lesson, lets the learner practise it and asks about it on the next day', async () => {
    const start = new Date(2026, 8, 7, 18).getTime()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(start)
    const { el, router, workspace, click, answer } = await open('/')
    // One thing to do and one way to something else.
    expect(
      [...el.querySelectorAll('main button, main a')].map((item) => item.textContent?.trim()),
    ).toEqual([
      'Start',
      'Choose a course',
      'I know some of this',
      'I was here before',
      'View calendar',
    ])
    expect(el.querySelector('.assessment-runner')).toBeNull()
    await click('Start')
    expect(router.currentRoute.value.path).toBe('/learn/program')
    expect(el.querySelector('.focus-bar')).not.toBeNull()
    expect(el.textContent).toContain('Worked example')
    // Keep actual reading order aligned with the compiler's prerequisite check.
    const introduction = workspace.catalog
      .getLesson('program')!
      .sections[0]!.body[0]!.split('`')[0]!
    const definition = el.querySelector('.term-list')!
    const paragraph = [...el.querySelectorAll('p')].find((item) =>
      item.textContent?.includes(introduction),
    )!
    expect(
      definition.compareDocumentPosition(paragraph) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    await click('Dark')
    expect(el.textContent).toContain('The result is Lit.')
    await click('Next step')
    await click('Dark')
    expect(el.textContent).toContain('Correct.')
    await click('Start practice')
    expect(router.currentRoute.value.path).toBe('/practice/program')
    const bank = workspace.catalog.getAssessment('program-check')!
    await answer(correct(bank.items[0]!))
    await click('Next question')
    await answer(correct(bank.items[1]!))
    expect(el.textContent).toContain('Done!')
    expect(el.textContent).toContain('Tomorrow the app asks you a short question about it.')
    // The lesson counts now, also if the phone drops the page before the next tap.
    expect(workspace.rounds.step()).toBeUndefined()
    vi.mocked(window.scrollTo).mockClear()
    await click('Continue learning')
    expect(router.currentRoute.value.path).toBe('/round')
    expect(el.querySelector('.round h1')?.textContent).toBe('Done!')
    expect(el.textContent).toContain('Next:')
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0 })
    await click('Done for today')
    expect(router.currentRoute.value.path).toBe('/learn')
    expect(el.textContent).toContain('See you tomorrow.')

    vi.setSystemTime(start + 86_400_000)
    await router.push('/round')
    await settle()
    expect(el.textContent).toContain('Last seen yesterday')
    const review = workspace.catalog.getReviewAssessmentForSkill('program')!
    await answer(correct(review.items[0]!))
    expect(el.textContent).toContain('This was: What is a program?')
    expect(workspace.progress.progressState.ideas).toMatchObject({
      'computer-science:program': { gap: 2, asked: 1 },
    })
    await click('Continue')
    expect(router.currentRoute.value.path).toMatch(/^\/learn\/|^\/courses\/module\//)
  })

  it('selects content as a goal from the shared graph and does not jump into a lesson', async () => {
    const { el, workspace, router, click } = await open('/graph?course=software-basics')
    expect(el.querySelectorAll('.map-arrows > path').length).toBeGreaterThan(0)
    el.querySelector<HTMLButtonElement>('[data-lesson-id="unit-tests"]')!.click()
    await settle()
    expect(el.querySelector('#selected-lesson')?.textContent).toBe(
      workspace.catalog.getLesson('unit-tests')!.title,
    )
    await click('Add lesson')
    expect(router.currentRoute.value.path).toBe('/learn')
    expect(workspace.progress.targetLessonIds.value).toEqual(['unit-tests'])
    expect(workspace.rounds.ahead().lesson).toBe('computer-science:program')
    await click('Start')
    expect(router.currentRoute.value.path).toBe('/learn/program')
  })

  it('opens old lesson and practice links in the complete course reader', async () => {
    const { router } = await open('/learn/assignment')
    expect(router.currentRoute.value.path).toBe('/courses/computer-science')
    expect(router.currentRoute.value.query.lesson).toBe('assignment')
    await router.push('/practice/assignment')
    expect(router.currentRoute.value.query.view).toBe('exercises')
    await router.push('/learn/cards')
    expect(router.currentRoute.value.path).toBe('/learn')
    await router.push('/diagnostic')
    expect(router.currentRoute.value.path).toBe('/learn')
  })
})

it('previews the complete lesson deck from the graph without a trace in the progress', async () => {
  const { el, click, lessonSnapshot } = await open(
    '/graph?course=computer-science&lesson=dictionaries',
  )
  await click('Browse lesson')
  const cards = () => [
    ...el.querySelectorAll<HTMLDetailsElement>('#topic-dictionaries .cards details'),
  ]
  const previews = cards()
  expect(previews.length).toBeGreaterThan(1)
  expect(previews.every((card) => !card.open)).toBe(true)
  const fronts = previews.map((card) => card.querySelector('summary')!.textContent)
  expect(fronts[0]).toBe('What is a dictionary in Python?')
  const definition = previews[0]!
  definition.querySelector('summary')!.click()
  expect(definition.querySelector('p')!.textContent).toContain('each unique key')
  expect(cards().filter((card) => card.open)).toHaveLength(1)
  expect(el.querySelector('.cards a')).toBeNull()
  await click('Flashcards')
  expect(cards().map((card) => card.querySelector('summary')!.textContent)).toEqual(fronts)
  expect(cards().every((card) => !card.open)).toBe(true)
  expect(lessonSnapshot()).toBeNull()
})

it('shows the cards of a case study at once in the preview and after a prediction in a round', async () => {
  const path = '/courses/module/ee-estimation'
  const { el, router, workspace, click, lessonSnapshot } = await open(path, {
    ...publicOptions.curriculum,
    degreeModules: publicOptions.curriculum.degreeModules?.map((row) =>
      row.id === 'ee-estimation' ? { ...row, units: undefined } : row,
    ),
  })
  expect(el.querySelectorAll('.cards details')).toHaveLength(4)
  el.querySelector<HTMLElement>('.cards summary')!.click()
  expect(el.querySelector('.cards details[open]')).not.toBeNull()
  expect(el.querySelector<HTMLTextAreaElement>('#prediction')?.required).toBe(false)
  expect(lessonSnapshot()).toBeNull()
  workspace.progress.toggleModule('ee-estimation')
  await router.push('/round')
  await settle()
  expect(router.currentRoute.value.fullPath).toBe(path + '?session=active')
  expect(el.querySelector('.cards')).toBeNull()
  const input = el.querySelector<HTMLTextAreaElement>('#prediction')!
  input.value = 'Use the voltage and current at the same port.'
  input.dispatchEvent(new Event('input'))
  await settle()
  await click('Show worked solution')
  expect(el.querySelectorAll('.cards details')).toHaveLength(4)
  expect(workspace.progress.progressState.completedModules ?? []).toEqual([])
})

it('sets an engineering goal and navigates to the lab and back', async () => {
  const { el, workspace, click, router } = await open('/learn')
  await click('Choose a course')
  expect(router.currentRoute.value.name).toBe('courses')
  const lab = el.querySelector('a[href*="lab/electrical-engineering"]')!
  lab.closest('article')!.querySelector('button')!.click()
  await settle()
  expect(workspace.progress.targetLessonIds.value).toContain('ee-divider')
  await click('Open lab')
  expect(el.querySelector('h1')?.textContent).toContain('Design a sensor input')
  await click('← Courses')
  expect(router.currentRoute.value.name).toBe('courses')
  expect(el.querySelector('.courses .active h2')?.textContent).toBe('Electrical Engineering I')
})

it('uses the selected course and its prerequisites', async () => {
  const { el, workspace, click, lessonSnapshot } = await open('/courses')
  const article = el.querySelector('[aria-labelledby="course-electrical-engineering"]')!
  expect(article.querySelector('a[href*="course=electrical-engineering"]')).not.toBeNull()
  expect(article.querySelectorAll('details li')).toHaveLength(3)
  expect(el.querySelector('.courses .start')).toBeNull()
  article.querySelector('button')!.click()
  await settle()
  expect(lessonSnapshot()?.targetLessonIds).toContain('ee-divider')
  expect(workspace.progress.targetPathLessons.value.length).toBeGreaterThan(
    workspace.progress.targetLessonIds.value.length,
  )
  // The path starts with the first lesson that the course needs.
  const first = workspace.progress.targetPathLessons.value[0]!.id
  expect(workspace.rounds.ahead().lesson!.split(':')[1]).toBe(first)
  await click('Clear selection')
  expect(lessonSnapshot()?.targetLessonIds).toEqual([])
  expect(el.querySelector('.courses .active')).toBeNull()
})

it('asks for a written answer the second time and counts the first try', async () => {
  const { el, workspace, click, router } = await open('/learn')
  const key = 'computer-science:program'
  const due = { gap: 4, due: Date.now() - 1, last: Date.now() - 4 * 86_400_000 }
  workspace.progress.completeAssessment('program-check', {
    passed: true,
    correctCount: 2,
    totalCount: 2,
    itemResults: workspace.catalog
      .getAssessment('program-check')!
      .items.slice(0, 2)
      .map((item) => ({ itemId: item.id, skillId: item.skillId, correct: true })),
  })
  workspace.progress.progressState.ideas = { [key]: { ...due, asked: 2 } }
  await router.push('/round')
  await settle()
  expect(el.textContent).toContain('How many dots remain?')
  const input = el.querySelector<HTMLInputElement>('.inline-review input[type=text]')!
  input.value = '3'
  input.dispatchEvent(new Event('input', { bubbles: true }))
  await settle()
  await click('Check answer')
  expect(el.textContent).not.toContain('Try again')
  expect(workspace.progress.progressState.evidence).toMatchObject([
    { kind: 'application', correct: false, retry: false },
  ])
  expect(workspace.progress.progressState.ideas![key]).toMatchObject({ gap: 1, misses: 1 })
})
