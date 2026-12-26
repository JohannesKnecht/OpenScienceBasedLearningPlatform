// @vitest-environment node
import { createMemoryHistory } from 'vue-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { curriculum } from '../../content'
import { createLearningRouter } from '../../router'
import { abilitiesOf, abilityOf, canOf } from '../abilities'
import { definitionCards, degreeCards } from '../flashcardEngine'
import type { LearningProgress } from '../learningEngine'
import { assumed, morning, type Idea } from '../memory'
import { lessonPage, lookAgain, practiceOf, practicePage, questionOf, wayBack } from '../round'
import { createLearningWorkspace } from '../workspace'
import { dividedCurriculum } from './smallFixture'

const start = new Date(2026, 8, 7, 18).getTime()
const DAY = 86_400_000
beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(start)
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const { document, add } = dividedCurriculum()
add()
const cards = [...definitionCards(document.lessons), ...degreeCards(document.degreeModules ?? [])]
function open(state: Partial<LearningProgress> = {}) {
  return createLearningWorkspace({
    curriculum: document,
    learning: { load: () => state, save: () => {} },
    flashcards: { cards },
  })
}
const topic = 'cs-structures:contract'
const [alpha, beta] = [topic + '/alpha', topic + '/beta']
const idea = (more: Partial<Idea> = {}): Idea => ({
  gap: 4,
  due: morning(start, 2),
  last: start - 2 * DAY,
  asked: 1,
  ...more,
})

describe('the list of what the learner can do', () => {
  it('starts with the latest lesson and holds a finished topic only once', () => {
    const keys = ['cs-structures:stack', alpha, beta, topic, 'cs-structures:growth']
    const w = open({
      solvedUnits: keys,
      ideas: Object.fromEntries(keys.map((key) => [key, idea()])),
    })
    expect(abilitiesOf(w)).toEqual(['cs-structures:growth', topic, 'cs-structures:stack'])
    // Somebody who opens the topic again still has its small lessons.
    const again = open({
      solvedUnits: ['cs-structures:stack', alpha, beta],
      ideas: Object.fromEntries(keys.slice(0, 3).map((key) => [key, idea()])),
    })
    expect(abilitiesOf(again)).toEqual([beta, alpha, 'cs-structures:stack'])
  })

  it('keeps small lessons of a topic that the search for a place has taken as known', () => {
    const w = open({
      solvedUnits: [alpha, topic],
      ideas: { [alpha]: idea(), [topic]: assumed(start) },
    })
    expect(w.progress.isUnitSolved(topic)).toBe(true)
    expect(abilitiesOf(w)).toEqual([alpha])
    // One question about the topic has shown since then that the learner knows it.
    w.progress.progressState.ideas![topic] = idea({ skipped: true })
    expect(abilitiesOf(w)).toEqual([topic])
  })

  it('names nothing that the learner has only skipped or that no longer exists', () => {
    const w = open({
      solvedUnits: ['cs-structures:stack', 'cs-structures:growth'],
      ideas: {
        'cs-structures:stack': assumed(start),
        'cs-structures:growth': idea({ skipped: true }),
        'cs-structures:gone': idea(),
        'gone:lesson': idea(),
        'module:cs-structures': idea(),
      },
    })
    // One question has shown that the learner knows the second topic.
    expect(abilitiesOf(w)).toEqual(['module:cs-structures', 'cs-structures:growth'])
    expect(abilitiesOf(open())).toEqual([])
  })

  it('says what somebody can do, and where an older lesson belongs', () => {
    const w = open({ solvedUnits: [alpha], ideas: { [alpha]: idea() } })
    const row = w.catalog.getRow(topic)!
    const title = w.catalog.curriculum.degreeModules!.find((m) => m.id === 'cs-structures')!.title
    expect(abilityOf(w, alpha)).toEqual({ key: alpha, text: 'Use alpha', from: row.title })
    expect(abilityOf(w, topic)).toEqual({ key: topic, text: 'Use both', from: row.title })
    const older = w.catalog.getRow('cs-structures:stack')!
    expect(abilityOf(w, 'cs-structures:stack')).toMatchObject({ text: older.title, from: title })
    expect(abilityOf(w, 'module:cs-structures').from).toBe(title)
    expect([
      canOf({ can: 'Count.' }),
      canOf({ can: 'Count' }),
      canOf({}),
      canOf(undefined),
    ]).toEqual(['Count', 'Count', undefined, undefined])
  })
})

