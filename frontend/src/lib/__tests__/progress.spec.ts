import { beforeEach, describe, expect, it, vi } from 'vitest'
import { allLessons, getAssessment } from '../../content'
import { useLearningProgress } from '../../__tests__/publicHarness'

function proof(id: string) {
  const bank = getAssessment(`${id}-check`)!
  return {
    passed: true,
    correctCount: 2,
    totalCount: 2,
    itemResults: bank.items
      .slice(0, 2)
      .map((item) => ({ itemId: item.id, skillId: item.skillId, correct: true })),
  }
}
function result(itemId: string, skillId: string, correct: boolean) {
  return {
    passed: correct,
    correctCount: Number(correct),
    totalCount: 1,
    itemResults: [{ itemId, skillId, correct }],
  }
}

describe('useLearningProgress', () => {
  beforeEach(() => {
    window.localStorage.clear()
    useLearningProgress().resetProgress()
  })

  it('requires two different correct unaided items and respects prerequisites', () => {
    const p = useLearningProgress()
    expect(p.masteredSkillCount.value).toBe(0)
    p.completeAssessment('expressions-check', proof('expressions'))
    expect(p.isSkillMastered('expressions')).toBe(false)
    for (const id of ['program', 'input-output', 'first-print', 'name-value'])
      p.completeAssessment(id + '-check', proof(id))
    const single = result('assignment-check-item', 'assignment', true)
    p.completeAssessment('assignment-check', single)
    p.completeAssessment('assignment-check', {
      ...single,
      itemResults: [...single.itemResults, ...single.itemResults],
    })
    expect(p.isSkillMastered('assignment')).toBe(false)
    expect(p.isLessonUnlocked('expressions')).toBe(false)
    for (const id of ['program', 'input-output', 'first-print', 'name-value', 'assignment'])
      p.completeAssessment(id + '-check', proof(id))
    expect(p.isLessonUnlocked('value-types')).toBe(true)
    expect(p.isLessonUnlocked('expressions')).toBe(false)
    p.completeAssessment('value-types-check', proof('value-types'))
    expect(p.isLessonUnlocked('expressions')).toBe(true)
  })

  it('notes the last use, also if the learner has only chosen a course', () => {
    const p = useLearningProgress()
    vi.useFakeTimers()
    try {
      for (const at of [5, 9]) {
        vi.setSystemTime(at)
        p.toggleModule('cs-structures')
        expect(p.progressState.used).toBe(at)
      }
    } finally {
      vi.useRealTimers()
    }
  })

  it('diagnostic credits only direct answers and does not undo known material', () => {
    const p = useLearningProgress()
    for (const id of ['program', 'input-output', 'first-print', 'name-value', 'assignment'])
      p.completeAssessment(id + '-check', proof(id))
    p.completeAssessment('programming-placement', {
      passed: true,
      totalCount: 2,
      correctCount: 1,
      itemResults: [
        { itemId: 'assignment-diagnostic-item', skillId: 'assignment', correct: false },
        { itemId: 'unit-tests-diagnostic-item', skillId: 'unit-tests', correct: true },
      ],
    })
    expect(p.isSkillMastered('assignment')).toBe(true)
    expect(p.isSkillMastered('unit-tests')).toBe(true)
    expect(p.isSkillMastered('return-values')).toBe(false)
    expect(p.isSkillMastered('comparisons')).toBe(false)
  })

  it('keeps a lesson after a missed question and asks again on the next day', () => {
    const p = useLearningProgress()
    const key = 'computer-science:program'
    const now = Date.now()
    p.completeAssessment('program-check', proof('program'))
    const { due } = p.progressState.ideas![key]!
    expect(due).toBeGreaterThan(now)
    p.answerIdea(key, false, due)
    expect(p.isSkillMastered('program')).toBe(true)
    expect(p.isLessonUnlocked('input-output')).toBe(true)
    expect(p.progressState.ideas![key]).toMatchObject({ gap: 1, misses: 1, last: due })
    expect(p.progressState.ideas![key]!.due).toBeGreaterThan(due)
    // An idea that nobody has learned gets no date.
    p.answerIdea('computer-science:assignment', true, due)
    expect(Object.keys(p.progressState.ideas!)).toEqual([key])
  })

  it('restores mastery, targets, and a skipped diagnostic after reload', async () => {
    const p = useLearningProgress()
    p.setTargetLesson('functions')
    p.skipDiagnostic()
    for (const id of ['program', 'input-output', 'first-print', 'name-value', 'assignment'])
      p.completeAssessment(id + '-check', proof(id))
    vi.resetModules()
    const { useLearningProgress: reloadProgress } = await import('../../__tests__/publicHarness')
    const restored = reloadProgress()
    expect(restored.isSkillMastered('assignment')).toBe(true)
    expect(restored.progressState.targetLessonIds).toEqual(['functions'])
    expect(restored.progressState.diagnosticSkipped).toBe(true)
    expect(Object.keys(restored.progressState.ideas!)).toHaveLength(5)
  })

  it('keeps previously earned expressions mastery without crediting its new prerequisite', async () => {
    const known = {
      state: 'mastered',
      masteryCount: 1,
      masteryAchievedAt: '2026-10-28T10:00:00.000Z',
      reviewDueAt: '2027-10-28T10:00:00.000Z',
      reviewCount: 3,
      lastAssessedAt: '2026-10-28T10:00:00.000Z',
    }
    window.localStorage.setItem(
      'osblp.learning.progress.v1',
      JSON.stringify({
        skillProgress: { assignment: known, expressions: known },
        targetLessonIds: ['functions'],
        diagnosticSkipped: true,
      }),
    )
    vi.resetModules()
    const { useLearningProgress: reloadProgress } = await import('../../__tests__/publicHarness')
    const restored = reloadProgress()

    expect(restored.isSkillMastered('expressions')).toBe(true)
    expect(restored.getLessonState('expressions')).toBe('mastered')
    expect(restored.progressState.skillProgress.expressions).toEqual(known)
    expect(restored.isSkillMastered('value-types')).toBe(false)
    expect(restored.getLessonState('value-types')).toBe('ready')
  })

  it('permits a fresh learner to reach every lesson and the capstone through real gates', () => {
    const p = useLearningProgress()
    for (const lesson of allLessons) {
      expect({ id: lesson.id, unlocked: p.isLessonUnlocked(lesson.id) }).toEqual({
        id: lesson.id,
        unlocked: true,
      })
      p.completeAssessment(lesson.assessmentId, proof(lesson.id))
      expect({ id: lesson.id, mastered: p.isSkillMastered(lesson.id) }).toEqual({
        id: lesson.id,
        mastered: true,
      })
    }
    expect(p.isSkillMastered('capstone-python')).toBe(true)
  })
})
