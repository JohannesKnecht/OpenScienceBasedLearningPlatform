// @vitest-environment node
import { expect, it } from 'vitest'
import { ZodError } from 'zod'
import { parseBackup, encode, decode, restore, maxBytes } from '../../public/transfer'
import { STORAGE_KEY } from '../learningEngine'
const data = {
  format: 'osblp-1',
  created: new Date().toISOString(),
  cards: { intro: { streak: 1, dueAt: 12345, introduced: '2026-1-2' } },
  learning: {
    xp: 5,
    streak: 1,
    lastActiveDate: '2026-01-02',
    lastLessonId: null,
    targetLessonIds: ['cs'],
    diagnosticCompleted: false,
    diagnosticSkipped: true,
    skillProgress: {},
    assessmentProgress: {},
  },
}
it('round trips a URL-safe snapshot including review deadlines', async () => {
  const link = await encode(JSON.stringify(data))
  expect(link).toMatch(/^[a-zA-Z0-9_-]+$/)
  expect(await decode(link)).toEqual(data)
})
it('refuses malformed transfers and expansion beyond the file limit', async () => {
  await expect(decode(await encode(' '.repeat(maxBytes + 1)))).rejects.toThrow('Size')
  await expect(decode('bad!')).rejects.toThrow('Invalid link')
  for (const change of [
    { format: 'future' },
    { cards: { constructor: { dueAt: 1, streak: 1 } } },
    { learning: { ...data.learning, xp: -1 } },
    { cards: { intro: { dueAt: 'bad', streak: 0 } } },
  ]) {
    expect(() => parseBackup(JSON.stringify({ ...data, ...change }))).toThrow(ZodError)
  }
})
it('rolls back learning data when card storage fails', () => {
  const store = new Map([[STORAGE_KEY, 'previous']])
  const storage = {
    getItem: (k: string) => store.get(k),
    setItem(k: string, v: string) {
      if (k !== STORAGE_KEY) throw Error('quota')
      store.set(k, v)
    },
  } as Storage
  expect(() => restore(parseBackup(JSON.stringify(data)), storage)).toThrow('quota')
  expect(store.get(STORAGE_KEY)).toBe('previous')
})
it('carries the dates of all lessons, the open round and the last answers', async () => {
  const learning = {
    ...data.learning,
    ideas: {
      'cs:first/one': { gap: 1, due: 5, last: 1, asked: 2, misses: 2, lost: 3, again: true },
      'module:cs': { gap: 1000, due: 5, last: 1, asked: 0 },
      'cs:second': { gap: 7, due: 5, last: 1, asked: 0, skipped: true, assumed: true },
    },
    round: {
      at: 7,
      count: 2,
      dry: 1,
      checked: true,
      steps: [
        { key: 'cs:first/one', kind: 'ask', back: true },
        { key: 'cs:second', kind: 'check' },
        { key: 'cs:first', kind: 'lesson' },
      ],
      done: 1,
    },
    tries: '0110',
    placed: ['cs'],
    first: ['cs:second'],
    homes: [{ course: 'cs', lessons: 2 }],
    look: { course: 'art', lessons: 1 },
  }
  const raw = JSON.stringify({ ...data, learning })
  expect(await decode(await encode(raw))).toEqual(JSON.parse(raw))
  for (const change of [
    { ideas: { 'cs:first': { gap: 1001, due: 5, last: 1, asked: 2 } } },
    { ideas: { constructor: { gap: 1, due: 5, last: 1, asked: 2 } } },
    { round: { ...learning.round, steps: [{ key: 'cs:first', kind: 'other' }] } },
    { tries: '012' },
    { homes: [{ course: 'cs', lessons: -1 }] },
    { look: { course: 'cs' } },
  ])
    expect(() =>
      parseBackup(JSON.stringify({ ...data, learning: { ...learning, ...change } })),
    ).toThrow(ZodError)
})
it('restores the days with learning and rejects invalid ones', async () => {
  const snapshot = (more: object) =>
    JSON.stringify({ ...data, learning: { ...data.learning, ...more } })
  const older = { dailyActivity: { '2026-01-02': { cards: 3, answers: 4 } } }
  for (const raw of [snapshot({ days: { '2026-01-02': 3, '2026-02-01': 1 } }), snapshot(older)])
    expect(await decode(await encode(raw))).toEqual(JSON.parse(raw))
  for (const wrong of [
    { days: { '2026-02-31': 1 } },
    { days: { '2026-01-02': 0 } },
    { days: { '2026-01-02': 1.5 } },
    // Nobody learns for more than a hundred years, and so long a list would stop the browser.
    { days: { '2026-01-02': 40_001 } },
    { days: { '1900-01-01': 30_000, '2000-01-01': 30_000 } },
    { dailyActivity: { '2026-01-02': { cards: -1, answers: 4 } } },
  ])
    expect(() => parseBackup(snapshot(wrong))).toThrow(ZodError)
})
