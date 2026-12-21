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
    expect(p.isLessonUnlocked('moon-phases')).toBe(false)
    p.completeAssessment('orbit-check', result('orbit-check-item', 'orbit', true))
    expect(p.isLessonUnlocked('moon-phases')).toBe(false)
    p.completeAssessment('reflected-light-check', result('reflected-light-check-item', 'reflected-light', true))
    expect(p.isLessonUnlocked('moon-phases')).toBe(true)
  })

  it('does not silently mark untested prerequisites as mastered in the diagnostic', () => {
    const p = useLearningProgress()
    p.completeAssessment('demo-diagnostic', result('moon-phases-diagnostic-item', 'moon-phases', true))
    expect(p.isSkillMastered('moon-phases')).toBe(true)
    expect(p.isSkillMastered('orbit')).toBe(false)
    expect(p.isSkillMastered('reflected-light')).toBe(false)
  })

  it('keeps failed reviews due and permits postponing without changing mastery', () => {
    const p = useLearningProgress()
    p.completeAssessment('rotation-check', result('rotation-check-item', 'rotation', true))
    p.completeAssessment('rotation-review-check', result('rotation-review-item', 'rotation', false))
    expect(p.isSkillMastered('rotation')).toBe(false)
    expect(p.dueReviewSkillIds.value).toContain('rotation')
    p.postponeReview('rotation')
    expect(p.dueReviewSkillIds.value).not.toContain('rotation')
    expect(p.isSkillMastered('rotation')).toBe(false)
  })

  it('restores mastery, targets, and a skipped diagnostic after reload', async () => {
    const p = useLearningProgress()
    p.setTargetLesson('spin-orbit')
    p.skipDiagnostic()
    p.completeAssessment('rotation-check', result('rotation-check-item', 'rotation', true))
    vi.resetModules()
    const { useLearningProgress: reloadProgress } = await import('../progress')
    const restored = reloadProgress()
    expect(restored.isSkillMastered('rotation')).toBe(true)
    expect(restored.progressState.targetLessonIds).toEqual(['spin-orbit'])
    expect(restored.progressState.diagnosticSkipped).toBe(true)
    expect(restored.nextRecommendedAction.value.route).toBe('/learn/orbit')
  })
})
