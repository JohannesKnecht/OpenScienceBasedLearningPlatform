// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { SkillProgress } from '../learningEngine'
import { assumed, type Idea } from '../memory'
import { mergeCards, mergeProgress, type Copy } from '../mergeProgress'

const DAY = 86_400_000
const now = Date.UTC(2026, 5, 20, 12)
const idea = (daysAgo: number, more: Partial<Idea> = {}): Idea => ({
  gap: 2,
  due: now + DAY,
  last: now - daysAgo * DAY,
  asked: 1,
  ...more,
})
const skill = (state: SkillProgress['state'], daysAgo: number): SkillProgress => ({
  state,
  masteryCount: state === 'mastered' ? 1 : 0,
  masteryAchievedAt: null,
  reviewDueAt: null,
  reviewCount: 0,
  lastAssessedAt: new Date(now - daysAgo * DAY).toISOString(),
})
/** Every base topic of these tests brings one skill of the same name. */
const skillsOf = (key: string) => (key.startsWith('base:') ? [key.slice(5)] : [])
const merge = (mine: Copy, other: Copy) => mergeProgress(mine, other, skillsOf)
/** It must not matter which of the two devices asks. */
const bothWays = (a: Copy, b: Copy) => [merge(a, b), merge(b, a)]

const phone: Copy = {
  solvedUnits: ['cs:one', 'cs:two'],
  ideas: { 'cs:one': idea(5), 'cs:two': idea(1) },
  selectedModules: ['cs'],
  tries: '11',
}
const tablet: Copy = {
  solvedUnits: ['cs:one', 'math:one'],
  ideas: { 'cs:one': idea(3, { gap: 1, misses: 1 }), 'math:one': idea(4) },
  selectedModules: ['math'],
  tries: '10',
}