describe('questions for somebody who tries a thing again', () => {
  const tasksOf = (key: string, w = open()) =>
    practiceOf(w, key).map(({ key, question }) =>
      question.kind === 'problem' ? [key, question.problem.task] : [key, question.kind],
    )

  it('begin with the larger problems of a topic and end with those of its small lessons', () => {
    const list = tasksOf(topic)
    const places = list.map(([key]) => key)
    const large = places.filter((key) => key === topic).length
    expect(large).toBeGreaterThan(0)
    expect(places.slice(0, large)).toEqual(Array.from({ length: large }, () => topic))
    expect(new Set(places.slice(large))).toEqual(new Set([alpha, beta]))
    // Nothing comes twice.
    expect(new Set(list.map(String)).size).toBe(list.length)
  })

  it('come in another order each time', () => {
    const w = open()
    let place = 0
    const random = vi.spyOn(Math, 'random').mockImplementation(() => (place += 0.01))
    const first = practiceOf(w, topic)
    random.mockImplementation(() => (place -= 0.01))
    const second = practiceOf(w, topic)
    expect(first).not.toEqual(second)
    expect(new Set(first.map((row) => row.question))).toEqual(
      new Set(second.map((row) => row.question)),
    )
  })

  it('keep the one for the end that the app would ask next', () => {
    const nexts = [2, 3].map((asked) => {
      const w = open({ solvedUnits: [alpha], ideas: { [alpha]: idea({ asked }) } })
      const problems = practiceOf(w, alpha).filter(({ question }) => question.kind === 'problem')
      const next = questionOf(w, { key: alpha, kind: 'ask' })!
      expect(problems.length).toBeGreaterThan(1)
      return { next, last: problems[problems.length - 1]!.question }
    })
    const [problem] = nexts.filter(({ next }) => next.kind === 'problem')
    expect(problem!.last).toEqual(problem!.next)
  })

  it('keep it for the end also if an older lesson checks its skill with questions of its own', () => {
    const key = 'computer-science:input-output'
    const w = open({ ideas: { [key]: idea({ asked: 0 }) } })
    const count = practiceOf(w, key).filter(({ question }) => question.kind === 'check').length
    expect(count).toBeGreaterThan(1)
    const next = questionOf(w, { key, kind: 'ask' })
    expect(next?.kind).toBe('check')
    for (let n = 0; n < 20; n++) {
      const checks = practiceOf(w, key).filter(({ question }) => question.kind === 'check')
      expect(checks[count - 1]!.question).toEqual(next)
    }
  })

  it('have names, so that a page can go on in the same order', () => {
    const w = open()
    const [first, second] = [practiceOf(w, topic), practiceOf(w, topic)]
    const names = (list: typeof first) => list.map((row) => row.id)
    expect(new Set(names(first)).size).toBe(first.length)
    expect(names(second).sort()).toEqual(names(first).sort())
    for (const { id, question } of second)
      expect(first.find((row) => row.id === id)!.question).toEqual(question)
  })

  it('are cards only for a lesson with hardly any problem', () => {
    const w = open()
    const few = curriculum
      .degreeModules!.flatMap((course) =>
        (course.units ?? []).map((unit) => course.id + ':' + unit.id),
      )
      .slice(0, 400)
      .map((key) => practiceOf(w, key).map(({ question }) => question.kind))
    for (const list of few) {
      const problems = list.filter((kind) => kind !== 'card').length
      expect(list.includes('card')).toBe(problems < 3)
      // Every published lesson has something to try.
      expect(list.length).toBeGreaterThan(1)
    }
  })

  it('exist for a base lesson and for the final problems of a course', () => {
    expect(tasksOf('computer-science:input-output').length).toBeGreaterThan(0)
    expect(tasksOf('module:cs-structures').length).toBeGreaterThan(0)
    expect(tasksOf('cs-structures:gone')).toEqual([])
  })

  it('have a page of their own, and a lesson knows the way back to them', () => {
    expect(practicePage(alpha)).toEqual({
      name: 'again',
      params: { course: 'cs-structures', row: 'contract', step: 'alpha' },
    })
    expect(practicePage('module:cs-structures').params).toEqual({
      course: 'module',
      row: 'cs-structures',
      step: '',
    })
    const w = open()
    // A small lesson, the end of its topic, an older lesson, a base lesson and the last problem of a course.
    const router = createLearningRouter(createMemoryHistory())
    const older = ['cs-structures:invariant', 'computer-science:input-output']
    for (const key of [alpha, topic, ...older, 'module:cs-structures']) {
      const page = (from?: 'again') => router.resolve(lookAgain(w, key, from))
      expect(wayBack(page('again'))).toEqual({ to: practicePage(key), says: 'Go on practising' })
      expect(wayBack(page())).toEqual({ to: { name: 'round' }, says: 'Go on with the round' })
    }
    expect(wayBack(router.resolve(lessonPage(w, alpha)))).toBeUndefined()
    expect(wayBack(router.resolve('/play/cs-structures/contract?from=other'))).toBeUndefined()
  })
})

