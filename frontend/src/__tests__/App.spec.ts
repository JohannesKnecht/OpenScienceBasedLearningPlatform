import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { createMemoryHistory } from 'vue-router'
import { createLearningApp } from '../workspaceApp'
import { publicOptions } from '../public/options'
import type { AssessmentItem, CurriculumDocument } from '../content/model'
import type { LearningProgress } from '../lib/learningEngine'
import type { FlashcardSchedule } from '../lib/flashcardEngine'

const cleanups: (() => void)[] = []
afterEach(() => {
  cleanups.splice(0).forEach((fn) => fn())
  vi.restoreAllMocks()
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
  let cards: FlashcardSchedule = {}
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
      flashcards: {
        cards: publicOptions.flashcards!.cards,
        persistence: {
          load: () => cards,
          save: (snapshot) => {
            cards = snapshot
            return true
          },
        },
      },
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
    cardSnapshot: () => cards,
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
  it('teaches first, introduces all four cards and blocks the lesson during recall', async () => {
    const { el, router, workspace, click, answer, cardSnapshot } = await open('/')
    expect(el.textContent).toContain('Start Learning Session')
    expect(el.querySelector('[aria-label="Selected programs"]')?.textContent).toContain(
      'All study programs selected',
    )
    const programs = workspace.catalog.allTracks.filter((field) =>
      field.tags.includes('first-semester'),
    )
    expect(el.querySelectorAll('.course-pill[data-selection-kind=program]')).toHaveLength(
      programs.length,
    )
    expect(el.querySelectorAll('.course-pill svg')).toHaveLength(programs.length)
    expect(el.querySelector('[data-selection-id=field-physics]')?.getAttribute('data-art')).toBe(
      'physics-1',
    )
    expect(el.querySelector('.assessment-runner')).toBeNull()
    expect(el.querySelector('nav[aria-label="Study modes"]')).toBeNull()
    expect(el.textContent).not.toContain('Choose a study mode')
    await click('Start Learning Session')
    expect(el.querySelector('.flashcard')).toBeNull()
    expect(cardSnapshot()).toEqual({})
    expect(workspace.session.state.phase).toBe('lesson')
    expect(workspace.session.state.remaining.newCards).toBe(4)
    expect(el.querySelector('.session-phases [aria-current=step]')?.textContent).toContain('Lesson')
    expect(
      el.querySelector('progress[aria-label="Session steps completed"]')?.getAttribute('max'),
    ).toBe('5')
    expect(el.textContent).toContain('What is a program?')
    expect(el.textContent).toContain('Run ON to light the lamp')
    expect(el.textContent).not.toContain('Run OFF')
    await click('Run ON')
    expect(el.querySelector('output')?.textContent).toContain('Lit')
    expect(el.textContent).toContain('Run OFF next')
    await click('Run OFF')
    expect(el.querySelector('output')?.textContent).toContain('Dark')
    expect(el.textContent).toContain('Run ON to light the lamp')
    await click('Run ON')
    await answer('The program')
    expect(workspace.progress.isSkillMastered('program')).toBe(false)
    await click('Continue the lesson')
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
    await click('Continue learning')
    expect(workspace.session.state.phase).toBe('newCards')
    expect(el.textContent).toContain('Daily card')
    await router.push('/learn/program')
    await settle()
    expect(router.currentRoute.value.fullPath).toBe('/learn?session=active')
    expect(el.querySelector('.flashcard')).not.toBeNull()
    await click('Reveal answer')
    vi.mocked(window.scrollTo).mockClear()
    await click('Good')
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0 })
    expect(Object.values(cardSnapshot())[0]?.memory?.reps).toBe(1)
    expect(workspace.session.state.remaining.newCards).toBe(3)
    expect(el.querySelector('.session-phases [aria-current=step]')?.textContent).toContain(
      'New cards',
    )
    while (el.querySelector('.flashcard')) {
      await click('Reveal answer')
      await click('Easy')
    }
    expect(el.textContent).toContain('Session complete')
    expect(Object.keys(cardSnapshot())).toHaveLength(4)
    expect(router.currentRoute.value.path).toBe('/learn')
  })

  it('offers an overdue review as the next exercise, not on a separate page', async () => {
    const { el, workspace, click, answer, router } = await open('/learn')
    const bank = workspace.catalog.getAssessment('program-check')!
    workspace.progress.completeAssessment(bank.id, {
      passed: true,
      correctCount: 2,
      totalCount: 2,
      itemResults: bank.items
        .slice(0, 2)
        .map((item) => ({ itemId: item.id, skillId: item.skillId, correct: true })),
    })
    workspace.progress.progressState.skillProgress.program!.reviewDueAt = '2020-01-01T00:00:00.000Z'
    workspace.progress.setDailyLessonGoal(0)
    expect(el.querySelector('.inline-review')).toBeNull()
    await click('Start Learning Session')
    expect(el.querySelector('.inline-review')).not.toBeNull()
    const question = workspace.catalog.getReviewAssessmentForSkill('program')!.items[0]!
    await answer(correct(question))
    await click('Continue')
    expect(el.querySelector('.inline-review')).toBeNull()
    expect(el.querySelector('.flashcard')).toBeNull()
    expect(router.currentRoute.value.path).toBe('/learn')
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
    expect(el.querySelector('.course-scroll')?.textContent).toContain('Computer Science')
    expect(el.querySelector('.selected-courses')?.textContent).not.toContain('All courses selected')
    expect(el.textContent).toContain('Start Learning Session')
  })

  it('groups a fully selected program and displays only additional courses with matching artwork', async () => {
    const { el, workspace, router, click } = await open('/courses?field=field-physics')
    await click('Focus this program')
    expect(workspace.progress.programSelection('field-physics').all).toBe(true)
    await router.push('/learn')
    await settle()
    expect(el.querySelector('[aria-label="Selected programs"]')).not.toBeNull()
    expect(el.querySelectorAll('.course-pill')).toHaveLength(1)
    expect(el.querySelector('.course-pill')?.textContent).toContain('Physics')
    expect(el.querySelector('.course-pill')?.getAttribute('data-art')).toBe('physics-1')
    expect(el.querySelector('.course-pill svg')).not.toBeNull()
    workspace.progress.toggleSelection(['program'])
    await settle()
    expect(el.querySelector('[aria-label="Selected programs and courses"]')).not.toBeNull()
    expect(el.querySelectorAll('.course-pill')).toHaveLength(2)
    expect(
      el.querySelector('[data-selection-id=computer-science] [aria-hidden=true]'),
    ).not.toBeNull()
    const first = workspace.progress.programSelection('field-physics').modules[0]!
    workspace.progress.toggleModule(first)
    await settle()
    expect(el.querySelector('[aria-label="Selected courses"]')).not.toBeNull()
    expect(el.querySelector('[data-selection-id=field-physics]')).toBeNull()
    expect(el.querySelector('[data-selection-id=physics-1] svg')).not.toBeNull()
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

it('previews the complete lesson deck from the graph without using a daily card', async () => {
  const { el, click, cardSnapshot, lessonSnapshot } = await open(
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
  expect(cardSnapshot()).toEqual({})
  expect(lessonSnapshot()).toBeNull()
})

it('shows module cards immediately in preview and after a prediction in a session', async () => {
  const path = '/courses/module/ee-estimation'
  const { el, router, workspace, click, cardSnapshot, lessonSnapshot } = await open(path, {
    ...publicOptions.curriculum,
    degreeModules: publicOptions.curriculum.degreeModules?.map((row) =>
      row.id === 'ee-estimation' ? { ...row, units: undefined } : row,
    ),
  })
  expect(el.querySelectorAll('.cards details')).toHaveLength(4)
  el.querySelector<HTMLElement>('.cards summary')!.click()
  expect(el.querySelector('.cards details[open]')).not.toBeNull()
  await router.push(path + '?session=active')
  await settle()
  expect(router.currentRoute.value.fullPath).toBe(path)
  expect(el.querySelector<HTMLTextAreaElement>('#prediction')?.required).toBe(false)
  workspace.session.start()
  workspace.session.select('lesson', 'Case study', 'module:ee-estimation')
  await router.push(path + '?session=active')
  await settle()
  expect(el.querySelector('.cards')).toBeNull()
  const input = el.querySelector<HTMLTextAreaElement>('#prediction')!
  input.value = 'Use the voltage and current at the same port.'
  input.dispatchEvent(new Event('input'))
  await settle()
  await click('Show worked solution')
  expect(el.querySelectorAll('.cards details')).toHaveLength(4)
  expect(cardSnapshot()).toEqual({})
  expect(lessonSnapshot()).toBeNull()
})

it('sets an engineering goal and navigates to the lab and back', async () => {
  const { el, workspace, click, router } = await open('/learn')
  await click('Courses')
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

it('uses the selected course and its prerequisites while keeping the lesson first', async () => {
  const { el, workspace, router, click, lessonSnapshot } = await open('/courses')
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
  await click('Start learning')
  expect(workspace.session.state.phase).toBe('lesson')
  expect(workspace.session.state.active).toBe(true)
  expect(el.querySelector('.flashcard')).toBeNull()
  await router.push('/courses')
  await settle()
  expect(workspace.session.state.active).toBe(false)
  await click('Clear selection')
  expect(lessonSnapshot()?.targetLessonIds).toEqual([])
  expect(el.querySelector('.courses .active')).toBeNull()
})

it('asks for a written answer on the second spaced check and separates the retry', async () => {
  const { el, workspace, click } = await open('/learn')
  const state = workspace.progress.progressState.skillProgress.program!
  workspace.progress.setDailyLessonGoal(0)
  state.reviewCount = 1
  state.lastAssessedAt = new Date(Date.now() - 3 * 86400000).toISOString()
  state.reviewDueAt = new Date(Date.now() - 1000).toISOString()
  await click('Start Learning Session')
  expect(el.textContent).toContain('Independent application')
  const submit = async (answer: string) => {
    const input = el.querySelector<HTMLInputElement>('.inline-review input[type=text]')!
    input.value = answer
    input.dispatchEvent(new Event('input', { bubbles: true }))
    await settle()
    await click('Check answer')
  }
  await submit('3')
  await click('Try again')
  await submit('1')
  expect(workspace.progress.progressState.evidence).toMatchObject([
    { kind: 'application', correct: false, retry: false },
    { kind: 'application', correct: true, retry: true },
  ])
  expect(state.reviewCount).toBe(2)
})
