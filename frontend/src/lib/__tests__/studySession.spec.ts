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
    expect(next()).toBe('bio-cell')
    complete('bio-cell')
    expect(next()).toBe('input-output')
    w.progress.toggleSelection(['program', 'input-output'])
    expect(next()).toBe('bio-tissue')
    expect(w.progress.isSkillMastered('program')).toBe(true)
  })

  it('rotates daily introductions across subjects and always presents due reviews first', () => {
    const w = workspace()
    w.deck!.cards = flashcards
    w.progress.toggleSelection(['program', 'bio-cell'])
    const now = new Date(2026, 1, 1, 12).getTime()
    const first = studyPlan(w, {}, now).newCard!
    expect(first.prerequisites).toEqual(['program'])
    const schedule = rateFlashcard({}, first.id, 'good', now, flashcards)
    expect(studyPlan(w, schedule, now + 60000).newCard).toBeUndefined()
    const tomorrow = now + 86400000
    expect(studyPlan(w, schedule, tomorrow).newCard?.prerequisites).toEqual(['bio-cell'])
    schedule[first.id]!.dueAt = tomorrow
    expect(selectStudyStep(w, schedule, tomorrow)).toMatchObject({
      kind: 'card',
      card: { id: first.id },
      newCard: false,
    })
  })

  it('scopes cards to the chosen goal and keeps them behind prerequisites', () => {
    const w = workspace()
    w.progress.setLearningGoal(['expressions'])
    expect(selectStudyStep(w, {}, 0)).toMatchObject({
      kind: 'lesson',
      lesson: { id: 'program' },
    })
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
    expect(selectStudyStep(w, {}, 0)).toMatchObject({ kind: 'card', card: { id: 'in-scope' } })
    expect(selectStudyStep(w, {}, 0, true)).toMatchObject({
      kind: 'lesson',
      lesson: { id: 'input-output' },
    })
  })

  it('clears every due card across goals before one new card per local day', () => {
    const w = workspace()
    w.deck!.cards = flashcards
    const now = new Date(2026, 1, 6, 23, 59).getTime()
    let schedule: FlashcardSchedule = {}
    const due = flashcards.slice(0, 8)
    for (const [i, c] of due.entries()) schedule[c.id] = { streak: 1, dueAt: now - 10 + i }
    w.progress.setLearningGoal(['cs-bits'])
    for (const c of due) {
      expect(selectStudyStep(w, schedule, now)).toMatchObject({
        kind: 'card',
        card: { id: c.id },
        newCard: false,
      })
      schedule = rateFlashcard(schedule, c.id, 'easy', now, flashcards)
    }
    const next = selectStudyStep(w, schedule, now)
    expect(next).toMatchObject({ kind: 'card', newCard: true, card: { kind: 'definition' } })
    if (next.kind !== 'card') throw Error('Missing daily card')
    schedule = rateFlashcard(schedule, next.card.id, 'good', now, flashcards)
    w.progress.setLearningGoal(['program'])
    w.session.stop()
    expect(selectStudyStep(w, JSON.parse(JSON.stringify(schedule)), now + 5000)).toMatchObject({
      kind: 'lesson',
    })
    expect(selectStudyStep(w, schedule, now + 60000)).toMatchObject({ kind: 'card', newCard: true })
  })

  it('limits a session to five completed steps without losing mastery state on exit', () => {
    const w = workspace()
    w.session.start()
    for (let n = 0; n < 8; n++) w.session.complete()
    expect(w.session.state.completed).toBe(5)
    w.progress.setLearningGoal(['program'])
    w.session.stop()
    expect(w.session.state.completed).toBe(0)
    expect(w.progress.targetLessonIds.value).toEqual(['program'])
  })
})