describe('an answer that the learner has asked for', () => {
  const learner = (more: Partial<Idea> = {}, state: Partial<LearningProgress> = {}) =>
    open({ solvedUnits: [alpha], ideas: { [alpha]: idea(more) }, ...state })
  const ideaIn = (w: ReturnType<typeof open>) => w.progress.progressState.ideas![alpha]!

  it('changes no date before the time if it is right, but it is a day with learning', () => {
    const w = learner()
    w.rounds.practise(alpha, true)
    expect(ideaIn(w)).toEqual(idea())
    expect(w.progress.progressState.days).toEqual({ '2026-09-07': 1 })
    expect(w.progress.progressState.tries).toBeUndefined()
  })

  it('brings the next question tomorrow if it is wrong, and a second miss changes nothing', () => {
    const w = learner({ gap: 30, due: morning(start, 25) })
    w.rounds.practise(alpha, false)
    const missed = ideaIn(w)
    expect(missed).toMatchObject({
      due: morning(start, 1),
      last: start,
      misses: 1,
      lost: 1,
    })
    expect(w.progress.progressState.tries).toBe('0')
    w.rounds.practise(alpha, false)
    w.rounds.practise(alpha, true)
    expect(ideaIn(w)).toEqual(missed)
  })

  it('counts like in a round if the date has come', () => {
    const w = learner({ due: start - DAY })
    const inRound = learner({ due: start - DAY })
    inRound.rounds.open()
    inRound.rounds.answer(true)
    w.rounds.practise(alpha, true)
    expect(ideaIn(w)).toEqual(ideaIn(inRound))
    expect(ideaIn(w).due).toBeGreaterThan(start + 5 * DAY)
    expect(w.progress.progressState.tries).toBe('1')
  })

  it('changes nothing if the next question comes tomorrow anyway', () => {
    const today = { gap: 1, due: morning(start, 1), last: start - 60_000, asked: 0 }
    const w = learner(today)
    w.rounds.practise(alpha, false)
    expect(ideaIn(w)).toEqual(today)
  })

  it('brings the next question tomorrow, although an earlier answer of today was right', () => {
    const w = learner({ due: start - DAY })
    w.rounds.practise(alpha, true)
    expect(ideaIn(w).due).toBeGreaterThan(start + 5 * DAY)
    w.rounds.practise(alpha, false)
    expect(ideaIn(w)).toMatchObject({ due: morning(start, 1), misses: 1, lost: 1 })
    expect(w.progress.progressState.tries).toBe('10')
  })

  it('leaves an idea its rest after the third miss in a row, whatever follows', () => {
    const w = learner({ due: start - DAY, misses: 2, lost: 2 })
    expect(w.rounds.practise(alpha, false)).toBe('rest')
    const rest = ideaIn(w)
    expect(rest.due).toBe(morning(start, 14))
    // The learner tries another question at once and one more some days later.
    vi.setSystemTime(start + 60_000)
    expect(w.rounds.practise(alpha, false)).toBeUndefined()
    vi.setSystemTime(start + 5 * DAY)
    expect(w.rounds.practise(alpha, false)).toBeUndefined()
    expect(ideaIn(w)).toEqual(rest)
    // After the rest an answer counts again.
    vi.setSystemTime(start + 14 * DAY)
    expect(w.rounds.practise(alpha, false)).toBe('tomorrow')
    expect(ideaIn(w)).toMatchObject({ due: morning(start, 15), misses: 1 })
  })

  it('says what follows a miss', () => {
    const w = learner({ due: start - DAY })
    expect(w.rounds.practise(alpha, true)).toBeUndefined()
    expect(w.rounds.practise(alpha, false)).toBe('tomorrow')
    vi.setSystemTime(start + DAY)
    // The second miss on another day brings the lesson back.
    expect(w.rounds.practise(alpha, false)).toBe('again')
    // An older lesson takes too long for that.
    const older = 'cs-structures:invariant'
    const other = open({ ideas: { [older]: idea({ due: start - DAY, misses: 1 }) } })
    expect(other.rounds.practise(older, false)).toBe('tomorrow')
  })

  it('takes a miss back if the learner meant the same with another word', () => {
    const w = learner({}, { tries: '1101' })
    w.rounds.practise(alpha, false)
    expect(ideaIn(w).misses).toBe(1)
    w.rounds.takeBack()
    w.rounds.practise(alpha, true)
    expect(ideaIn(w)).toEqual(idea())
    expect(w.progress.progressState.tries).toBe('1101')
  })

  it('leaves the round of today, which does not ask the same again', () => {
    const due = { due: start - DAY }
    const keys = [alpha, 'computer-science:program/alpha', 'computer-science:program/beta']
    const w = open({
      selectedModules: ['cs-structures'],
      solvedUnits: keys,
      ideas: Object.fromEntries(keys.map((key) => [key, idea(due)])),
    })
    const first = w.rounds.open()!
    expect(w.rounds.ahead().questions).toBe(3)
    vi.setSystemTime(start + 60_000)
    w.rounds.practise(first.key, true)
    expect(w.rounds.ahead().questions).toBe(2)
    expect(w.rounds.step()!.key).not.toBe(first.key)
    const second = w.rounds.open()!
    expect(second).toEqual(w.rounds.step())
    expect(w.rounds.share()).toBe(0)
    const answered = w.progress.progressState.ideas![first.key]!

    // A page of another tab still shows the first question. Its answer belongs to no other one.
    const { at, done } = w.rounds.current()!
    expect(w.rounds.answer(false, { key: first.key, at, done })).toBeUndefined()
    expect(w.progress.progressState.ideas![first.key]).toEqual({
      ...answered,
      asked: answered.asked + 1,
    })
    expect(w.rounds.step()).toEqual(second)
    w.rounds.answer(true, { key: second.key, at, done })
    expect(w.rounds.current()!.done).toBe(1)
    expect(w.rounds.step()!.key).not.toBe(second.key)
    // A question that the round has asked stays a part of it.
    expect(w.rounds.result()).toMatchObject({ asked: 1, right: 1 })
  })

  it('finishes the round of today if nothing else is left', () => {
    const keys = [alpha]
    const w = open({ solvedUnits: keys, ideas: { [alpha]: idea({ due: start - DAY }) } })
    w.progress.keepRound({ at: start, count: 1, steps: [{ key: alpha, kind: 'ask' }], done: 0 })
    vi.setSystemTime(start + 60_000)
    w.rounds.practise(alpha, false)
    expect(w.rounds.step()).toBeUndefined()
    expect(w.rounds.open()).toBeUndefined()
    // More is possible, as after every round.
    w.rounds.begin()
    expect(w.rounds.step()?.kind).toBe('lesson')
  })
})