describe('two copies of the progress', () => {
  it('count together, and the later answer about a lesson decides', () => {
    const both = merge(phone, tablet)
    expect(new Set(both.solvedUnits)).toEqual(new Set(['cs:one', 'cs:two', 'math:one']))
    expect(both.ideas).toEqual({
      'cs:one': tablet.ideas!['cs:one'],
      'cs:two': phone.ideas!['cs:two'],
      'math:one': tablet.ideas!['math:one'],
    })
  })
  it('give the same record in either order and however often they meet', () => {
    const at = (copy: Copy, course: string, lessons = 4): Copy => ({
      ...copy,
      homes: [{ course, lessons }],
    })
    for (const [one, two] of [
      [phone, tablet],
      [at(phone, 'cs'), tablet],
      [phone, at(tablet, 'math')],
      [at(phone, 'cs'), at(tablet, 'math')],
      [at(phone, 'cs', 1), at(tablet, 'math')],
      [at(phone, 'cs'), at(tablet, 'math', 1)],
    ] as const) {
      const text = ({ ideas = {}, homes, look, solvedUnits }: Copy) =>
        JSON.stringify([Object.keys(ideas), homes, look, solvedUnits])
      const both = merge(one, two)
      for (const [a, b] of [
        [two, one],
        [both, one],
        [both, two],
        [one, both],
        [two, both],
      ] as const) {
        const copy = merge(a, b)
        expect(copy).toEqual(both)
        expect(text(copy)).toBe(text(both))
      }
      // The learner goes on and then opens an old link once more.
      const later = { ...both, ideas: { ...both.ideas, 'math:one': idea(0) } }
      for (const link of [one, two])
        for (const copy of bothWays(later, link)) {
          expect(copy).toEqual(later)
          expect(text(copy)).toBe(text(later))
        }
    }
  })
  it('keep the plan and the last answers of the one that was used last', () => {
    expect(merge(tablet, phone)).toMatchObject({ selectedModules: ['cs'], tries: '11' })
    expect(merge(phone, { ...tablet, ideas: { 'math:one': idea(0) } })).toMatchObject({
      selectedModules: ['math'],
      tries: '10',
    })
  })
  it('take the plan of the other one if the learner has chosen nothing since', () => {
    const fresh: Copy = { targetLessonIds: [], selectedModules: [], ideas: { 'cs:two': idea(0) } }
    expect(merge(fresh, tablet)).toMatchObject({ targetLessonIds: [], selectedModules: ['math'] })
    const chosen: Copy = { ...fresh, targetLessonIds: ['one'] }
    expect(merge(chosen, tablet)).toMatchObject({ targetLessonIds: ['one'], selectedModules: [] })
  })
  it('know that somebody has only chosen a course since', () => {
    const chosen: Copy = {
      ...tablet,
      used: now,
      homes: [{ course: 'math', lessons: 3 }],
      placed: ['math'],
    }
    const learned: Copy = { ...phone, used: now - DAY, homes: [{ course: 'cs', lessons: 9 }] }
    for (const both of bothWays(chosen, learned))
      expect(both).toMatchObject({
        used: now,
        selectedModules: ['math'],
        homes: [
          { course: 'cs', lessons: 9 },
          { course: 'math', lessons: 3 },
        ],
      })
    // An earlier version has not noted it.
    for (const both of bothWays({ ...chosen, used: undefined }, learned))
      expect(both.selectedModules).toEqual(['cs'])
  })
  it('find the last use anywhere in the record', () => {
    const today: Copy = { ...tablet, ideas: { 'math:one': idea(0), 'cs:one': idea(9) } }
    for (const both of bothWays(phone, today)) expect(both.selectedModules).toEqual(['math'])
  })
  it('keep every list, the later one last', () => {
    const [older, newer]: Copy[] = [
      {
        ideas: { a: idea(2) },
        completedModules: ['a', 'b'],
        placed: ['a'],
        first: ['c:1', 'c:2'],
        assessmentProgress: { a: { attempts: 1, lastScore: 2, passed: true, lastAttemptedAt: '' } },
        unitReviews: { a: { streak: 1, dueAt: 1 } },
      },
      {
        ideas: { a: idea(1) },
        completedModules: ['b', 'c'],
        placed: ['b'],
        first: ['c:2', 'c:3'],
        assessmentProgress: {
          b: { attempts: 1, lastScore: 0, passed: false, lastAttemptedAt: '' },
        },
        unitReviews: { b: { streak: 1, dueAt: 1 } },
      },
    ]
    for (const both of bothWays(older!, newer!)) {
      expect(both).toMatchObject({
        completedModules: ['a', 'b', 'c'],
        placed: ['a', 'b'],
        first: ['c:1', 'c:2', 'c:3'],
      })
      expect(Object.keys(both.assessmentProgress!)).toEqual(['a', 'b'])
      expect(Object.keys(both.unitReviews!)).toEqual(['a', 'b'])
    }
  })
  it('put what only one of them has learned behind the lesson that it followed there', () => {
    const copy = (used: number, ...keys: string[]): Copy => ({
      used,
      solvedUnits: keys,
      ideas: Object.fromEntries(keys.map((key) => [key, { gap: 1, due: 1, last: 1, asked: 0 }])),
    })
    const tablet = copy(1, 'c:first', 'c:tablet', 'c:shared', 'c:later', 'c:last')
    const phone = copy(2, 'c:first', 'c:shared', 'c:phone')
    const all = ['c:first', 'c:tablet', 'c:shared', 'c:later', 'c:last', 'c:phone']
    const both = merge(phone, tablet)
    expect(both.solvedUnits).toEqual(all)
    expect(Object.keys(both.ideas!)).toEqual(all)
    expect(Object.keys(merge(both, tablet).ideas!)).toEqual(all)
    expect(Object.keys(merge(both, phone).ideas!)).toEqual(all)
  })

  it('go on with the course of the copy that was used last', () => {
    const at = (text: string) =>
      text
        .split(' ')
        .filter(Boolean)
        .map((item) => ({ course: item[0]!, lessons: Number(item.slice(1)) }))
    for (const [older, newer, homes, look] of [
      ['a5 b3', 'c4 d1', 'a5 b3 c4 d1', ''],
      ['a5 b9', 'b4 c3', 'a5 b9 c3', ''],
      ['a5 b4', 'b9', 'a5 b9', ''],
      // Two lessons are only a look, on the other device and on this one.
      ['a5 b2', 'c4', 'a5 c4', ''],
      ['a5 b3', 'c2', 'a5 b3', 'c2'],
      ['a5 b3', 'a2', 'a5 b3', 'a2'],
      ['b2', 'c2', 'c2', ''],
      ['', 'c2', 'c2', ''],
      ['a5', '', 'a5', ''],
    ] as const)
      for (const both of bothWays(
        { ideas: { x: idea(2) }, homes: at(older), look: { course: 'x', lessons: 1 } },
        { ideas: { y: idea(1) }, homes: at(newer) },
      )) {
        expect(both.homes).toEqual(at(homes))
        expect(both.look).toEqual(at(look)[0])
      }
    const look = { course: 'c', lessons: 1 }
    const settled = { ideas: { x: idea(2) }, homes: at('a5') }
    for (const both of bothWays(settled, { ideas: { y: idea(1) }, homes: at('b3'), look }))
      expect(both).toMatchObject({ homes: at('a5 b3'), look })
    // On a new phone the learner has only opened the app before they came with their copy.
    for (const both of bothWays({ ...settled, look }, { used: now, ideas: {} }))
      expect(both).toMatchObject({ used: now, homes: at('a5'), look })
    // Nobody knows the course of a copy from an earlier version yet. The workspace finds it in the lessons.
    for (const both of bothWays({ ...settled, look }, { ideas: { y: idea(1) } })) {
      expect(both.homes).toBeUndefined()
      expect(both.look).toBeUndefined()
    }
  })
  it('bring an empty browser everything', () => {
    expect(merge({ solvedUnits: [], ideas: {}, targetLessonIds: [] }, phone)).toMatchObject(phone)
    expect(merge(phone, {})).toMatchObject(phone)
  })
  it('know the time of a copy from before lessons had dates', () => {
    const old = { lastActiveDate: '2026-06-01', selectedModules: ['old'], solvedUnits: ['old:one'] }
    expect(merge(old, phone)).toMatchObject({
      selectedModules: ['cs'],
      solvedUnits: ['old:one', 'cs:one', 'cs:two'],
      lastActiveDate: '2026-06-01',
    })
    expect(merge({ ...old, lastActiveDate: '2026-06-20' }, phone).selectedModules).toEqual(['old'])
  })
})

