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
    expect(link, label).toBeDefined()
    link!.click()
    await settle()
  }
  async function answer(value: string) {
    const option = [...el.querySelectorAll<HTMLInputElement>('input[type=radio]')].find(
      (input) => input.value === value,
    )
    expect(option, value).toBeDefined()
    option!.click()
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
  it('starts on demand, walks through a lesson and practice, then serves a translation automatically', async () => {
    const { el, router, workspace, click, answer, cardSnapshot } = await open('/')
    expect(el.textContent).toContain('Start Learning Session')
    expect(el.querySelector('.assessment-runner')).toBeNull()
    expect(el.querySelector('nav[aria-label="Study modes"]')).toBeNull()
    expect(el.textContent).not.toContain('Choose a study mode')
    await click('Start Learning Session')
    expect(el.textContent).toContain('Step 1 of 5')
    expect(el.textContent).toContain('Python reads the old value first')
    await answer('5')
    expect(workspace.progress.isSkillMastered('assignment')).toBe(false)
    await click('Continue the lesson')
    expect(el.textContent).toContain('Worked example')
    await click('Start practice')
    expect(router.currentRoute.value.path).toBe('/practice/assignment')
    const bank = workspace.catalog.getAssessment('assignment-check')!
    await answer(correct(bank.items[0]!))
    await click('Next question')
    await answer(correct(bank.items[1]!))
    await click('Continue learning')
    expect(el.textContent).toContain('Step 2 of 5')
    expect(el.textContent).toContain('Translate “assignment”')
    expect(el.textContent).not.toContain('Zuweisung')
    await click('Reveal answer')
    expect(el.textContent).toContain('Zuweisung')
    await click('Good')
    expect(cardSnapshot()['en-de-assignment']?.streak).toBe(1)
    expect(el.textContent).toContain('Step 3 of 5')
    expect(router.currentRoute.value.path).toBe('/learn/value-types')
  })

  it('offers an overdue review as the next exercise, not on a separate page', async () => {
    const { el, workspace, click, answer, router } = await open('/learn')
    const bank = workspace.catalog.getAssessment('assignment-check')!
    workspace.progress.completeAssessment(bank.id, {
      passed: true,
      correctCount: 2,
      totalCount: 2,
      itemResults: bank.items
        .slice(0, 2)
        .map((item) => ({ itemId: item.id, skillId: item.skillId, correct: true })),
    })
    workspace.progress.progressState.skillProgress.assignment!.reviewDueAt =
      '2020-01-01T00:00:00.000Z'
    expect(el.querySelector('.inline-review')).toBeNull()
    await click('Start Learning Session')
    expect(el.querySelector('.inline-review')).not.toBeNull()
    const question = workspace.catalog.getReviewAssessmentForSkill('assignment')!.items[0]!
    await answer(correct(question))
    await click('Continue')
    expect(el.querySelector('.inline-review')).toBeNull()
    expect(el.textContent).toContain('Translate “assignment”')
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
    await click('Set as goal')
    expect(router.currentRoute.value.path).toBe('/learn')
    expect(workspace.progress.targetLessonIds.value).toEqual(['unit-tests'])
    expect(el.textContent).toContain('Start Learning Session')
  })

  it('keeps old links usable without exposing a flashcard or lesson picker', async () => {
    const { router } = await open('/learn/assignment')
    expect(router.currentRoute.value.path).toBe('/graph')
    expect(router.currentRoute.value.query.lesson).toBe('assignment')
    await router.push('/learn/cards')
    expect(router.currentRoute.value.path).toBe('/learn')
    await router.push('/diagnostic')
    expect(router.currentRoute.value.path).toBe('/learn')
  })
})

it('sets an engineering goal and opens the linked lab', async () => {
  const { el, workspace, click } = await open('/learn')
  const lab = el.querySelector('a[href*="lab/electrical-engineering"]')!
  lab.closest('article')!.querySelector('button')!.click()
  await settle()
  expect(workspace.progress.targetLessonIds.value).toContain('ee-divider')
  await click('Open lab')
  expect(el.querySelector('h1')?.textContent).toContain('Design a sensor input')
})
