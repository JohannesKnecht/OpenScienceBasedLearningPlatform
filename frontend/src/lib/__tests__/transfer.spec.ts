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
it('restores valid daily totals and rejects invalid day keys or counts', async () => {
  const snapshot = (date: string, cards: number) =>
    JSON.stringify({
      ...data,
      learning: { ...data.learning, dailyActivity: { [date]: { cards, answers: 4 } } },
    })
  const raw = snapshot('2026-01-02', 3)
  expect(await decode(await encode(raw))).toEqual(JSON.parse(raw))
  expect(() => parseBackup(snapshot('2026-02-31', 3))).toThrow(ZodError)
  expect(() => parseBackup(snapshot('2026-01-02', -1))).toThrow(ZodError)
})
