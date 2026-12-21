import { afterEach, expect, it, vi } from 'vitest'
import { publicCatalog } from '../../content'
import { createLearningProgress, type LearningProgress } from '../learningEngine'
import { activityDays, countActivity, type ActivityHistory } from '../activity'

const item = { itemId: 'program-trace', skillId: 'program', correct: true }
const midnight = new Date(2026, 2, 30).getTime()

afterEach(() => {
  vi.useRealTimers()
})

it('counts answers and ratings once, including retries, across local midnight and a reload', () => {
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
  engine.recordCardRating()
  engine.recordEvidence(item, 'guided', true)
  engine.recordEvidence({ ...item, correct: false }, 'practice')
  engine.recordEvidence(item, 'practice')
  vi.setSystemTime(midnight)
  for (const itemId of ['program-review-item', 'program-application']) {
    engine.completeAssessment('program-review-check', {
      passed: true,
      correctCount: 1,
      totalCount: 1,
      itemResults: [{ ...item, itemId }],
    })
  }
  expect(persistence.save).toHaveBeenCalledTimes(6)
  const restored = createLearningProgress(publicCatalog, persistence)
  expect(restored.recentActivity(3)).toEqual([
    { date: '2026-03-28', cards: 0, answers: 0, total: 0 },
    { date: '2026-03-29', cards: 1, answers: 3, total: 4 },
    { date: '2026-03-30', cards: 0, answers: 2, total: 2 },
  ])
  expect(restored.progressState.streak).toBe(2)
  restored.resetProgress()
  expect(
    createLearningProgress(publicCatalog, persistence)
      .recentActivity()
      .map((day) => day.total),
  ).toEqual([0, 0, 0, 0, 0, 0, 0])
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
  const history = migrated.recentActivity(2)
  expect(history.map((day) => day.total)).toEqual([1, 0])
  const updated = createLearningProgress(publicCatalog, {
    load: () => ({ ...old, dailyActivity: { '2026-03-29': { cards: 1, answers: 1 } } }),
    save: () => {},
  })
  expect(updated.recentActivity(2).map((day) => day.total)).toEqual([2, 0])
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
