// @vitest-environment node
import { ZodError } from 'zod'
import { describe, expect, it } from 'vitest'
import { curriculum } from '../../content'
import { parseBackup, decode, encode } from '../../public/transfer'
import { rateFlashcard, type FlashcardSchedule } from '../flashcardEngine'
import { flashcards } from '../flashcards'
import type { LearningProgress } from '../learningEngine'
import { selectStudyStep, studyPlan } from '../studySession'
import { createLearningWorkspace } from '../workspace'

const now = new Date(2026, 8, 29, 23, 59).getTime()
const later = now + 60_000
const fresh = (state: Partial<LearningProgress> | null = null) =>
  createLearningWorkspace({
    curriculum,
    learning: { load: () => state, save: () => {} },
    flashcards: { cards: flashcards, persistence: { load: () => ({}), save: () => true } },
  })
function save(learning: LearningProgress) {
  return JSON.stringify({
    format: 'osblp-1',
    learning,
    created: new Date(now).toISOString(),
    cards: {},
  })
}
function pass(w: ReturnType<typeof fresh>, lesson: string, passed = true) {
  const bank = w.catalog.getAssessment(w.catalog.getLesson(lesson)!.assessmentId)!
  w.progress.completeAssessment(bank.id, {
    passed,
    correctCount: passed ? 2 : 0,
    totalCount: 2,
    itemResults: bank.items
      .slice(0, 2)
      .map(({ id, skillId }) => ({ itemId: id, skillId, correct: passed })),
  })
}

describe('personal lesson goal', () => {
  it('pins cards and failed practice until mastery, then rotates subjects up to the daily goal', () => {
    const w = fresh()
    let schedule: FlashcardSchedule = {}
    const plan = () => studyPlan(w, schedule, now)
    const finishCards = () => {
      for (const card of plan().taughtFresh) {
        expect(selectStudyStep(w, schedule, now)).toMatchObject({
          kind: 'card',
          card: { id: card.id },
        })
        schedule = rateFlashcard(schedule, card.id, 'easy', now, flashcards)
      }
    }
    w.progress.toggleSelection(['program', 'input-output'])
    w.progress.toggleSelection(['bio-cell', 'bio-tissue'])
    expect(plan().daily.goal).toBe(1)
    w.progress.setDailyLessonGoal(2)
    w.progress.startDailyLesson(plan().key!, now)
    expect(plan().fresh.map((c) => c.id)).toContain('fact-program')
    pass(w, 'program', false)
    expect(plan().daily.completed).toBe(0)
    expect(plan().key).toBe('lesson:program')
    pass(w, 'program')
    expect(plan().daily.completed).toBe(1)
    finishCards()
    expect(plan().key).toBe('lesson:life-living')
    w.progress.startDailyLesson(plan().key!, now)
    pass(w, 'life-living')
    finishCards()
    expect(plan().daily.completed).toBe(2)
    expect(plan().fresh).toEqual([])
    expect(plan().key).toBeUndefined()
    expect(studyPlan(w, schedule, later).daily).toMatchObject({ goal: 2, completed: 0 })
    expect(studyPlan(w, schedule, later).key).toBe('lesson:input-output')
  })
  it('keeps new cards, due reviews and in-progress units separate across a backup and goal changes', async () => {
    const w = fresh({ selectedModules: ['ee-two-port'] })
    w.progress.setDailyLessonGoal(2)
    const first = studyPlan(w, {}, now)
    expect(first.key).toBe('unit:ee-two-port:node-balance')
    w.progress.startDailyLesson(first.key!, now)
    w.progress.solveUnit('ee-two-port', 'node-balance')
    const second = studyPlan(w, {}, now)
    expect(second.key).not.toBe(first.key)
    w.progress.startDailyLesson(second.key!, now)
    w.progress.startDailyLesson(second.key!, now)
    const restored = await decode(await encode(save(w.progress.progressState)))
    const copy = fresh(restored.learning)
    expect(studyPlan(copy, {}, now).daily).toMatchObject({
      completed: 1,
      current: second.key,
      goal: 2,
    })
    copy.progress.setDailyLessonGoal(0)
    expect(studyPlan(copy, {}, now).newCard).toBeUndefined()
    const id = first.fresh[0]!.id
    expect(selectStudyStep(copy, { [id]: { streak: 1, dueAt: now - 1 } }, now)).toMatchObject({
      kind: 'card',
      newCard: false,
      card: { id },
    })
    copy.progress.progressState.unitReviews!['ee-two-port:node-balance']!.dueAt = now - 1
    expect(selectStudyStep(copy, {}, now)).toMatchObject({
      kind: 'exercise',
      key: 'ee-two-port:node-balance',
    })
    copy.progress.setDailyLessonGoal(3)
    expect(studyPlan(copy, {}, now).key).toBe(second.key)
    copy.progress.resetProgress()
    expect(copy.progress.dailyPlan(now)).toMatchObject({ goal: 1, completed: 0 })
  })
  it('counts earlier case and lesson records correctly and rejects fractional or excessive targets', () => {
    const w = fresh({
      dailyLesson: { date: '2026-09-29', key: 'module:ee-two-port' },
      completedModules: ['ee-two-port'],
    })
    expect(studyPlan(w, {}, now).daily).toMatchObject({ completed: 1, remaining: 0 })
    w.progress.setDailyLessonGoal(2)
    expect(studyPlan(w, {}, now).daily.remaining).toBe(1)
    for (const dailyLessonGoal of [-1, 0.5, 11, Number.NaN]) {
      expect(() => w.progress.setDailyLessonGoal(dailyLessonGoal)).toThrow(RangeError)
      expect(() => parseBackup(save({ ...w.progress.progressState, dailyLessonGoal }))).toThrow(
        ZodError,
      )
    }
    expect(() =>
      parseBackup(
        save({
          ...w.progress.progressState,
          dailyLesson: { date: '2026-09-29', key: 'lesson:program', completedBefore: 10 },
        }),
      ),
    ).toThrow(ZodError)
  })
})
