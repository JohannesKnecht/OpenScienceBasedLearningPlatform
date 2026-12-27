import type { FlashcardSchedule } from './flashcardEngine'

export interface Idea {

  gap: number
  due: number
  last: number

  asked: number

  misses?: number

  lost?: number

  again?: true

  skipped?: true

  assumed?: true

  open?: Record<string, number>
}
export type Ideas = Record<string, Idea>

export const rules = {

  growth: 1,

  drop: 0.8,

  slowest: 8,

  longest: 1000,

  rest: 14,

  before: 4,

  alone: 6,

  dry: 3,

  sure: 0.85,

  patience: 6,

  known: 7,

  cards: 4,

  open: 5,
}
const DAY = 86_400_000

export function morning(at: number, days = 0) {
  const date = new Date(at)
  if (date.getHours() < 4) date.setDate(date.getDate() - 1)
  date.setDate(date.getDate() + days)
  date.setHours(4, 0, 0, 0)
  return date.getTime()
}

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

export function known(ideas: Ideas, at: number, asked = 0): Idea {
  const taken = new Set(
    Object.values(ideas).flatMap((idea) => (idea.gap === rules.known ? idea.due : [])),
  )
  let day = rules.known
  while (taken.has(morning(at, day))) day++
  return { gap: rules.known, due: morning(at, day), last: at, asked }
}

export const assumed = (at: number, asked = 0): Idea => ({
  gap: rules.known,
  due: morning(at),
  last: at,
  asked,
  skipped: true,
  assumed: true,
})

export function answered(idea: Idea, right: boolean, at: number): Idea {
  const { gap, last, due, lost = 0, skipped, open } = idea
  const asked = idea.asked + 1
  if (due > at) return { ...idea, asked }
  if (right) {

    const passed = idea.assumed ? 0 : Math.round((morning(at) - morning(last)) / DAY)
    const held = Math.max(gap, Math.min(3 * gap, passed))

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
      ...(open && { open }),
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

  if (misses > 2) return { ...missed, due: morning(at, rules.rest) }
  return {
    ...missed,
    due: morning(at, 1),
    misses,
    ...(misses > 1 && { again: true }),
    ...(open && { open }),
  }
}

export function marked(idea: Idea, card: number, right: boolean, at: number): Idea {
  const { open, ...rest } = idea
  const left = { ...open }
  delete left[card]

  const since = idea.due <= at ? at : idea.last
  if (!right && morning(at, 1) <= morning(since, rules.open)) left[card] = morning(at, 1)
  return { ...rest, ...(Object.keys(left).length && { open: left }) }
}

const openCards = ({ open = {} }: Idea, now: number) =>
  Object.keys(open)
    .filter((card) => open[card]! <= now)
    .map(Number)
export const hasOpenCards = (idea: Idea, now: number) => openCards(idea, now).length > 0

export function cardsNow(idea: Idea, count: number, now: number): number[] {
  const open = openCards(idea, now).filter((card) => card <= count)
  if (idea.due > now) return open
  const { cards } = rules
  if (count <= cards + 1) return Array.from({ length: count }, (_, n) => n + 1)

  const turn = Math.max(0, idea.asked - (idea.lost ?? 0)) * cards
  const next = Array.from({ length: cards }, (_, n) => ((turn + n) % count) + 1)
  return [...new Set([...open, ...next])]
}

export const wentWell = (cards: readonly boolean[], problems: readonly boolean[]) =>
  2 * cards.filter((right) => !right).length <= cards.length && problems.every(Boolean)

export const bringsProblem = (idea: Idea, cards: number) => !cards || idea.asked % 2 === 1
export function problemNow(asked: number, problems: number, cards: number) {
  if (!cards) return asked % problems
  return ((asked >> 1) + Number(asked % 2 === 0 && problems > 2)) % problems
}

export const rests = ({ gap, due, last, lost }: Idea) => !!lost && gap < 3 && due > morning(last, 3)

export function pick<T extends Idea>(
  due: readonly T[],
  withLesson: boolean,
  now: number,
  taken = 0,
): T[] {

  const first = [...due].sort((a, b) => a.gap - b.gap || a.due - b.due)

  const late = (idea: T) => (now - idea.last) / Math.max(1, idea.due - idea.last)
  return first
    .slice(0, (withLesson ? rules.before : rules.alone) - taken)
    .sort((a, b) => (a.misses ?? 0) - (b.misses ?? 0) || late(a) - late(b))
}

export function hasRoom(waiting: number, dry = 0, tries = '') {
  if (waiting <= rules.before || dry >= rules.patience) return true
  return dry >= rules.dry && tries.split('1').length - 1 >= rules.sure * tries.length
}

export function inTime(ideas: Ideas, now: number): Ideas {
  return Object.fromEntries(
    Object.entries(ideas).map(([key, idea]) => [
      key,
      idea.last > now + DAY ? { ...idea, due: morning(now), last: now } : idea,
    ]),
  )
}

interface Trace {
  key: string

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
      while ((day < rules.longest && due >= morning(at, day + 1)) || taken >= most) {
        day++
        taken = 0
      }
      taken++
      return [key, { gap, due: morning(at, day), last, asked: 0 }]
    }),
  )
}
