import { describe, it, expect } from 'vitest'
import { createCurriculumCatalog, curriculum } from '../../content'
import { createLearningProgress, type LearningProgress } from '../learningEngine'

describe('storage-neutral platform engine', () => {
  it('can use an injected catalog and isolated storage without loading a warm-up or using a public learner session', () => {
    const { warmup: _, ...course } = curriculum
    const catalog = createCurriculumCatalog(structuredClone(course))
    let state: LearningProgress | null = null
    const engine = createLearningProgress(catalog, {
      load: () => state,
      save: (snapshot) => {
        state = snapshot
      },
    })
    engine.setTargetLesson('assignment')
    expect(state).not.toBeNull()
    const reloaded = createLearningProgress(catalog, { load: () => state, save: () => {} })
    const other = createLearningProgress(catalog, { load: () => null, save: () => {} })
    expect(reloaded.targetLessonIds.value).toEqual(['assignment'])
    expect(other.targetLessonIds.value).toEqual([])
    expect(reloaded.isLessonUnlocked('program')).toBe(true)
    expect(reloaded.isLessonUnlocked('assignment')).toBe(false)
    expect(reloaded.isLessonUnlocked('expressions')).toBe(false)
  })
})
