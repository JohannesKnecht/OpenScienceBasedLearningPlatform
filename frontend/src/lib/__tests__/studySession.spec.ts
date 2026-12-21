import { describe, expect, it } from 'vitest'
import { flashcards } from '../flashcards'
import { rateFlashcard, type FlashcardSchedule } from '../flashcardEngine'
import { curriculum } from '../../content'
import { createLearningWorkspace } from '../workspace'
import { selectStudyStep } from '../studySession'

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
            prerequisites: ['assignment'],
            source: { label: 'Reference', url: 'https://example.com' },
          },
        ],
        persistence: { load: () => ({}), save: () => true },
      },
    })
  }
  it('scopes cards to the chosen goal and keeps them behind prerequisites', () => {
    const w = workspace()
    w.progress.setLearningGoal(['expressions'])
    expect(selectStudyStep(w, {}, 0)).toMatchObject({
      kind: 'lesson',
      lesson: { id: 'assignment' },
    })
    const bank = w.catalog.getAssessment('assignment-check')!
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
      lesson: { id: 'value-types' },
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
    w.progress.setLearningGoal(['assignment'])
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
    w.progress.setLearningGoal(['assignment'])
    w.session.stop()
    expect(w.session.state.completed).toBe(0)
    expect(w.progress.targetLessonIds.value).toEqual(['assignment'])
  })
})
