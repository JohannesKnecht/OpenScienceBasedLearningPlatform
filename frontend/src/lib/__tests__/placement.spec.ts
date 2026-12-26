// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { rules, search, type Try } from '../placement'

/** Ask until the search has a place. The answers come from a learner who knows the first `known` topics for sure. */
function run(topics: number, known: number, luck = 0.07) {
  const tries: Try[] = []
  for (;;) {
    const step = search(topics, tries)
    if ('place' in step) return { place: step.place, asked: tries.map((one) => one.topic) }
    tries.push({ topic: step.ask, right: step.ask < known, luck })
  }
}

describe('the search for the place of a learner', () => {
  it('begins with an easy topic and lets a beginner go after two problems', () => {
    expect(run(40, 0)).toEqual({ place: 0, asked: [1, 0] })
    // Whoever knows only the first topic does not have to miss one problem after the other.
    expect(run(40, 1).asked).toHaveLength(4)
  })

  it('never asks a third problem after two misses in a row', () => {
    for (const topics of [4, 12, 40, 90])
      for (let known = 0; known <= topics; known++) {
        const { asked } = run(topics, known)
        const right = asked.map((topic) => (topic < known ? 'r' : 'w')).join('')
        expect(right.slice(0, -1)).not.toContain('ww')
      }
  })

  it('finds the border with few problems, a little too early rather than too late', () => {
    for (const topics of [4, 12, 40, 90])
      for (let known = 0; known <= topics; known++) {
        const { place, asked } = run(topics, known)
        expect(asked.length).toBeLessThanOrEqual(rules.most)
        expect(new Set(asked).size).toBe(asked.length)
        expect(Math.max(...asked)).toBeLessThan(topics)
        // A topic that the learner skips without knowing it is a gap. One that comes again only costs time.
        expect(place - known).toBeLessThanOrEqual(Math.max(1, topics * 0.04))
        expect(known - place).toBeLessThanOrEqual(Math.max(2, topics * 0.12))
      }
  })

  it('trusts a lucky guess less than an answer that somebody has to type', () => {
    const tries = (luck: number): Try[] =>
      [1, 13, 22, 27, 31, 33, 30, 32].map((topic) => ({ topic, luck, right: topic < 33 }))
    const place = (luck: number) => (search(40, tries(luck)) as { place: number }).place
    expect(place(0.5)).toBeLessThan(place(0.05))
  })

  it('has an answer for the shortest lists', () => {
    expect(search(0, [])).toEqual({ place: 0 })
    expect(run(1, 1).place).toBeLessThanOrEqual(1)
    expect(run(2, 0)).toEqual({ place: 0, asked: [1, 0] })
  })
})
