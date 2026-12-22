import { describe, expect, it } from 'vitest'
import { flashcards } from '../flashcards'
import { rateFlashcard, type FlashcardSchedule } from '../flashcardEngine'
import { curriculum } from '../../content'
import { createLearningWorkspace } from '../workspace'
import { selectStudyStep, studyPlan } from '../studySession'

describe('guided session planner', () => {
  function workspace() {
    return createLearningWorkspace({
      curriculum,
      learning: { load: () => null, save: () => {} },
      flashcards: {
        cards: [
          {
            id: 'outside',
            kind: 'definition',
            front: 'Outside?',
            back: 'Outside',
            prerequisites: [],
            source: { label: 'Reference', url: 'https://example.com' },
          },
          {
            id: 'in-scope',
            kind: 'translation',
            front: 'In scope?',
            back: 'In scope',
            prerequisites: ['program'],
            source: { label: 'Reference', url: 'https://example.com' },
          },
        ],
        persistence: { load: () => ({}), save: () => true },
      },
    })
  }
  it('rotates between selected subjects after a pass and preserves the other selections', () => {
    const w = workspace()
    w.progress.toggleSelection(['program', 'input-output'])
    w.progress.toggleSelection(['bio-cell', 'bio-tissue'])
    const next = () => studyPlan(w, {}, 0).nextLesson?.id
    const complete = (id: string) => {
      const bank = w.catalog.getAssessment(w.catalog.getLesson(id)!.assessmentId)!
      w.progress.completeAssessment(bank.id, {
        passed: true,
        correctCount: 2,
        totalCount: 2,
        itemResults: bank.items
          .slice(0, 2)
          .map((item) => ({ itemId: item.id, skillId: item.skillId, correct: true })),
      })
    }
    expect(next()).toBe('program')
    complete('program')
    expect(next()).toBe('life-living')
    complete('life-living')
    expect(next()).toBe('input-output')
    w.progress.toggleSelection(['program', 'input-output'])
    expect(next()).toBe('life-parts')
    expect(w.progress.isSkillMastered('program')).toBe(true)
  })

  it('starts biology with signs of life and brings in measurement only when needed', () => {
    const w = workspace()
    const targets = w.catalog.getOrderedCourseLessons('biology').map((l) => l.id)
    w.progress.toggleSelection(targets)
    const path = w.progress.targetPathLessonIds.value
    expect(path.slice(0, 3)).toEqual(['life-living', 'life-parts', 'measure-k-observe'])
    expect(path.indexOf('measure-k-ruler')).toBeLessThan(path.indexOf('life-size'))
    expect(path.indexOf('life-size')).toBeLessThan(path.indexOf('bio-cell'))
    expect(path.indexOf('school-counting')).toBeGreaterThan(path.indexOf('bio-cell'))
    expect(new Set(path).size).toBe(path.length)
    expect(w.progress.getLessonState('bio-cell')).toBe('locked')
    expect(studyPlan(w, {}, 0).nextLesson?.id).toBe('life-living')
  })

  function passProgram(w: ReturnType<typeof workspace>) {
    const bank = w.catalog.getAssessment('program-check')!
    w.progress.completeAssessment(bank.id, {
      passed: true,
      correctCount: 2,
      totalCount: 2,
      itemResults: bank.items.slice(0, 2).map((item) => ({
        itemId: item.id,
        skillId: item.skillId,
        correct: true,
      })),
    })
  }
  it('teaches before introducing cards and retains unreviewed new cards across midnight and course switches', () => {
    const w = workspace()
    w.deck!.cards = flashcards
    const now = new Date(2026, 1, 6, 23, 59).getTime()
    w.progress.setLearningGoal(['program'])
    const first = studyPlan(w, {}, now)
    expect(first.fresh.map((c) => c.id)).toEqual([
      'definition:program:Computer',
      'definition:program:Instruction',
      'definition:program:Program',
      'fact-program',
    ])
    expect(first.newCard).toBeUndefined()
    expect(selectStudyStep(w, {}, now)).toMatchObject({ kind: 'lesson', lesson: { id: 'program' } })
    w.progress.startDailyLesson(first.key!, now)
    passProgram(w)
    w.progress.setLearningGoal(['bio-cell'])
    let schedule: FlashcardSchedule = {}
    for (const card of first.fresh) {
      expect(selectStudyStep(w, schedule, now + 60_000)).toMatchObject({
        kind: 'card',
        card: { id: card.id },
        newCard: true,
      })
      schedule = rateFlashcard(schedule, card.id, 'easy', now + 60_000, flashcards)
    }
    expect(selectStudyStep(w, schedule, now + 60_000)).toMatchObject({
      kind: 'lesson',
      lesson: { id: 'life-living' },
    })
  })
  it('teaches first, clears overdue reviews and only then introduces new cards', () => {
    const w = workspace()
    w.deck!.cards = flashcards
    const now = Date.now()
    const due = flashcards.filter((c) => c.moduleId).slice(0, 8)
    let schedule: FlashcardSchedule = {}
    for (const [i, c] of due.entries()) schedule[c.id] = { streak: 1, dueAt: now - 10 + i }
    w.progress.setLearningGoal(['program'])
    expect(selectStudyStep(w, schedule, now)).toMatchObject({
      kind: 'lesson',
      lesson: { id: 'program' },
    })
    w.progress.startDailyLesson('lesson:program', now)
    passProgram(w)
    for (const c of due) {
      expect(selectStudyStep(w, schedule, now)).toMatchObject({
        kind: 'card',
        card: { id: c.id },
        newCard: false,
      })
      schedule = rateFlashcard(schedule, c.id, 'easy', now, flashcards)
    }
    expect(selectStudyStep(w, schedule, now)).toMatchObject({
      kind: 'card',
      card: { id: 'definition:program:Computer' },
      newCard: true,
    })
  })
  it('allows one lesson per session and preserves the plan on exit', () => {
    const w = workspace()
    w.session.start()
    w.session.complete()
    w.session.complete()
    expect(w.session.state.completed).toBe(1)
    w.progress.setLearningGoal(['program'])
    w.session.stop()
    expect(w.session.state.completed).toBe(0)
    expect(w.progress.targetLessonIds.value).toEqual(['program'])
  })
})