it('counts a skill as known if one copy knows it, with the dates of the later one', () => {
  const [a, b]: Copy[] = [
    { skillProgress: { sum: skill('mastered', 9), half: skill('learning', 1) } },
    { skillProgress: { sum: skill('learning', 2), third: skill('mastered', 3) } },
  ]
  for (const both of bothWays(a!, b!))
    expect(both.skillProgress).toEqual({
      sum: { ...skill('learning', 2), state: 'mastered', masteryCount: 1 },
      half: skill('learning', 1),
      third: skill('mastered', 3),
    })
})

it('counts a day of both copies only once, also if one comes from an earlier version', () => {
  const phone = { days: { '2026-01-01': 10, '2026-02-01': 1 } }
  const dailyActivity = {
    '2026-01-10': { cards: 0, answers: 3 },
    '2026-01-11': { cards: 1, answers: 0 },
  }
  for (const both of bothWays(phone, { dailyActivity })) {
    expect(both.days).toEqual({ '2026-01-01': 11, '2026-02-01': 1 })
    expect(both.dailyActivity).toBeUndefined()
  }
})

describe('a topic that one copy takes as known', () => {
  const skipped: Copy = {
    ideas: { 'cs:one': assumed(now), 'base:sum': assumed(now) },
    solvedUnits: ['cs:one'],
    skillProgress: { sum: skill('mastered', 0) },
  }
  it('stays known if both do', () => {
    expect(merge(skipped, structuredClone(skipped))).toMatchObject(skipped)
  })
  it('has the date of the other copy if the learner has shown something there', () => {
    const both = merge(skipped, { ideas: { 'cs:one': idea(9) }, solvedUnits: ['cs:one'] })
    expect(both.ideas!['cs:one']).toEqual(idea(9))
    expect(both.ideas!['base:sum']).toEqual(assumed(now))
  })
  it('is open again if the learner has begun it on the other device', () => {
    const later = { 'cs:two': idea(-1) }
    for (const ideas of [{}, later])
      for (const both of bothWays(skipped, { solvedUnits: ['cs:one/first'], ideas })) {
        expect(both.solvedUnits).toEqual(['cs:one/first'])
        expect(both.ideas).toEqual({ 'base:sum': assumed(now), ...ideas })
      }
  })
  it('keeps the date of a topic that they have learned here and only begun there', () => {
    const learned = { ideas: { 'cs:one': idea(4) }, solvedUnits: ['cs:one'] }
    const begun = { ideas: { 'cs:one/first': idea(2) }, solvedUnits: ['cs:one/first'] }
    for (const both of bothWays(learned, begun))
      expect(both.ideas).toEqual({ 'cs:one': idea(4), 'cs:one/first': idea(2) })
  })
  it('is open again if they have missed it there', () => {
    const both = merge({ first: ['base:sum'], solvedUnits: [] }, skipped)
    expect(both.ideas).toEqual({ 'cs:one': assumed(now) })
    expect(both.skillProgress).toEqual({})
    expect(both.first).toEqual(['base:sum'])
  })
  it('is open again after two misses there, although they had solved a problem here', () => {
    const known = { gap: 7, skipped: true } as const
    const here: Copy = { ideas: { 'cs:one': idea(8, known), a: idea(8) }, solvedUnits: ['cs:one'] }
    const missed = (daysAgo: number): Copy => ({
      ideas: { a: idea(daysAgo) },
      first: ['cs:one'],
      solvedUnits: [],
    })
    for (const both of bothWays(here, missed(2))) {
      expect(Object.keys(both.ideas!)).toEqual(['a'])
      expect(both.solvedUnits).toEqual([])
      expect(both.first).toEqual(['cs:one'])
    }
    // The learner has used this device since then, but they have not looked at this topic again.
    for (const both of bothWays({ ...here, ideas: { ...here.ideas, b: idea(0) } }, missed(2)))
      expect(Object.keys(both.ideas!)).toEqual(['a', 'b'])
    // Here the right answer came later, or they have gone through the topic, or the other device knows nothing about it.
    const learned = { ...here, ideas: { 'cs:one': idea(8), a: idea(8) } }
    const others: [Copy, Copy][] = [
      [here, missed(9)],
      [learned, missed(2)],
      [here, { ...missed(2), first: ['cs:two'] }],
      [here, { ...missed(2), ideas: { 'cs:one': idea(2) } }],
    ]
    for (const [a, b] of others)
      for (const both of bothWays(a, b)) {
        expect(both.ideas).toHaveProperty('cs:one')
        expect(both.solvedUnits).toEqual(['cs:one'])
        expect(both.first).not.toContain('cs:one')
      }
  })
  it('counts as learned once the learner has gone through it on one device', () => {
    const known = idea(8, { skipped: true })
    expect(merge({ ideas: { a: known } }, { ideas: { a: idea(9) } }).ideas).toEqual({ a: idea(8) })
    const twice = merge({ ideas: { a: known } }, { ideas: { a: { ...known, asked: 5 } } })
    expect(twice.ideas).toEqual({ a: { ...known, asked: 5 } })
  })
})

it('keeps the later date of a card from the time before lessons had dates', () => {
  const card = (last: number, dueAt: number) => ({
    streak: 1,
    dueAt,
    memory: {
      last_review: last,
      stability: 1,
      difficulty: 5,
      elapsed_days: 0,
      scheduled_days: 1,
      learning_steps: 0,
      reps: 1,
      lapses: 0,
      state: 2 as const,
    },
  })
  const [early, late] = [card(1, 90), card(2, 5)]
  expect(mergeCards({ a: early, b: late }, { a: late, b: early, c: early })).toEqual({
    a: late,
    b: late,
    c: early,
  })
  expect(mergeCards({ a: { streak: 0, dueAt: 7 } }, { a: { streak: 0, dueAt: 3 } })).toEqual({
    a: { streak: 0, dueAt: 7 },
  })
})
