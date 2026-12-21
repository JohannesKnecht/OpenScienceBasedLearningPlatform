import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useLearningProgress } from '../progress'

function result(assessment: string, skill: string, correct: boolean) {
  return {
    passed: correct,
    correctCount: Number(correct),
    totalCount: 1,
    itemResults: [{ itemId: assessment, skillId: skill, correct }],
  }
}

describe('useLearningProgress', () => {
  beforeEach(() => {
    window.localStorage.clear()
    useLearningProgress().resetProgress()
  })

  it('starts fresh and unlocks a lesson only after its prerequisites', () => {
    const p = useLearningProgress()
    expect(p.progressState.xp).toBe(0)
    expect(p.masteredSkillCount.value).toBe(0)
    expect(p.isLessonUnlocked('unit-tests')).toBe(false)
    p.completeAssessment('functions-check', result('functions-check-item', 'functions', true))
    expect(p.isLessonUnlocked('unit-tests')).toBe(false)
    p.completeAssessment('comparisons-check', result('comparisons-check-item', 'comparisons', true))
    expect(p.isLessonUnlocked('unit-tests')).toBe(true)
  })

  it('does not silently mark untested prerequisites as mastered in the diagnostic', () => {
    const p = useLearningProgress()
    p.completeAssessment(
      'demo-diagnostic',
      result('unit-tests-diagnostic-item', 'unit-tests', true),
    )
    expect(p.isSkillMastered('unit-tests')).toBe(true)
    expect(p.isSkillMastered('functions')).toBe(false)
    expect(p.isSkillMastered('comparisons')).toBe(false)
  })

  it('keeps failed reviews due and permits postponing without changing mastery', () => {
    const p = useLearningProgress()
    p.completeAssessment('assignment-check', result('assignment-check-item', 'assignment', true))
    p.completeAssessment(
      'assignment-review-check',
      result('assignment-review-item', 'assignment', false),
    )
    expect(p.isSkillMastered('assignment')).toBe(false)
    expect(p.dueReviewSkillIds.value).toContain('assignment')
    p.postponeReview('assignment')
    expect(p.dueReviewSkillIds.value).not.toContain('assignment')
    expect(p.isSkillMastered('assignment')).toBe(false)
  })

  it('restores mastery, targets, and a skipped diagnostic after reload', async () => {
    const p = useLearningProgress()
    p.setTargetLesson('functions')
    p.skipDiagnostic()
    p.completeAssessment('assignment-check', result('assignment-check-item', 'assignment', true))
    vi.resetModules()
    const { useLearningProgress: reloadProgress } = await import('../progress')
    const restored = reloadProgress()
    expect(restored.isSkillMastered('assignment')).toBe(true)
    expect(restored.progressState.targetLessonIds).toEqual(['functions'])
    expect(restored.progressState.diagnosticSkipped).toBe(true)
    expect(restored.nextRecommendedAction.value.route).toBe('/learn/expressions')
  })
})
