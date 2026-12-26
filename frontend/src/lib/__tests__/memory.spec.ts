// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { FlashcardSchedule } from '../flashcardEngine'
import {
  answered,
  assumed,
  inTime,
  joined,
  known,
  learned,
  morning,
  pick,
  rules,
  tracesOf,
  type Idea,
  type Ideas,
} from '../memory'

const at = (day: number, hour = 10) => new Date(2026, 8, day, hour).getTime()
type Memory = NonNullable<NonNullable<FlashcardSchedule[string]>['memory']>
const DAY = 86_400_000

describe('the dates of an idea', () => {
  it('starts a study day at four in the morning, also when the clocks change', () => {
    expect(morning(at(2, 3))).toBe(at(1, 4))
    expect(morning(at(2, 4))).toBe(at(2, 4))
    expect(morning(at(2, 23), 1)).toBe(at(3, 4))
    // A late evening and the night after it are one day.
    expect(learned(undefined, at(2, 23)).due).toBe(learned(undefined, at(3, 1)).due)
    const summer = new Date(2026, 2, 28, 12).getTime()
    expect(new Date(morning(summer, 2)).getHours()).toBe(4)
  })

  it('waits twice as long after each right answer', () => {
    let idea = learned(undefined, at(1))
    const gaps: number[] = []
    for (let n = 0; n < 12; n++) {
      const now = idea.due + 6 * 3_600_000
      gaps.push(Math.round((idea.due - morning(idea.last)) / DAY))
      idea = answered(idea, true, now)
    }
    const { longest } = rules
    expect(gaps).toEqual([1, 2, 4, 8, 16, 32, 64, 128, 256, 512, longest, longest])
    expect(idea.asked).toBe(12)
  })

  it('believes a right answer after a long pause, up to three times the plan', () => {
    const idea = { gap: 4, due: at(5), last: at(1), asked: 1 }
    expect(answered(idea, true, at(1) + 4 * DAY)).toMatchObject({ gap: 8 })
    expect(answered(idea, true, at(1) + 9 * DAY)).toMatchObject({ gap: 18 })
    expect(answered(idea, true, at(1) + 200 * DAY)).toMatchObject({ gap: 24 })
  })

  it('asks again tomorrow after a miss and lets the gaps grow slower from then on', () => {
    const old: Idea = { gap: 40, due: at(10), last: at(1), asked: 5 }
    const missed = answered(old, false, at(10))
    expect(missed).toEqual({
      gap: 2,
      due: at(11, 4),
      last: at(10),
      asked: 6,
      misses: 1,
      lost: 1,
    })
    // One right answer forgives the miss, but the app remembers that this idea needs more questions.
    let idea = answered(missed, true, at(11))
    expect(idea).toEqual({ gap: 3.6, due: at(15, 4), last: at(11), asked: 7, lost: 1 })
    const gaps: number[] = []
    for (let n = 0; n < 4; n++) {
      idea = answered(idea, true, idea.due)
      gaps.push(Math.round(idea.gap))
    }
    expect(gaps).toEqual([7, 13, 23, 42])
  })

  it('lets a gap grow again even after many misses', () => {
    // A gap in whole days stayed at one day for ever as soon as an idea had four misses.
    let idea: Idea = { gap: 1, due: at(2), last: at(1), asked: 9, lost: 6 }
    const days: number[] = []
    for (let n = 0; n < 12; n++) {
      const before = idea.due
      idea = answered(idea, true, before)
      days.push(Math.round((idea.due - morning(before)) / DAY))
    }
    expect(days).toEqual([1, 2, 3, 4, 5, 6, 8, 10, 13, 16, 21, 27])
  })

  it('slows an idea down only up to a point, so a hard one does not come every day for ever', () => {
    let idea: Idea = { gap: 1, due: at(2), last: at(1), asked: 60, lost: 30 }
    let answers = 0
    while (idea.gap < 7) {
      idea = answered(idea, true, idea.due)
      answers++
    }
    expect(answers).toBeLessThanOrEqual(15)
  })

  it('brings the lesson again after two misses and rests after three', () => {
    const first = answered(learned(undefined, at(1)), false, at(2))
    const second = answered(first, false, at(3))
    expect(second).toMatchObject({ gap: 1, misses: 2, again: true, due: at(4, 4) })
    const third = answered(second, false, at(4))
    expect(third).toEqual({ gap: 1, due: at(18, 4), last: at(4), asked: 3, lost: 3 })
    // The lesson played again gives the idea a new chance and goes on with the questions that nobody has seen yet.
    const chance = learned(second, at(3))
    expect(chance).toEqual({ gap: 1, due: at(4, 4), last: at(3), asked: 2, misses: 2, lost: 2 })
    // It does not start the row of misses anew. Otherwise a very hard lesson would come back for ever.
    expect(answered(chance, false, at(4))).toEqual(third)
    expect(answered(chance, true, at(4))).toMatchObject({ gap: 1.64, lost: 2 })
    expect(answered(chance, true, at(4))).not.toHaveProperty('misses')
  })

  it('spreads what somebody knew without a lesson over the days from the next week on', () => {
    const now = at(7)
    const ideas: Ideas = {}
    for (let n = 0; n < 20; n++) ideas['known:' + n] = known(ideas, now)
    const days = Object.values(ideas).map((idea) => (idea.due - morning(now)) / DAY)
    expect(days).toEqual(Array.from({ length: 20 }, (_, n) => 7 + n))
    // Later the memory grows like any other.
    const { due } = ideas['known:0']!
    expect(answered(ideas['known:0']!, true, due)).toMatchObject({ gap: 14, asked: 1 })
  })

  it('gives a skipped topic a date only after a right answer', () => {
    const now = at(7)
    const idea = assumed(now, 2)
    expect(idea).toMatchObject({ assumed: true, asked: 2 })
    // The weeks before the first answer show nothing. Nobody knew whether the memory held.
    for (const later of [1, 30]) {
      const then = now + later * DAY
      const date = { gap: 14, due: morning(then, 14), last: then, asked: 3 }
      expect(answered(idea, true, then)).toEqual({ ...date, skipped: true })
    }
  })

  it('remembers that a topic was skipped, whatever the answers are', () => {
    const idea: Idea = { ...known({}, at(1)), skipped: true }
    const { due } = idea
    expect(answered(idea, true, due)).toMatchObject({ skipped: true })
    expect(answered(idea, false, due)).toMatchObject({ skipped: true, misses: 1 })
    expect(learned(idea, due)).not.toHaveProperty('skipped')
  })

  it('changes no date before the day has come', () => {
    const idea = answered(learned(undefined, at(1)), false, at(2))
    for (const right of [true, false])
      expect(answered(idea, right, at(2, 11))).toEqual({ ...idea, asked: 2 })
  })

  it('brings ideas back that a wrong clock has moved into the future', () => {
    const ideas = {
      fine: { gap: 400, due: at(300), last: at(1), asked: 3 },
      // Somebody learned this late in the evening and then flew west.
      travelled: { gap: 1, due: at(3), last: at(2, 20), asked: 0 },
      lost: { gap: 2, due: at(800), last: at(798), asked: 1, misses: 1 },
    }
    const now = at(2)
    expect(inTime(ideas, now)).toEqual({
      ...ideas,
      lost: { ...ideas.lost, due: morning(now), last: now },
    })
  })
})

