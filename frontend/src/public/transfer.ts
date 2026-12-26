import { z } from 'zod'
import { countDays } from '../lib/days'
import { STORAGE_KEY } from '../lib/learningEngine'
import { flashcardStorageKey } from '../lib/flashcardEngine'
import { rules } from '../lib/memory'

export const maxBytes = 2_000_000
/** Nobody learns on more days than a life has. */
const longest = 40_000
const count = z.int().nonnegative()
const timestamp = count.max(8.64e15)
const date = z.iso.datetime().nullable()
const id = z
  .string()
  .min(1)
  .max(256)
  .refine((key) => !(key in Object.prototype))
const flag = z.boolean()
const memory = z.strictObject({
  last_review: timestamp,
  stability: z.number().positive(),
  difficulty: z.number().min(1).max(10),
  elapsed_days: z.number().optional(),
  scheduled_days: count,
  learning_steps: count.max(2),
  reps: count,
  lapses: count,
  state: z.literal([0, 1, 2, 3]),
})
const schedule = z.record(
  id,
  z.strictObject({
    streak: count.max(5),
    dueAt: timestamp,
    introduced: z
      .string()
      .regex(/^\d{4}-\d{1,2}-\d{1,2}$/)
      .optional(),
    memory: memory.optional(),
  }),
)
const ideas = z.record(
  id,
  z.strictObject({
    gap: z.number().min(1).max(rules.longest),
    due: timestamp,
    last: timestamp,
    asked: count,
    misses: count.max(2).optional(),
    lost: count.optional(),
    again: z.literal(true).optional(),
    skipped: z.literal(true).optional(),
    assumed: z.literal(true).optional(),
  }),
)
const home = z.strictObject({ course: id, lessons: count })
const round = z.strictObject({
  at: timestamp,
  count,
  steps: z
    .array(
      z.strictObject({
        key: id,
        kind: z.enum(['ask', 'repeat', 'check', 'lesson']),
        back: z.literal(true).optional(),
        right: flag.optional(),
      }),
    )
    .max(20),
  done: count,
  dry: count.optional(),
  checked: z.literal(true).optional(),
})
/** The daily goal of earlier versions. */
const goal = count.max(30)
const schema = z.strictObject({
  format: z.literal('osblp-1'),
  created: z.iso.datetime(),
  cards: schedule,
  learning: z.strictObject({
    used: timestamp.optional(),
    days: z
      .record(z.iso.date(), count.min(1).max(longest))
      .refine((days) => countDays(days) <= longest)
      .optional(),
    dailyActivity: z
      .record(z.iso.date(), z.strictObject({ cards: count, answers: count }))
      .refine((history) => Object.keys(history).length <= 90)
      .optional(),
    xp: count,
    streak: count,
    lastActiveDate: z.iso.date().nullable(),
    lastLessonId: id.nullable(),
    targetLessonIds: z.array(id),
    selectedModules: z.array(id).optional(),
    completedModules: z.array(id).optional(),
    solvedUnits: z.array(id).optional(),
    ideas: ideas.optional(),
    round: round.optional(),
    tries: z
      .string()
      .regex(/^[01]{0,100}$/)
      .optional(),
    placed: z.array(id).optional(),
    homes: z.array(home).max(1_000).optional(),
    look: home.optional(),
    first: z.array(id).optional(),
    unitReviews: schedule.optional(),
    dailyLessonGoal: goal.optional(),
    dailyLesson: z
      .strictObject({
        date: z.iso.date(),
        key: id,
        completedBefore: goal.optional(),
      })
      .optional(),
    lastStudyFormat: z.enum(['lesson', 'module']).optional(),
    diagnosticCompleted: flag,
    diagnosticSkipped: flag,
    skillProgress: z.record(
      id,
      z.strictObject({
        state: z.enum(['not_started', 'learning', 'mastered']),
        masteryCount: count,
        masteryAchievedAt: date,
        reviewDueAt: date,
        reviewCount: count,
        lastAssessedAt: date,
      }),
    ),
    assessmentProgress: z.record(
      id,
      z.strictObject({ attempts: count, lastScore: count, passed: flag, lastAttemptedAt: date }),
    ),
    evidence: z
      .array(
        z.strictObject({
          at: timestamp,
          skillId: id,
          itemId: id,
          kind: z.enum(['guided', 'practice', 'review', 'application']),
          correct: flag,
          elapsedMs: z.number().nonnegative().nullable(),
          retry: flag,
          assisted: flag,
        }),
      )
      .max(2000)
      .optional(),
  }),
})
export type Backup = z.infer<typeof schema>
export function parseBackup(raw: string) {
  if (new Blob([raw]).size > maxBytes) throw Error('Size')
  return schema.parse(JSON.parse(raw))
}
export function restore(data: { learning: object; cards: object }, storage: Storage) {
  const before = storage.getItem(STORAGE_KEY)
  storage.setItem(STORAGE_KEY, JSON.stringify(data.learning))
  try {
    storage.setItem(flashcardStorageKey, JSON.stringify(data.cards))
  } catch (error) {
    if (before === null) storage.removeItem(STORAGE_KEY)
    else storage.setItem(STORAGE_KEY, before)
    throw error
  }
}
export async function encode(raw: string) {
  const bytes = new Uint8Array(
    await new Response(
      new Blob([raw]).stream().pipeThrough(new CompressionStream('gzip')),
    ).arrayBuffer(),
  )
  if (bytes.length > 5900) return ''
  return btoa(String.fromCharCode(...bytes))
    .replace(/[+]/g, '-')
    .replace(/[/]/g, '_')
    .replace(/=+$/, '')
}
export async function decode(input: string) {
  if (input.length > 8000 || !/^[\w-]+$/.test(input)) throw Error('Invalid link')
  const bytes = Uint8Array.from(atob(input.replace(/[-]/g, '+').replace(/[_]/g, '/')), (c) =>
    c.charCodeAt(0),
  )
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader()
  const chunks: Uint8Array<ArrayBuffer>[] = []
  let total = 0
  while (true) {
    const chunk = await reader.read()
    if (chunk.done) break
    total += chunk.value.byteLength
    if (total > maxBytes) {
      await reader.cancel()
      throw Error('Size')
    }
    chunks.push(new Uint8Array(chunk.value))
  }
  return parseBackup(await new Blob(chunks).text())
}
