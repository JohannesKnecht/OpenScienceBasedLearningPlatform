import type { FlashcardSchedule } from './flashcardEngine'

/**
 * One lesson is one idea with one date, however many questions it brings along. A right first try doubles the days until
 * the next date. A simulation chose these rules, see docs/studies/daily-round.
 */
export interface Idea {
  /** The days that the memory has held so far. */
  gap: number
  due: number
  last: number
  /** How many questions were asked about it. Each date brings another one, so nobody answers from memory. */
  asked: number
  /** Misses in a row, each on another date. Going through the lesson again does not end the row. */
  misses?: number
  /** All misses. Each one lets the gaps grow a little slower. */
  lost?: number
  /** The learner goes through the lesson again before the next question. */
  again?: true
  /** The learner has skipped the lessons of this topic. If they miss it twice in a row, they go through them. */
  skipped?: true
  /** Nobody has asked about this skipped topic yet. One question has to show that they know it, only then it gets a date. */
  assumed?: true
}
export type Ideas = Record<string, Idea>

/** The numbers of all rules in this file. The learning lab changes them to compare other choices. */
export const rules = {
  /** So much longer is the next gap after a right answer: 1 means twice as long. */
  growth: 1,
  /** What each miss leaves of this growth. */
  drop: 0.8,
  /** More misses than this slow it no further. Otherwise a hard idea would come every day for ever. */
  slowest: 8,
  /** No gap is longer, in days. */
  longest: 1000,
  /** The days without a question after three misses in a row. */
  rest: 14,
  /** The questions of a round before a lesson. If more of them wait, the round has only questions. */
  before: 5,
  /** The questions of a round without a lesson. */
  alone: 8,
  /** After so many rounds without a lesson the next one brings something new all the same … */
  dry: 3,
  /** … if at least this share of the last answers was right. */
  sure: 0.85,
  /** After so many rounds without anything new it comes in any case. Nobody learns with an app that has nothing new. */
  patience: 6,
  /** The days until the first question about something that the learner knew without a lesson. */
  known: 7,
}
const DAY = 86_400_000

/** A study day begins at four in the morning, so a late evening still belongs to the day before. */
export function morning(at: number, days = 0) {
  const date = new Date(at)
  if (date.getHours() < 4) date.setDate(date.getDate() - 1)
  date.setDate(date.getDate() + days)
  date.setHours(4, 0, 0, 0)
  return date.getTime()
}

/** A lesson was solved. If it had to come again, one more miss lets its idea rest. */
export function learned(idea: Idea | undefined, at: number): Idea {
  const { asked = 0, misses, lost } = idea ?? {}
  return {
    gap: 1,
    due: morning(at, 1),
    last: at,
    asked,
    ...(misses && { misses }),
    ...(lost && { lost }),
  }
}

/** The learner solved a problem without the lesson. Of many such ideas only one comes back per day. */
export function known(ideas: Ideas, at: number, asked = 0): Idea {
  const taken = new Set(
    Object.values(ideas).flatMap((idea) => (idea.gap === rules.known ? idea.due : [])),
  )
  let day = rules.known
  while (taken.has(morning(at, day))) day++
  return { gap: rules.known, due: morning(at, day), last: at, asked }
}

/** A topic that nobody has asked about yet. It has no date, because one question a day looks after all of them. */
export const assumed = (at: number, asked = 0): Idea => ({
  gap: rules.known,
  due: morning(at),
  last: at,
  asked,
  skipped: true,
  assumed: true,
})

/** The first answer to a question on a later day decides. A repeat in the same round changes no date. */
export function answered(idea: Idea, right: boolean, at: number): Idea {
  const { gap, last, due, lost = 0, skipped } = idea
  const asked = idea.asked + 1
  if (due > at) return { ...idea, asked }
  if (right) {
    // Whoever still knows it after a longer pause has shown more than the plan expected. The first answer about a skipped
    // topic shows nothing about the time before.
    const passed = idea.assumed ? 0 : Math.round((morning(at) - morning(last)) / DAY)
    const held = Math.max(gap, Math.min(3 * gap, passed))
    // The gap keeps its fraction. Rounded, it would never grow again after some misses.
    const next = Math.min(
      rules.longest,
      held * (1 + rules.growth * rules.drop ** Math.min(lost, rules.slowest)),
    )
    return {
      gap: Math.round(100 * next) / 100,
      due: morning(at, Math.round(next)),
      last: at,
      asked,
      ...(lost && { lost }),
      ...(skipped && { skipped }),
    }
  }
  const missed = {
    gap: gap < 8 ? 1 : 2,
    last: at,
    asked,
    lost: lost + 1,
    ...(skipped && { skipped }),
  }
  const misses = (idea.misses ?? 0) + 1
  // After the third miss in a row the idea rests. Some things need time.
  if (misses > 2) return { ...missed, due: morning(at, rules.rest) }
  return { ...missed, due: morning(at, 1), misses, ...(misses > 1 && { again: true }) }
}