describe('the questions of a round', () => {
  const young = { key: 'young', gap: 1, last: at(1), due: at(2), asked: 1 }
  const missed = { ...young, key: 'missed', due: at(3), misses: 1 }
  const old = { key: 'old', gap: 8, last: at(1), due: at(9), asked: 4 }
  it('begin with the one that will most likely succeed', () => {
    // The young one waited nine days instead of one, the old one only a day longer than planned.
    const names = pick([missed, young, old], true, at(10)).map((idea) => idea.key)
    expect(names).toEqual(['old', 'young', 'missed'])
  })

  it('are the youngest memories if more wait than one round can hold', () => {
    const wait = [old, ...Array.from({ length: rules.before }, () => young)]
    expect(pick(wait, true, at(10))).toEqual(wait.slice(1))
    expect(pick(wait, false, at(10))).toHaveLength(rules.before + 1)
  })
})

describe('the dates of the time before', () => {
  const memory = (stability: number, last_review: number) => ({ stability, last_review }) as Memory

  it('become one date per lesson, as strong as the weaker half of its memories', () => {
    const schedule: FlashcardSchedule = {
      'a:1': { streak: 1, dueAt: at(3), memory: memory(40, at(1)) },
      'a:2': { streak: 1, dueAt: at(9), memory: memory(4, at(2)) },
      'a:3': { streak: 1, dueAt: at(8), memory: memory(400, at(1)) },
      'b:1': { streak: 0, dueAt: at(20) },
      gone: { streak: 1, dueAt: at(1) },
    }
    const traces = tracesOf(schedule, (id) => (id === 'gone' ? undefined : id.slice(0, 1)))
    expect(joined(traces, at(5))).toEqual({
      a: { gap: 40, due: at(5, 4), last: at(2), asked: 0 },
      b: { gap: 1, due: at(20, 4), last: at(5), asked: 0 },
    })
  })

  it('never bring more than a tenth of all lessons on one day', () => {
    const traces = Array.from({ length: 300 }, (_, n) => ({
      key: 'c:' + n,
      days: 10,
      due: at(1) - n * DAY,
      last: at(1) - (n + 10) * DAY,
    }))
    const ideas = Object.values(joined(traces, at(1)))
    const days = new Map<number, number>()
    for (const { due } of ideas) days.set(due, (days.get(due) ?? 0) + 1)
    expect(ideas).toHaveLength(300)
    expect(Math.max(...days.values())).toBe(30)
    expect(days.size).toBe(10)
    // What waited longest comes first.
    expect(joined(traces, at(1))['c:299']!.due).toBe(at(1, 4))
    // A small account keeps its days.
    expect(Object.values(joined(traces.slice(0, 5), at(1))).every((x) => x.due === at(1, 4))).toBe(
      true,
    )
  })
})
