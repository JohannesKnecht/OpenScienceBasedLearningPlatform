import { maxCatalogLessons } from '../lib/catalogLimits.ts'
import { z } from 'zod'
import { countDays } from '../lib/days'
import { currentProgress, STORAGE_KEY, type LearningProgress } from '../lib/learningEngine'
import { flashcardStorageKey } from '../lib/flashcardEngine'
import { rules } from '../lib/memory'

export const maxBytes = 5_000_000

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
const memory = z.object({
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
  z.object({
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
  z.object({
    gap: z.number().min(1).max(rules.longest),
    due: timestamp,
    last: timestamp,
    asked: count,
    misses: count.max(2).optional(),
    lost: count.optional(),
    again: z.literal(true).optional(),
    skipped: z.literal(true).optional(),
    assumed: z.literal(true).optional(),
    open: z.record(z.string().regex(/^[1-9]\d{0,2}$/), timestamp).optional(),
  }),
)
const home = z.object({ course: id, lessons: count })
const round = z.object({
  at: timestamp,
  count,
  steps: z
    .array(
      z.object({
        key: id,
        kind: z.enum(['ask', 'repeat', 'check', 'lesson']),
        card: count.min(1).optional(),
        back: z.literal(true).optional(),
        extra: z.literal(true).optional(),
        right: flag.optional(),
      }),
    )
    .max(200),
  dealt: z.literal(true).optional(),
  done: count,
  dry: count.optional(),
  checked: z.literal(true).optional(),
})

const goal = count.max(30)

const schema = z.object({
  format: z.literal('osblp-1'),
  created: z.iso.datetime(),
  cards: schedule,
  learning: z.object({
    used: timestamp.optional(),
    days: z
      .record(z.iso.date(), count.min(1).max(longest))
      .refine((days) => countDays(days) <= longest)
      .optional(),
    dailyActivity: z
      .record(z.iso.date(), z.object({ cards: count, answers: count }))
      .refine((history) => Object.keys(history).length <= 90)
      .optional(),
    xp: count,
    streak: count.optional(),
    lastActiveDate: z.iso.date().nullable(),
    lastLessonId: id.nullable().optional(),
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
    coursePlacement: z.array(id).max(maxCatalogLessons).optional(),
    placement: z.strictObject({
      digest: z.string().regex(/^[0-9a-f]{64}$/),
      ids: z.array(z.string().regex(/^[a-z0-9][a-z0-9_-]{0,79}$/)
        .refine(key => !(key in Object.prototype) && key !== 'module' && key !== 'prototype'))
        .min(1).max(1500).refine(ids => new Set(ids).size === ids.length),
    }).optional(),
    homes: z.array(home).max(1_000).optional(),
    look: home.optional(),
    first: z.array(id).optional(),
    unitReviews: schedule.optional(),
    openedLessons: z.record(id, z.iso.date()).optional(),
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
      z.object({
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
      z.object({ attempts: count, lastScore: count, passed: flag, lastAttemptedAt: date }),
    ),
    evidence: z
      .array(
        z.object({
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
const local = schema.shape.learning.partial()
export function validateLocal(input: unknown) {
  return local.parse(input)
}
export function parseBackup(raw: string) {
  if (new Blob([raw]).size > maxBytes) throw Error('Size')
  return schema.parse(JSON.parse(raw))
}
export function restore(
  data: { learning: Partial<LearningProgress>; cards: object },
  storage: Storage,
) {
  const before = storage.getItem(STORAGE_KEY)
  storage.setItem(STORAGE_KEY, JSON.stringify(currentProgress(data.learning)))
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
