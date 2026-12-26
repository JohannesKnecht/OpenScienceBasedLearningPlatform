import { afterEach, expect, it, vi } from 'vitest'
import { publicCatalog } from '../../content'
import { createLearningProgress, type LearningProgress } from '../learningEngine'
import { activityDays, countActivity, type ActivityHistory } from '../activity'

const item = { itemId: 'program-trace', skillId: 'program', correct: true }
const midnight = new Date(2026, 2, 30).getTime()

afterEach(() => {
  vi.useRealTimers()
})

it('counts answers once, including retries, across local midnight and a reload', () => {
  vi.useFakeTimers()
  vi.setSystemTime(midnight - 1)
  let state: LearningProgress | null = null
  const persistence = {
    load: () => state,
    save: vi.fn<(snapshot: LearningProgress) => void>((snapshot) => {
      state = snapshot
    }),
  }
  const engine = createLearningProgress(publicCatalog, persistence)
  engine.recordEvidence(item, 'guided', true)
  engine.recordEvidence({ ...item, correct: false }, 'practice')
  engine.recordEvidence(item, 'practice')
  vi.setSystemTime(midnight)
  engine.recordEvidence({ ...item, itemId: 'program-review-item' }, 'review')
  engine.recordEvidence({ ...item, itemId: 'program-application' }, 'application')
  expect(persistence.save).toHaveBeenCalledTimes(5)
  const restored = createLearningProgress(publicCatalog, persistence)
  expect(restored.progressState.dailyActivity).toEqual({
    '2026-03-29': { cards: 0, answers: 3 },
    '2026-03-30': { cards: 0, answers: 2 },
  })
  expect(restored.progressState.streak).toBe(2)
  restored.resetProgress()
  expect(createLearningProgress(publicCatalog, persistence).progressState.dailyActivity).toEqual({})
})

it('reconstructs older snapshots from timed evidence only and does not add that evidence again', () => {
  vi.useFakeTimers()
  vi.setSystemTime(midnight)
  const old = {
    xp: 100,
    evidence: [
      {
        ...item,
        kind: 'practice' as const,
        at: midnight - 1,
        retry: false,
        elapsedMs: null,
        assisted: false,
      },
    ],
  }
  const migrated = createLearningProgress(publicCatalog, { load: () => old, save: () => {} })
  expect(migrated.progressState.dailyActivity).toEqual({ '2026-03-29': { cards: 0, answers: 1 } })
  const dailyActivity = { '2026-03-29': { cards: 1, answers: 1 } }
  const updated = createLearningProgress(publicCatalog, {
    load: () => ({ ...old, dailyActivity }),
    save: () => {},
  })
  expect(updated.progressState.dailyActivity).toEqual(dailyActivity)
})

it('retains a bounded calendar history even across year changes', () => {
  const counts: ActivityHistory = {}
  for (let offset = 0; offset <= activityDays; offset++) {
    countActivity(counts, new Date(2025, 11, 31 + offset).getTime(), 'cards')
  }
  expect(Object.keys(counts)).toHaveLength(activityDays)
  expect(counts['2025-12-31']).toBeUndefined()
  expect(counts['2026-01-01']).toEqual({ cards: 1, answers: 0 })
})