/**
 * After its third miss in a row an idea rests. A right answer brings such a short gap only for some days, so a later date shows
 * the rest.
 */
export const rests = ({ gap, due, last, lost }: Idea) => !!lost && gap < 3 && due > morning(last, 3)

/** Which ideas come now, however many are due. `taken` questions of the round have another purpose. */
export function pick<T extends Idea>(
  due: readonly T[],
  withLesson: boolean,
  now: number,
  taken = 0,
): T[] {
  // A young memory fades fastest, so it comes first. An old one can wait.
  const first = [...due].sort((a, b) => a.gap - b.gap || a.due - b.due)
  // The question that will most likely succeed opens the round.
  const late = (idea: T) => (now - idea.last) / Math.max(1, idea.due - idea.last)
  return first
    .slice(0, (withLesson ? rules.before : rules.alone) - taken)
    .sort((a, b) => (a.misses ?? 0) - (b.misses ?? 0) || late(a) - late(b))
}

/**
 * Something new comes only when few questions wait, because the next lessons build on the earlier ones. After some rounds
 * without anything new the learner gets a lesson all the same, a little later if many answers were wrong.
 */
export function hasRoom(waiting: number, dry = 0, tries = '') {
  if (waiting <= rules.before || dry >= rules.patience) return true
  return dry >= rules.dry && tries.split('1').length - 1 >= rules.sure * tries.length
}

/** A clock that was wrong for a while leaves dates that lie years ahead. These ideas come today. */
export function inTime(ideas: Ideas, now: number): Ideas {
  return Object.fromEntries(
    Object.entries(ideas).map(([key, idea]) => [
      key,
      idea.last > now + DAY ? { ...idea, due: morning(now), last: now } : idea,
    ]),
  )
}

/** The days that somebody remembered a card, from a schedule of the time before ideas. */
interface Trace {
  key: string
  /** How long the memory holds, in days. */
  days: number
  due: number
  last: number
}

export function tracesOf(schedule: FlashcardSchedule, keyOf: (id: string) => string | undefined) {
  return Object.entries(schedule).flatMap(([id, entry]): Trace[] => {
    const key = entry && keyOf(id)
    if (!key) return []
    const last = entry.memory?.last_review ?? entry.dueAt
    const days = entry.memory?.stability ?? (entry.dueAt - last) / DAY
    return [{ key, days, due: entry.dueAt, last }]
  })
}

/**
 * Join the dates of cards and problems of the time before to one date per lesson. The weaker half of the memories gives
 * the gap. The dates spread over the next weeks, so nobody comes back to a pile.
 */
export function joined(traces: readonly Trace[], at: number): Ideas {
  const rows = new Map<string, Trace[]>()
  for (const trace of traces) rows.set(trace.key, [...(rows.get(trace.key) ?? []), trace])
  const ideas = [...rows].map(([key, list]) => {
    const days = list.map((trace) => trace.days).sort((a, b) => a - b)[(list.length - 1) >> 1]!
    return {
      key,
      gap: Math.min(rules.longest, Math.max(1, Math.round(days))),
      due: Math.min(...list.map((trace) => trace.due)),
      last: Math.min(at, Math.max(...list.map((trace) => trace.last))),
    }
  })
  ideas.sort((a, b) => a.due - b.due)
  const most = Math.max(5, Math.ceil(ideas.length / 10))
  let day = 0
  let taken = 0
  return Object.fromEntries(
    ideas.map(({ key, gap, due, last }) => {
      while (due >= morning(at, day + 1) || taken >= most) {
        day++
        taken = 0
      }
      taken++
      return [key, { gap, due: morning(at, day), last, asked: 0 }]
    }),
  )
}
