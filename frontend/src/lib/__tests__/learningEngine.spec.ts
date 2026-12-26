import { afterEach, describe, it, expect, vi } from 'vitest'
import { createCurriculumCatalog, curriculum } from '../../content'
import {
  browserLearningPersistence,
  createLearningProgress,
  type LearningProgress,
} from '../learningEngine'
import { createLearningWorkspace } from '../workspace'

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

describe('two tabs of one browser', () => {
  afterEach(() => localStorage.clear())
  const open = () =>
    createLearningWorkspace({ curriculum, learning: browserLearningPersistence() }).progress

  it('take over what the other one has saved and keep both lessons', () => {
    const first = open()
    const second = open()
    first.solveUnit('cs-structures', 'contract')
    // A browser tells the other tabs about a change.
    window.dispatchEvent(new StorageEvent('storage', { key: localStorage.key(0) }))
    expect(second.progressState.solvedUnits).toEqual(['cs-structures:contract'])
    expect(second.progressState.ideas).toHaveProperty('cs-structures:contract')
    second.solveUnit('cs-structures', 'invariant')
    expect(open().progressState.solvedUnits).toEqual([
      'cs-structures:contract',
      'cs-structures:invariant',
    ])
  })

  it('also catch up when a phone shows a tab again that it had put to sleep', () => {
    const first = open()
    const second = open()
    first.solveUnit('cs-structures', 'contract')
    expect(second.progressState.solvedUnits ?? []).toEqual([])
    window.dispatchEvent(new Event('pageshow'))
    expect(second.progressState.solvedUnits).toEqual(['cs-structures:contract'])
  })

  it('leave everything as it is when nothing has changed', () => {
    const only = open()
    only.solveUnit('cs-structures', 'contract')
    const before = only.progressState.solvedUnits
    const save = vi.spyOn(Storage.prototype, 'setItem')
    document.dispatchEvent(new Event('visibilitychange'))
    expect(only.progressState.solvedUnits).toBe(before)
    expect(save).not.toHaveBeenCalled()
    save.mockRestore()
  })
})
