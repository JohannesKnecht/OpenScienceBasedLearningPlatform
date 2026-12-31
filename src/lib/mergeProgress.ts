import { maxCatalogLessons } from './catalogLimits.ts'
import { joinDays } from './days'
import type { FlashcardSchedule } from './flashcardEngine'
import { joinHomes } from './goals'
import { daysIn, type LearningProgress } from './learningEngine'
import type { Idea } from './memory'
import { solvedRows } from './smallLessons'

export type Copy = Partial<LearningProgress>
type Skill = LearningProgress['skillProgress'][string]

function both(older: readonly string[] = [], newer: readonly string[] = []) {
  const known = new Set(newer)
  const added: Record<string, string[]> = { '': [] }
  let place = ''
  for (const key of older)
    if (known.has(key)) place = key
    else (added[place] ??= []).push(key)
  return [...added['']!, ...newer.flatMap((key) => [key, ...(added[key] ?? [])])]
}

function joined<T>(
  older: Partial<Record<string, T>> = {},
  newer: Partial<Record<string, T>> = {},
  join: (older: T, newer: T) => T,
): Record<string, T> {
  return Object.fromEntries(
    both(Object.keys(older), Object.keys(newer)).flatMap((key) => {
      const [a, b] = [older[key], newer[key]]
      const entry = a && b ? join(a, b) : (a ?? b)
      return entry ? [[key, entry]] : []
    }),
  )
}

const lastUsed = ({ used, ideas = {}, lastActiveDate }: Copy) =>
  used ??
  Object.values(ideas).reduce(
    (latest, { last }) => Math.max(latest, last),
    lastActiveDate ? Date.parse(lastActiveDate) : 0,
  )

function joinedIdea(a: Idea, b: Idea): Idea {

  if (!a.assumed !== !b.assumed) return a.assumed ? b : a
  const { skipped, ...idea } = (a.last - b.last || a.asked - b.asked) > 0 ? a : b

  return a.skipped && b.skipped ? { ...idea, skipped } : idea
}

const states = ['not_started', 'learning', 'mastered'] as const
const joinedSkill = (a: Skill, b: Skill): Skill => ({
  ...((a.lastAssessedAt ?? '') > (b.lastAssessedAt ?? '') ? a : b),
  state: states[Math.max(states.indexOf(a.state), states.indexOf(b.state))]!,
  masteryCount: Math.max(a.masteryCount, b.masteryCount),
})

function withoutMistakes(copy: Copy, other: Copy, skillsOf: (key: string) => readonly string[]) {
  const begun = solvedRows(other.solvedUnits)
  const wrong = Object.entries(copy.ideas ?? {}).flatMap(([key, idea]) => {
    const opened = other.first?.includes(key)
    const mistake = idea.assumed
      ? opened || begun.has(key)
      : opened && idea.skipped && lastUsed(other) > idea.last
    return mistake && !other.ideas?.[key] ? [key] : []
  })
  if (!wrong.length) return copy
  const less = <T>(rows: Record<string, T> = {}, keys: readonly string[]) =>
    Object.fromEntries(Object.entries(rows).filter(([key]) => !keys.includes(key)))
  return {
    ...copy,
    ideas: less(copy.ideas, wrong),
    solvedUnits: copy.solvedUnits?.filter((key) => !wrong.includes(key)),
    skillProgress: less(copy.skillProgress, wrong.flatMap(skillsOf)),
  }
}

export function mergeProgress(
  mine: Copy,
  other: Copy,
  skillsOf: (key: string) => readonly string[],
): Copy {
  const [first, last] = lastUsed(other) > lastUsed(mine) ? [mine, other] : [other, mine]
  const older = withoutMistakes(first, last, skillsOf)
  const newer = withoutMistakes(last, first, skillsOf)
  const ideas = joined(older.ideas, newer.ideas, joinedIdea)

  const plan = [newer, older].find((copy) =>
    [copy.targetLessonIds, copy.selectedModules].some((ids) => ids?.length),
  )
  return {
    ...older,
    ...newer,
    ...(plan && {
      targetLessonIds: plan.targetLessonIds ?? [],
      selectedModules: plan.selectedModules ?? [],
    }),

    solvedUnits: both(older.solvedUnits, newer.solvedUnits),
    completedModules: both(older.completedModules, newer.completedModules),
    placed: both(older.placed, newer.placed),
    coursePlacement: both(older.coursePlacement, newer.coursePlacement).slice(0, maxCatalogLessons),

    first: both(older.first, newer.first).filter((key) => !ideas[key]),
    ...joinHomes(older, newer),
    ideas,
    skillProgress: joined(older.skillProgress, newer.skillProgress, joinedSkill),
    assessmentProgress: { ...older.assessmentProgress, ...newer.assessmentProgress },
    days: joinDays(daysIn(older), daysIn(newer)),
    dailyActivity: undefined,
    unitReviews: mergeCards(older.unitReviews, newer.unitReviews),
  }
}

export const mergeCards = (older: FlashcardSchedule = {}, newer: FlashcardSchedule = {}) =>
  joined(older, newer, (a, b) => {
    const first = (a.memory?.last_review ?? 0) - (b.memory?.last_review ?? 0) || a.dueAt - b.dueAt
    return first > 0 ? a : b
  })
