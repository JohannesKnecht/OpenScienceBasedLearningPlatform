import { afterEach, expect, it, vi } from 'vitest'
import { publicCatalog } from '../../content'
import { countDays, daysOf, joinDays, withDay, type Days } from '../days'
import { createLearningProgress, type LearningProgress } from '../learningEngine'

const item = { itemId: 'program-trace', skillId: 'program', correct: true }
/** Four in the morning on 30 March 2026, when a new study day begins. */
const morning = new Date(2026, 2, 30, 4).getTime()

afterEach(() => {
  vi.useRealTimers()
})

it('keeps days in a row as one entry, also over the end of a year and a change of the clock', () => {
  let days: Days = {}
  for (let n = 0; n < 5; n++) days = withDay(days, new Date(2025, 11, 30 + n, 12).getTime())
  expect(days).toEqual({ '2025-12-30': 5 })
  // The clocks of many places change on one of these nights.
  for (let n = 0; n < 40; n++) days = withDay(days, new Date(2026, 2, 1 + n, 12).getTime())
  expect(days).toEqual({ '2025-12-30': 5, '2026-03-01': 40 })
  // Another answer on the same day changes nothing.
  expect(withDay(days, new Date(2026, 3, 9, 23).getTime())).toEqual(days)
  expect(countDays(days)).toBe(45)
  expect([countDays(), countDays({})]).toEqual([0, 0])
})

it('closes the gap between two rows of days', () => {
  const days = daysOf(['2026-03-03', '2026-03-01', '2026-03-03'])
  expect(days).toEqual({ '2026-03-01': 1, '2026-03-03': 1 })
  expect(withDay(days, new Date(2026, 2, 2, 12).getTime())).toEqual({ '2026-03-01': 3 })
})

it('counts a day of two copies only once', () => {
  const [phone, tablet] = [{ '2026-03-01': 4 }, { '2026-03-03': 4, '2026-03-20': 1 }]
  expect(joinDays(phone, tablet)).toEqual({ '2026-03-01': 6, '2026-03-20': 1 })
  expect(joinDays(tablet, phone)).toEqual(joinDays(phone, tablet))
  expect(joinDays(phone)).toEqual(phone)
  expect(joinDays(undefined, undefined)).toEqual({})
})

it('keeps every day of the learner, and a late evening belongs to the day before', () => {
  vi.useFakeTimers()
  vi.setSystemTime(morning - 1)
  let state: LearningProgress | null = null
  const persistence = {
    load: () => state,
    save: (snapshot: LearningProgress) => {
      state = snapshot
    },
  }
  const engine = createLearningProgress(publicCatalog, persistence)
  engine.recordEvidence(item, 'practice')
  expect(engine.progressState.days).toEqual({ '2026-03-29': 1 })
  vi.setSystemTime(morning)
  engine.recordEvidence({ ...item, correct: false }, 'review')
  engine.recordEvidence(item, 'review')
  const restored = createLearningProgress(publicCatalog, persistence)
  expect(restored.progressState.days).toEqual({ '2026-03-29': 2 })
  vi.setSystemTime(new Date(2026, 9, 1, 12))
  restored.recordEvidence(item, 'review')
  expect(restored.progressState.days).toEqual({ '2026-03-29': 2, '2026-10-01': 1 })
  restored.resetProgress()
  expect(createLearningProgress(publicCatalog, persistence).progressState.days).toEqual({})
})

it('finds the days of an earlier version in its counts and its timed answers', () => {
  const at = new Date(2026, 2, 28, 12).getTime()
  const old = {
    xp: 100,
    dailyActivity: {
      '2026-03-20': { cards: 1, answers: 0 },
      '2026-03-21': { cards: 0, answers: 2 },
    },
    evidence: [
      { ...item, kind: 'practice' as const, at, retry: false, elapsedMs: null, assisted: false },
    ],
  }
  const load = (stored: object) =>
    createLearningProgress(publicCatalog, { load: () => stored, save: () => {} }).progressState
  expect(load(old).days).toEqual({ '2026-03-20': 2, '2026-03-28': 1 })
  expect(load(old)).not.toHaveProperty('dailyActivity')
  // A newer record needs neither of them.
  expect(load({ ...old, days: { '2026-01-01': 3 } }).days).toEqual({ '2026-01-01': 3 })
})
