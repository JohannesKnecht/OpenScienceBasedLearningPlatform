// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { curriculum } from '../../content'
import type { FlashcardPersistence, FlashcardSchedule } from '../flashcardEngine'
import { flashcards } from '../flashcards'
import type { LearningPersistence, LearningProgress } from '../learningEngine'
import { morning } from '../memory'
import { createLearningWorkspace } from '../workspace'

const now = new Date(2026, 8, 20, 9).getTime()
type Memory = NonNullable<NonNullable<FlashcardSchedule[string]>['memory']>
const DAY = 86_400_000
beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(now)
})
afterEach(() => vi.useRealTimers())

function open(state: Partial<LearningProgress>, schedule: FlashcardSchedule = {}) {
  const save = vi.fn<LearningPersistence['save']>()
  const load = vi.fn<FlashcardPersistence['load']>(() => schedule)
  const workspace = createLearningWorkspace({
    curriculum,
    learning: { load: () => structuredClone(state), save },
    flashcards: { cards: flashcards, persistence: { load } },
  })
  return { workspace, save, load, state: workspace.progress.progressState }
}
const card = (due: number, stability: number, last = now - 5 * DAY) => ({
  streak: 1,
  dueAt: now + due * DAY,
  memory: { stability, last_review: last } as Memory,
})
const skill = (state: 'mastered' | 'learning', masteryCount: number, due = 2) => ({
  state,
  masteryCount,
  masteryAchievedAt: new Date(now - 9 * DAY).toISOString(),
  lastAssessedAt: new Date(now - 9 * DAY).toISOString(),
  reviewDueAt: new Date(now + due * DAY).toISOString(),
  reviewCount: 1,
})

it('joins the dates of cards, problems and skills to one date for each solved lesson', () => {
  const { state, save } = open(
    {
      solvedUnits: ['cs-structures:contract', 'cs-structures:invariant'],
      completedModules: ['ee-estimation'],
      unitReviews: { 'cs-structures:contract': card(6, 20) },
      skillProgress: {
        program: skill('mastered', 1),
        // A missed review took this lesson away. The learner had solved it all the same.
        'input-output': skill('learning', 1, -1),
        'first-print': skill('learning', 0),
      },
    },
    {
      'unit:cs-structures:contract:1': card(3, 12),
      'unit:cs-structures:contract:2': card(9, 90),
      'definition:program:Computer': card(4, 40),
      'module:ee-estimation:1': card(1, 2),
      // This card belongs to a lesson that the learner has not solved.
      'unit:cs-structures:stack:1': card(1, 2),
    },
  )
  expect(state.ideas).toEqual({
    'cs-structures:contract': { gap: 20, due: morning(now, 3), last: now - 5 * DAY, asked: 0 },
    'cs-structures:invariant': { gap: 3, due: morning(now), last: now - 3 * DAY, asked: 0 },
    'computer-science:program': expect.objectContaining({ due: morning(now, 2), asked: 0 }),
    'computer-science:input-output': expect.objectContaining({ due: morning(now) }),
    'module:ee-estimation': { gap: 2, due: morning(now, 1), last: now - 5 * DAY, asked: 0 },
  })
  expect(state.skillProgress['input-output']!.state).toBe('mastered')
  expect(state.skillProgress['first-print']!.state).toBe('learning')
  // Opening the app alone writes nothing.
  expect(save).not.toHaveBeenCalled()
})

it('spreads a large deck, so nobody comes back to a pile', () => {
  const units = curriculum.degreeModules!.flatMap((course) =>
    (course.units ?? []).map((unit) => course.id + ':' + unit.id),
  )
  const solved = units.slice(0, 100)
  const schedule = Object.fromEntries(
    solved.flatMap((key) => [1, 2, 3].map((n) => [`unit:${key}:${n}`, card(-20, 8)])),
  )
  const { state, workspace } = open({ solvedUnits: solved }, schedule)
  const perDay = new Map<number, number>()
  for (const { due } of Object.values(state.ideas!)) perDay.set(due, (perDay.get(due) ?? 0) + 1)
  expect(Object.keys(state.ideas!)).toHaveLength(100)
  expect(Math.max(...perDay.values())).toBe(10)
  expect(workspace.progress.progressState.solvedUnits).toEqual(solved)
})

it('asks early about an old skill that never got a date', () => {
  // A very old version saved no date for the review of a skill.
  const old = { ...skill('mastered', 1), reviewDueAt: null }
  const { state } = open({ skillProgress: { program: old } })
  expect(state.ideas).toEqual({
    'computer-science:program': { gap: 9, due: morning(now), last: now - 9 * DAY, asked: 0 },
  })
})

it('gives a date to a lesson that another version of the app has solved in the meantime', () => {
  const first = open({ solvedUnits: ['cs-structures:contract'] })
  first.workspace.progress.answerIdea('cs-structures:contract', true)
  const saved = first.save.mock.lastCall![0]
  // An open tab with the old version saves its lessons without a date.
  const solvedUnits = [...saved.solvedUnits!, 'cs-structures:invariant']
  const second = open({ ...saved, solvedUnits })
  expect(second.state.ideas).toEqual({
    ...saved.ideas,
    'cs-structures:invariant': expect.objectContaining({ asked: 0 }),
  })
})

it('happens once', () => {
  const first = open({ solvedUnits: ['cs-structures:contract'] })
  first.workspace.progress.answerIdea('cs-structures:contract', true)
  const saved = first.save.mock.lastCall![0]
  vi.setSystemTime(now + 2 * DAY)
  const second = open(saved, { 'unit:cs-structures:contract:1': card(3, 300) })
  expect(second.load).not.toHaveBeenCalled()
  expect(second.state.ideas).toEqual(saved.ideas)
  // A new learner starts without any date.
  expect(open({}).state.ideas).toEqual({})
})
