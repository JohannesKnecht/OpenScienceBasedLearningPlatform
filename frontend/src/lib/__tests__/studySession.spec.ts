import { describe, expect, it } from 'vitest'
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
