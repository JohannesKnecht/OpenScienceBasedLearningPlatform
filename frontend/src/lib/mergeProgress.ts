import { activityDays, type ActivityHistory } from './activity'
import type { FlashcardSchedule } from './flashcardEngine'
import { joinHomes } from './goals'
import type { LearningProgress } from './learningEngine'
import type { Idea } from './memory'
import { solvedRows } from './smallLessons'

/**
 * One record of progress from two copies, for example from a phone and a tablet. Every solved lesson of both counts. If both
 * know a lesson, the later answer decides. The same copy can come as often as it likes.
 */
export type Copy = Partial<LearningProgress>
type Skill = LearningProgress['skillProgress'][string]

/** The newer list keeps its order. What only the older one has comes before. */
const both = (older: readonly string[] = [], newer: readonly string[] = []) => [
  ...older.filter((key) => !newer.includes(key)),
  ...newer,
]

/** The entries of both records. If both have one, the function decides. */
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

/** The last time that somebody used this copy. An earlier version knew only when they had learned, or on which day. */
const lastUsed = ({ used, ideas = {}, lastActiveDate }: Copy) =>
  used ??
  Object.values(ideas).reduce(
    (latest, { last }) => Math.max(latest, last),
    lastActiveDate ? Date.parse(lastActiveDate) : 0,
  )

function joinedIdea(a: Idea, b: Idea): Idea {
  // What the learner has shown counts more than what a copy takes as known.
  if (!a.assumed !== !b.assumed) return a.assumed ? b : a
  const { skipped, ...idea } = (a.last - b.last || a.asked - b.asked) > 0 ? a : b
  // Whoever has gone through the lessons on one device has not skipped them.
  return a.skipped && b.skipped ? { ...idea, skipped } : idea
}

const states = ['not_started', 'learning', 'mastered'] as const
const joinedSkill = (a: Skill, b: Skill): Skill => ({
  ...((a.lastAssessedAt ?? '') > (b.lastAssessedAt ?? '') ? a : b),
  state: states[Math.max(states.indexOf(a.state), states.indexOf(b.state))]!,
  masteryCount: Math.max(a.masteryCount, b.masteryCount),
})

/** The same answers can stand in both copies, so a day has the higher number of the two. */
function joinedDays(older?: ActivityHistory, newer?: ActivityHistory): ActivityHistory {
  const days = joined(older, newer, (a, b) => ({
    cards: Math.max(a.cards, b.cards),
    answers: Math.max(a.answers, b.answers),
  }))
  return Object.fromEntries(
    Object.keys(days)
      .sort()
      .slice(-activityDays)
      .map((day) => [day, days[day]!]),
  )
}

/**
 * A topic that the learner has begun or opened again with the other copy is not known, although this copy assumes it. If they
 * have solved a problem about it here, only a later look there can open it again.
 */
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

/** The skills of a base lesson come from the catalog. */
export function mergeProgress(
  mine: Copy,
  other: Copy,
  skillsOf: (key: string) => readonly string[],
): Copy {
  const [first, last] = lastUsed(other) > lastUsed(mine) ? [mine, other] : [other, mine]
  const older = withoutMistakes(first, last, skillsOf)
  const newer = withoutMistakes(last, first, skillsOf)
  const ideas = joined(older.ideas, newer.ideas, joinedIdea)
  // The plan, the open round and all the rest come from the copy that was used last.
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
    // Both lists keep the order in which the learner has solved the lessons.
    solvedUnits: both(older.solvedUnits, newer.solvedUnits),
    completedModules: both(older.completedModules, newer.completedModules),
    placed: both(older.placed, newer.placed),
    // What one of the copies has learned by now need not come first any more.
    first: both(older.first, newer.first).filter((key) => !ideas[key]),
    ...joinHomes(older, newer),
    ideas,
    skillProgress: joined(older.skillProgress, newer.skillProgress, joinedSkill),
    assessmentProgress: { ...older.assessmentProgress, ...newer.assessmentProgress },
    dailyActivity: joinedDays(older.dailyActivity, newer.dailyActivity),
    unitReviews: mergeCards(older.unitReviews, newer.unitReviews),
  }
}

/** The dates of cards from the time before each lesson got a single date. */
export const mergeCards = (older: FlashcardSchedule = {}, newer: FlashcardSchedule = {}) =>
  joined(older, newer, (a, b) => {
    const first = (a.memory?.last_review ?? 0) - (b.memory?.last_review ?? 0) || a.dueAt - b.dueAt
    return first > 0 ? a : b
  })
