// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { curriculum } from '../../content'
import type { CurriculumDocument } from '../../content/model'
import { definitionCards, degreeCards } from '../flashcardEngine'
import { flashcards } from '../flashcards'
import { courseOf, neededFor } from '../goals'
import type { LearningProgress } from '../learningEngine'
import { morning, rules, type Idea } from '../memory'
import {
  canFindPlace,
  daysToQuestion,
  learnersCourses,
  learnersTexts,
  lessonPage,
  nextLesson,
  planRound,
  questionOf,
  questionsOf,
  startAfter,
  topicsAhead,
} from '../round'
import { lessonsLearned } from '../smallLessons'
import { createLearningWorkspace } from '../workspace'
import { dividedCurriculum } from './smallFixture'

const start = new Date(2026, 8, 7, 18).getTime()
const DAY = 86_400_000
const day = (n: number) => vi.setSystemTime(start + n * DAY)
beforeEach(() => {
  vi.useFakeTimers()
  day(0)
})
afterEach(() => vi.useRealTimers())

function create(document: CurriculumDocument, state: Partial<LearningProgress> | null = null) {
  let saved = state
  const cards =
    document === curriculum
      ? flashcards
      : [...definitionCards(document.lessons), ...degreeCards(document.degreeModules ?? [])]
  const open = () =>
    createLearningWorkspace({
      curriculum: document,
      learning: {
        load: () => saved,
        save: (snapshot) => {
          saved = structuredClone(snapshot)
        },
      },
      flashcards: { cards },
    })
  return { w: open(), reload: open }
}
function divided(state: Partial<LearningProgress> | null = null) {
  const { document, add } = dividedCurriculum()
  add()
  return create(document, state)
}
type Workspace = ReturnType<typeof create>['w']
const module = (id: string) => curriculum.degreeModules!.find((row) => row.id === id)
const published = (state: Partial<LearningProgress> | null = null) => create(curriculum, state).w

function pass(w: Workspace, id: string, passed = true) {
  const bank = w.catalog.getAssessment(w.catalog.getLesson(id)!.assessmentId)!
  const items = bank.items.slice(0, bank.passRule.minCorrect)
  w.progress.completeAssessment(bank.id, {
    passed,
    correctCount: passed ? items.length : 0,
    totalCount: items.length,
    itemResults: items.map(({ id, skillId }) => ({ itemId: id, skillId, correct: passed })),
  })
}
const kinds = (w: Workspace) =>
  w.progress.progressState.round!.steps.map((step) => step.kind + ' ' + step.key)
const idea = (more: Partial<Idea> = {}): Idea => ({
  gap: 4,
  due: start - DAY,
  last: start - 5 * DAY,
  asked: 1,
  ...more,
})
const alpha = 'cs-structures:contract/alpha'
const beta = 'cs-structures:contract/beta'
const topic = 'cs-structures:contract'

describe('a round', () => {
  it('is a new lesson alone on the first day and starts with one question on the next', () => {
    const { w } = divided()
    w.progress.toggleModule('cs-structures')
    expect(w.rounds.open()).toEqual({ key: alpha, kind: 'lesson' })
    w.progress.solveUnit('cs-structures', 'contract/alpha')
    w.rounds.taught(alpha)
    expect(w.rounds.step()).toBeUndefined()
    expect(w.rounds.share()).toBe(1)
    expect(w.rounds.result()).toMatchObject({ asked: 0, lesson: alpha })
    // Another round on the same day has nothing to repeat yet.
    w.rounds.begin()
    expect(kinds(w)).toEqual(['lesson ' + beta])
    expect(w.rounds.current()!.count).toBe(2)

    day(1)
    expect(w.rounds.current()).toBeUndefined()
    expect(w.rounds.open()).toEqual({ key: alpha, kind: 'ask' })
    expect(kinds(w)).toEqual(['ask ' + alpha, 'lesson ' + beta])
    expect(w.rounds.current()!.count).toBe(1)
  })

  it('asks something else on each date and waits twice as long after each right answer', () => {
    const { w } = divided()
    w.progress.solveUnit('cs-structures', 'contract/alpha')
    const questions = questionsOf(w, alpha)
    expect(questions.map((row) => row.kind)).toEqual(['problem', 'card', 'problem', 'card'])
    const seen = new Set<unknown>()
    let date = 0
    for (const gap of [1, 2, 4]) {
      date += gap
      day(date)
      expect(w.rounds.open()).toEqual({ key: alpha, kind: 'ask' })
      seen.add(questions[w.progress.progressState.ideas![alpha]!.asked])
      w.rounds.answer(true)
    }
    expect(seen.size).toBe(3)
    expect(w.progress.progressState.ideas![alpha]!.due).toBe(morning(Date.now(), 8))
    expect(w.progress.progressState.tries).toBe('111')
  })

  /** Lessons that wait for a question. */
  function waiting(size: number, more: (n: number) => Partial<Idea> = () => ({})) {
    const units = curriculum.degreeModules!.flatMap((course) =>
      (course.units ?? []).map((unit) => course.id + ':' + unit.id),
    )
    const keys = units.slice(0, size)
    const ideas = Object.fromEntries(keys.map((key, n) => [key, idea(more(n))]))
    return { solvedUnits: keys, ideas }
  }
  const plan = (state: Partial<LearningProgress>) => {
    const round = planRound(published(state), start)
    const lessons = round.steps.filter((step) => step.kind === 'lesson').length
    return { questions: round.steps.length - lessons, lessons, dry: round.dry }
  }

  it('brings something new only while few questions wait, and stays small', () => {
    expect(plan(waiting(2))).toEqual({ questions: 2, lessons: 1 })
    expect(plan(waiting(5))).toEqual({ questions: 5, lessons: 1 })
    expect(plan(waiting(6))).toEqual({ questions: 6, lessons: 0, dry: 1 })
    expect(plan(waiting(200))).toEqual({ questions: 8, lessons: 0, dry: 1 })
  })

  it('brings something new after three rounds of practice, unless many answers were wrong', () => {
    const round = { at: start - DAY, count: 1, steps: [], done: 0 }
    const after = (dry: number, tries: string) =>
      plan({ ...waiting(40), round: { ...round, dry }, tries })
    expect(after(2, '1'.repeat(40))).toEqual({ questions: 8, lessons: 0, dry: 3 })
    expect(after(3, '1'.repeat(40))).toEqual({ questions: 5, lessons: 1 })
    expect(after(3, '1110'.repeat(10))).toEqual({ questions: 8, lessons: 0, dry: 4 })
    // Nobody waits longer than this, however many answers were wrong.
    expect(after(rules.patience, '0'.repeat(40))).toEqual({ questions: 5, lessons: 1 })
  })

  it('asks about young memories first and puts the hardest question last', () => {
    const state = waiting(40, (n) => ({ gap: n % 10 ? 30 : 2, misses: n === 10 ? 1 : 0 }))
    const steps = planRound(published(state), start).steps.map((step) => state.ideas[step.key]!)
    expect(steps.slice(0, 4).map((step) => step.gap)).toEqual([2, 2, 2, 30])
    const last = steps[steps.length - 1]!
    expect(last).toMatchObject({ gap: 2, misses: 1 })
  })

  it('asks a missed question in another form two steps later and changes its date only once', () => {
    const keys = [alpha, 'computer-science:program/alpha', 'computer-science:program/beta']
    const { w } = divided({
      selectedModules: ['cs-structures'],
      solvedUnits: keys,
      ideas: Object.fromEntries(keys.map((key, n) => [key, idea({ due: start - (9 - n) * DAY })])),
    })
    const first = w.rounds.open()!
    const before = w.progress.progressState.ideas![first.key]!
    expect(w.rounds.share()).toBe(0)
    w.rounds.answer(false)
    expect(kinds(w).map((name) => name.split(' ')[0])).toEqual([
      'ask',
      'ask',
      'ask',
      'repeat',
      'lesson',
    ])
    const missed = w.progress.progressState.ideas![first.key]!
    expect(missed).toMatchObject({ gap: 1, misses: 1, lost: 1, due: morning(start, 1) })
    expect(missed.asked).toBe(before.asked + 1)
    // The end does not move away after a miss.
    expect(w.rounds.share()).toBe(1 / 4)
    w.rounds.answer(true)
    w.rounds.answer(true)
    expect(w.rounds.step()).toEqual({ key: first.key, kind: 'repeat' })
    expect(w.rounds.share()).toBe(3 / 4)
    w.rounds.answer(false)
    expect(w.rounds.current()!.steps).toHaveLength(5)
    expect(w.progress.progressState.ideas![first.key]).toEqual({
      ...missed,
      asked: missed.asked + 1,
    })
    expect(w.progress.progressState.tries).toBe('011')
  })

  it('fills its bar only at the end', () => {
    const { w } = divided({
      selectedModules: ['cs-structures'],
      solvedUnits: [alpha],
      ideas: { [alpha]: idea() },
    })
    w.rounds.open()
    w.rounds.answer(false)
    expect(w.rounds.share(1)).toBeLessThan(1)
    w.progress.solveUnit('cs-structures', 'contract/beta')
    w.rounds.taught(beta)
    // The second try still waits.
    expect(w.rounds.step()?.kind).toBe('repeat')
    expect(w.rounds.share()).toBeGreaterThan(1 / 2)
    expect(w.rounds.share()).toBeLessThan(1)
    w.rounds.answer(true)
    expect(w.rounds.share()).toBe(1)
  })

  it.each([
    ['a question', 0],
    ['the second miss in a row', 1],
  ])('takes a miss back if the learner meant the same with another word, for %s', (_, misses) => {
    const keys = [alpha, 'computer-science:program/alpha', 'computer-science:program/beta']
    const state = {
      selectedModules: ['cs-structures'],
      solvedUnits: keys,
      ideas: Object.fromEntries(keys.map((key) => [key, idea({ misses })])),
      tries: '1101',
    }
    const { w } = divided(state)
    const { w: other } = divided(state)
    const shown = { ...w.rounds.open()!, at: start, done: 0 }
    other.rounds.open()
    w.rounds.answer(false, shown)
    w.rounds.takeBack()
    expect(w.rounds.answer(true, shown)).toBeUndefined()
    other.rounds.answer(true)
    // Both tries were work of this day. Everything else is as after one right answer.
    const { dailyActivity } = w.progress.progressState
    expect(w.progress.progressState).toEqual({ ...other.progress.progressState, dailyActivity })
  })

  it('takes a miss back also if another tab went on in the meantime', () => {
    const keys = [alpha, 'computer-science:program/alpha', 'computer-science:program/beta']
    const { w } = divided({
      selectedModules: ['cs-structures'],
      solvedUnits: keys,
      ideas: Object.fromEntries(keys.map((key) => [key, idea()])),
    })
    const shown = { ...w.rounds.open()!, at: start, done: 0 }
    w.rounds.answer(false, shown)
    const next = { ...w.rounds.step()!, at: start, done: 1 }
    const copy = (from: Workspace) => JSON.parse(JSON.stringify(from.progress.progressState))
    const { w: tab } = divided(copy(w))
    tab.rounds.answer(true, next)
    Object.assign(w.progress.progressState, copy(tab))
    w.rounds.takeBack()
    w.rounds.answer(true, shown)
    // The round stays where the other tab has left it.
    expect(w.rounds.current()!.done).toBe(2)
    const known = w.progress.progressState.ideas![shown.key]!
    expect(known).toMatchObject({ gap: 10, asked: 2 })
    expect(known.misses).toBeUndefined()
  })

  it('goes on after a reload and gives way to a new one the next day', () => {
    const { w, reload } = divided({
      selectedModules: ['cs-structures'],
      solvedUnits: [alpha],
      ideas: { [alpha]: idea() },
    })
    w.rounds.open()
    w.rounds.answer(true)
    const again = reload()
    expect(again.rounds.step()).toEqual({ key: beta, kind: 'lesson' })
    expect(again.rounds.share()).toBe(1 / 2)
    vi.setSystemTime(morning(start, 1) - 1)
    expect(reload().rounds.current()).toBeDefined()
    vi.setSystemTime(morning(start, 1))
    expect(reload().rounds.current()).toBeUndefined()
  })

  it('leaves out a lesson that the learner solved outside of the round', () => {
    const { w } = divided({ selectedModules: ['cs-structures'] })
    expect(w.rounds.open()).toEqual({ key: alpha, kind: 'lesson' })
    w.progress.solveUnit('cs-structures', 'contract/alpha')
    expect(w.rounds.ahead().lesson).toBe(beta)
    expect(w.rounds.open()).toEqual({ key: beta, kind: 'lesson' })
    expect(w.rounds.current()!.count).toBe(1)
  })

  it('teaches the subject that the learner has just chosen, also in an open round', () => {
    const w = published()
    w.rounds.begin()
    expect(kinds(w)).toEqual(['lesson computer-science:program'])
    w.progress.toggleModule('ee-two-port')
    expect(w.rounds.ahead()).toMatchObject({ again: false })
    expect(w.rounds.ahead().lesson).not.toBe('computer-science:program')
    const step = w.rounds.open()!
    expect(step.key).toBe(w.rounds.ahead().lesson)
    expect(w.rounds.open()).toEqual(step)
    // A lesson that has to come again stays, whatever the learner has chosen.
    const { w: other } = divided({ ideas: { [alpha]: idea({ again: true, due: start + DAY }) } })
    other.rounds.begin()
    expect(other.rounds.ahead()).toMatchObject({ lesson: alpha, again: true })
    other.progress.toggleModule('ee-two-port')
    expect(other.rounds.open()).toEqual({ key: alpha, kind: 'lesson' })
  })
  it('forgets lessons that no longer exist', () => {
    const step = { key: 'cs-structures:gone/alpha', kind: 'lesson' as const }
    const { w } = divided({
      selectedModules: ['cs-structures'],
      ideas: { 'cs-structures:gone': idea(), [step.key]: idea() },
      round: { at: start, count: 1, steps: [step], done: 0 },
    })
    expect(w.rounds.current()).toBeUndefined()
    expect(w.rounds.open()).toEqual({ key: alpha, kind: 'lesson' })
    // The topic is still there, but a new version of the course has taken out one of its small lessons.
    const taken = 'cs-structures:contract/taken-out'
    const { w: other } = divided({
      selectedModules: ['cs-structures'],
      ideas: { [taken]: idea({ again: true }) },
      round: { at: start, count: 1, steps: [{ key: taken, kind: 'lesson' }], done: 0 },
    })
    expect(other.rounds.open()).toEqual({ key: alpha, kind: 'lesson' })
    expect(kinds(other)).toEqual(['lesson ' + alpha])
  })

  it('counts an answer once and for the right question, also overnight and with two tabs', () => {
    const keys = [alpha, 'computer-science:program/alpha']
    const { w } = divided({
      selectedModules: ['cs-structures'],
      solvedUnits: keys,
      ideas: Object.fromEntries(keys.map((key, n) => [key, idea({ due: start - (9 - n) * DAY })])),
    })
    const first = w.rounds.open()!
    const { at, done } = w.rounds.current()!
    const shown = { key: first.key, at, done }
    const asked = (key: string) => w.progress.progressState.ideas![key]!.asked
    // Another tab has answered the question and shows the next one now.
    w.rounds.answer(true, { ...shown })
    const second = w.rounds.step()!
    expect(w.rounds.answer(false, shown)).toBeUndefined()
    expect(w.rounds.step()).toEqual(second)
    expect(asked(first.key)).toBe(3)
    expect(asked(second.key)).toBe(1)

    // The page of the second question stays open over night. The answer still counts, and then a new round begins. Nobody
    // promises another question in a round that is over.
    const open = { key: second.key, at, done: 1 }
    const share = w.rounds.share()
    expect(share).toBeGreaterThan(0)
    day(1)
    expect(w.rounds.share()).toBe(share)
    expect(w.rounds.answer(false, open)).toBeUndefined()
    expect(w.progress.progressState.ideas![second.key]).toMatchObject({ misses: 1, asked: 2 })
    expect(w.rounds.current()).toBeUndefined()
    expect(w.rounds.open()).toEqual({ key: beta, kind: 'lesson' })
  })

  it('counts only its own lesson and not one that another tab still showed', () => {
    const { w } = divided({ selectedModules: ['cs-structures'] })
    w.rounds.open()
    const step = w.rounds.step()
    w.progress.solveUnit('computer-science', 'program/alpha')
    w.rounds.taught('computer-science:program/alpha')
    expect(w.rounds.step()).toEqual(step)
    w.rounds.taught(alpha)
    expect(w.rounds.step()).toBeUndefined()
  })

  it.each([
    ['six rounds without anything new', { dry: rules.patience }, {}],
    ['a second miss on another lesson', {}, { again: true as const }],
  ])('keeps the lesson that it promised before the texts arrived, after %s', (_, more, miss) => {
    const { document, add } = dividedCurriculum()
    // Without its texts a topic knows only how many small lessons it has.
    const row = document
      .degreeModules!.find((course) => course.id === 'cs-structures')!
      .units!.find((unit) => unit.id === 'contract')!
    const titles = row.steps
    delete row.steps
    row.size = 3
    const hard = 'computer-science:program/alpha'
    const { w } = create(document, {
      selectedModules: ['cs-structures'],
      solvedUnits: [hard],
      ideas: { [hard]: idea({ misses: 2, due: start + DAY, ...miss }) },
      round: { at: start - DAY, count: 1, steps: [], done: 0, ...more },
    })
    if (!('dry' in more)) w.progress.progressState.ideas![hard]!.again = undefined
    w.rounds.begin()
    expect(kinds(w)).toEqual(['lesson ' + topic])
    row.steps = titles
    add()
    w.progress.progressState.ideas![hard]!.again = true
    expect(w.rounds.open()).toEqual({ key: alpha, kind: 'lesson' })
  })

  it('ignores a round that a wrong clock has put into the future', () => {
    const steps = [{ key: beta, kind: 'lesson' as const }]
    const { w } = divided({
      selectedModules: ['cs-structures'],
      solvedUnits: [alpha],
      ideas: { [alpha]: idea({ last: start + 700 * DAY, due: start + 701 * DAY }) },
      round: { at: start + 700 * DAY, count: 3, steps, done: 1 },
    })
    expect(w.rounds.current()).toBeUndefined()
    // The question comes today and not in two years.
    expect(w.rounds.open()).toEqual({ key: alpha, kind: 'ask' })
    expect(w.rounds.current()!.count).toBe(1)
  })

  it('knows at its end how many questions went well at once', () => {
    const keys = [alpha, 'computer-science:program/alpha', 'computer-science:program/beta']
    const { w, reload } = divided({
      selectedModules: ['cs-structures'],
      solvedUnits: keys,
      ideas: Object.fromEntries(keys.map((key) => [key, idea()])),
    })
    w.rounds.open()
    expect(w.rounds.result()).toMatchObject({ asked: 0, right: 0, repaired: 0 })
    for (const right of [true, false, true]) w.rounds.answer(right)
    w.progress.solveUnit('cs-structures', 'contract/beta')
    w.rounds.taught(beta)
    w.rounds.answer(true)
    // The repeat of the missed question is not a first try.
    const result = { asked: 3, right: 2, repaired: 1 }
    expect(w.rounds.result()).toMatchObject(result)
    expect(reload().rounds.result()).toMatchObject(result)
  })

  it('says after a missed repeat that the next question comes tomorrow', () => {
    const { w } = divided({
      selectedModules: ['cs-structures'],
      solvedUnits: [alpha],
      ideas: { [alpha]: idea() },
    })
    w.rounds.open()
    expect(w.rounds.answer(false)).toBe('soon')
    w.progress.solveUnit('cs-structures', 'contract/beta')
    w.rounds.taught(beta)
    expect(w.rounds.step()).toEqual({ key: alpha, kind: 'repeat' })
    expect(w.rounds.answer(false)).toBe('tomorrow')
    expect(w.rounds.result()).toMatchObject({ asked: 1, right: 0, repaired: 0 })
  })
})

describe('trouble with a lesson', () => {
  const twice = {
    selectedModules: ['cs-structures'],
    solvedUnits: [alpha],
    ideas: { [alpha]: idea({ gap: 1, misses: 1 }) },
  }
  it('brings it again before anything new after two misses', () => {
    const { w } = divided(twice)
    w.rounds.open()
    expect(w.rounds.answer(false)).toBe('again')
    expect(w.progress.progressState.ideas![alpha]).toMatchObject({ misses: 2, again: true })
    // This round still teaches what it has promised. Another question before the lesson would only bring another miss.
    expect(kinds(w)).toEqual(['ask ' + alpha, 'lesson ' + beta])

    day(1)
    expect(w.rounds.open()).toEqual({ key: alpha, kind: 'lesson' })
    expect(kinds(w)).toEqual(['lesson ' + alpha])
    w.progress.solveUnit('cs-structures', 'contract/alpha')
    expect(w.progress.progressState.ideas![alpha]).toEqual({
      gap: 1,
      due: morning(Date.now(), 1),
      last: Date.now(),
      asked: 2,
      misses: 2,
      lost: 1,
    })
    w.rounds.taught(alpha)
    // A lesson that came back is nothing new.
    expect(w.rounds.result().lesson).toBeUndefined()
    expect(w.rounds.ahead().lesson).toBe(beta)

    // One more miss, and it rests for two weeks.
    day(2)
    expect(w.rounds.open()).toEqual({ key: alpha, kind: 'ask' })
    expect(w.rounds.answer(false)).toBe('rest')
    expect(w.progress.progressState.ideas![alpha]!.due).toBe(morning(Date.now(), 14))
    expect(kinds(w)).toEqual(['ask ' + alpha, 'lesson ' + beta])
  })

  it('brings the lesson also while many other questions wait, and asks nothing about it before', () => {
    const units = curriculum.degreeModules!.find((row) => row.id === 'ee-two-port')!.units!
    const keys = units.slice(0, 8).map((unit) => 'ee-two-port:' + unit.id)
    const { w } = divided({
      solvedUnits: [alpha, ...keys],
      ideas: {
        ...Object.fromEntries(keys.map((key) => [key, idea()])),
        [alpha]: idea({ gap: 1, misses: 2, again: true }),
      },
    })
    w.rounds.begin()
    const steps = kinds(w)
    expect(steps).toHaveLength(6)
    expect(steps[5]).toBe('lesson ' + alpha)
    expect(steps).not.toContain('ask ' + alpha)
    // Nothing in this round is new.
    expect(w.rounds.current()!.dry).toBe(1)
  })

  it('lets something new go first after six rounds without it', () => {
    const state = {
      selectedModules: ['cs-structures'],
      solvedUnits: [alpha],
      ideas: { [alpha]: idea({ misses: 2, again: true }) },
    }
    const after = (dry: number) => {
      const round = { at: start - DAY, count: 1, steps: [], done: 0, dry }
      const { w } = divided({ ...state, round })
      w.rounds.begin()
      return [kinds(w), w.rounds.current()!.dry]
    }
    expect(after(rules.patience - 1)).toEqual([['lesson ' + alpha], rules.patience])
    // The hard lesson waits for one round, and nobody asks about it.
    expect(after(rules.patience)).toEqual([['lesson ' + beta], undefined])
  })

  it('asks on about a longer lesson that cannot come again, and the next lesson does not wait for it', () => {
    const old = 'cs-structures:invariant'
    const w = published({
      selectedModules: ['cs-structures'],
      solvedUnits: [topic, old],
      ideas: { [topic]: idea({ due: start + 9 * DAY }), [old]: idea({ gap: 1, misses: 1 }) },
    })
    const next = nextLesson(w)!
    w.rounds.open()
    expect(w.rounds.answer(false)).toBe('hard')
    expect(kinds(w)).toEqual(['ask ' + old, 'lesson ' + next, 'repeat ' + old])
    day(1)
    expect(w.rounds.ahead()).toMatchObject({ lesson: next, again: false, questions: 1 })
    expect(w.rounds.open()).toEqual({ key: old, kind: 'ask' })
    expect(w.rounds.answer(false)).toBe('rest')
  })

  it('never blocks the way for somebody who cannot remember some lessons at all', () => {
    const { w } = divided({ selectedModules: ['cs-structures'] })
    const hard = new Set([alpha, topic, 'cs-structures:invariant'])
    let dry = 0
    let longest = 0
    let lessons = 0
    for (let n = 0; n < 90; n++) {
      day(n)
      for (let round = 0; round < 2; round++) {
        w.rounds.begin()
        let fresh = false
        for (let step = w.rounds.open(); step; step = w.rounds.open()) {
          if (step.kind !== 'lesson') {
            w.rounds.answer(!hard.has(step.key))
            continue
          }
          fresh ||= !w.progress.progressState.ideas?.[step.key]
          const [course, id] = step.key.split(':') as [string, string]
          if (course === 'module') w.progress.completeModule(id)
          else w.progress.solveUnit(course, id)
          w.rounds.taught(step.key)
        }
        lessons += Number(fresh)
        if (!nextLesson(w)) break
        dry = fresh ? 0 : dry + 1
        longest = Math.max(longest, dry)
      }
    }
    expect(longest).toBeLessThanOrEqual(rules.patience)
    // Everything that the course teaches was there within these three months.
    expect(nextLesson(w)).toBeUndefined()
    expect(lessons).toBeGreaterThan(80)
  })

  it('asks only three questions after a long break, however many things somebody knows', () => {
    const units = curriculum.degreeModules!.find((row) => row.id === 'ee-two-port')!.units!
    const known = units.slice(0, 5).map((unit) => 'ee-two-port:' + unit.id)
    const { w } = divided({
      selectedModules: ['cs-structures'],
      solvedUnits: [...known, alpha],
      ideas: {
        ...Object.fromEntries(
          known.map((key, n) => [key, idea({ gap: 30 + n, last: start - 50 * DAY })]),
        ),
        [alpha]: idea({ gap: 1, last: start - 20 * DAY, due: start - 19 * DAY }),
      },
    })
    w.rounds.begin()
    const steps = w.rounds.current()!.steps
    expect(steps.map((step) => step.kind)).toEqual(['ask', 'ask', 'ask', 'lesson'])
    expect(known).toEqual(expect.arrayContaining(steps.slice(0, 2).map((step) => step.key)))
    expect(steps[2]).toEqual({ key: alpha, kind: 'ask', back: true })
  })

  it('does not send anybody back to the start after a long break', () => {
    const state = {
      selectedModules: ['cs-structures'],
      solvedUnits: [alpha, 'computer-science:program/alpha', 'computer-science:program/beta'],
      ideas: {
        [alpha]: idea({ gap: 1, last: start - 30 * DAY, due: start - 29 * DAY }),
        'computer-science:program/alpha': idea({ gap: 45, last: start - 40 * DAY }),
        'computer-science:program/beta': idea({ gap: 14, last: start - 35 * DAY }),
      },
    }
    const { w } = divided(state)
    w.rounds.begin()
    expect(w.rounds.current()!.steps).toEqual([
      { key: 'computer-science:program/alpha', kind: 'ask' },
      { key: 'computer-science:program/beta', kind: 'ask' },
      { key: alpha, kind: 'ask', back: true },
      { key: beta, kind: 'lesson' },
    ])
    for (let n = 0; n < 3; n++) {
      w.rounds.answer(true)
    }
    // The last lesson is still there, so a new one follows.
    expect(w.rounds.open()).toEqual({ key: beta, kind: 'lesson' })

    const { w: other } = divided(state)
    other.rounds.begin()
    for (const right of [true, true, false]) {
      other.rounds.answer(right)
    }
    expect(other.rounds.open()).toEqual({ key: alpha, kind: 'lesson' })
    expect(other.rounds.current()!.steps).toHaveLength(4)
    expect(lessonPage(other, alpha, true)).toMatchObject({
      name: 'play',
      query: { session: 'active' },
    })
  })

  it('starts gently after a long break also if the last round went well', () => {
    const keys = Array.from({ length: 12 }, (_, n) => 'computer-science:' + n)
    const w = published()
    w.catalog.getOrderedCourseLessons('computer-science').forEach(({ id }, n) => {
      if (n < keys.length) pass(w, id)
    })
    const { ideas } = w.progress.progressState
    // Every gap has grown to two days or more.
    Object.values(ideas!).forEach((row, n) =>
      Object.assign(row, { gap: 2 + n, last: start - (30 - n) * DAY, due: start - 20 * DAY }),
    )
    w.rounds.begin()
    const { steps } = w.rounds.current()!
    expect(steps.map((step) => step.kind)).toEqual(['ask', 'ask', 'ask', 'lesson'])
    // The lesson of the last day comes at the end, and what the learner knows best comes first.
    const known = Object.keys(ideas!)
    expect(steps.slice(0, 3).map((step) => step.key)).toEqual([known[10], known[9], known[11]])
    expect(steps[2]!.back).toBe(true)
  })
})

describe('the next lesson', () => {
  it('finishes a topic first and waits with a course that builds on another one', () => {
    const { w } = divided()
    w.progress.setLearningGoal(['program'])
    w.progress.toggleModule('cs-structures')
    const seen: string[] = []
    for (let n = 0; n < 7; n++) {
      const key = nextLesson(w)!
      seen.push(key)
      const [course, id] = key.split(':') as [string, string]
      if (key === 'computer-science:program') pass(w, 'program')
      else w.progress.solveUnit(course, id)
    }
    expect(seen).toEqual([
      'computer-science:program/alpha',
      'computer-science:program/beta',
      'computer-science:program',
      alpha,
      beta,
      topic,
      'cs-structures:invariant',
    ])
  })

  it('goes on with a topic that the learner has begun and then changes the subject', () => {
    const { w } = divided({ solvedUnits: [alpha], selectedModules: ['cs-structures'] })
    w.progress.toggleSelection(['bio-cell'])
    expect(nextLesson(w)).toBe(beta)
    w.progress.solveUnit('cs-structures', 'contract/beta')
    expect(nextLesson(w)).toBe(topic)
    w.progress.solveUnit('cs-structures', 'contract')
    expect(nextLesson(w)).toBe('school-life:life-living')
    pass(w, 'life-living')
    expect(nextLesson(w)).toBe('cs-structures:invariant')
  })

  it('takes turns between the chosen base courses and stays there after a miss', () => {
    const w = published()
    w.progress.toggleSelection(['program', 'input-output'])
    w.progress.toggleSelection(['bio-cell', 'bio-tissue'])
    const next = () => nextLesson(w)?.split(':')[1]
    expect(next()).toBe('program')
    pass(w, 'program', false)
    expect(next()).toBe('program')
    pass(w, 'program')
    expect(next()).toBe('life-living')
    pass(w, 'life-living')
    expect(next()).toBe('input-output')
    w.progress.toggleSelection(['program', 'input-output'])
    expect(next()).toBe('life-parts')
    expect(w.progress.isSkillMastered('program')).toBe(true)
  })

  it('starts biology with signs of life and brings in measurement only when needed', () => {
    const w = published()
    w.progress.toggleSelection(w.catalog.getOrderedCourseLessons('biology').map((l) => l.id))
    const path = w.progress.targetPathLessonIds.value
    expect(path.slice(0, 3)).toEqual(['life-living', 'life-parts', 'measure-k-observe'])
    expect(path.indexOf('measure-k-ruler')).toBeLessThan(path.indexOf('life-size'))
    expect(path.indexOf('life-size')).toBeLessThan(path.indexOf('bio-cell'))
    expect(path.indexOf('school-counting')).toBeGreaterThan(path.indexOf('bio-cell'))
    expect(new Set(path).size).toBe(path.length)
    expect(w.progress.getLessonState('bio-cell')).toBe('locked')
    expect(nextLesson(w)).toBe('school-life:life-living')
  })

  it('starts on a foundation when nobody has chosen anything', () => {
    const w = published()
    expect(w.progress.hasExplicitSelection.value).toBe(false)
    w.progress.progressState.lastStudyFormat = 'module'
    expect(nextLesson(w)).toBe('computer-science:program')
    w.progress.setLearningGoal(w.catalog.getOrderedCourseLessons('physics-1').map((l) => l.id))
    expect(w.progress.hasExplicitSelection.value).toBe(true)
    expect(nextLesson(w)).toMatch(/^school-/)
  })

  it('stays with the first course of somebody who has chosen nothing, with all detours that it needs', () => {
    const { document, add } = dividedCurriculum()
    add()
    // The second lesson of the course needs something from another subject.
    for (const row of [...document.lessons, ...document.skills])
      if (row.id === 'input-output') row.prerequisiteSkillIds = ['program', 'school-counting']
    const { w } = create(document)
    const seen: (string | undefined)[][] = []
    for (let n = 0; n < 70; n++) {
      const key = nextLesson(w)!
      const [course, id] = key.split(':') as [string, string]
      seen.push([key, neededFor(w, key)])
      w.progress.solveUnit(course, id)
      if (w.catalog.getLesson(id)) pass(w, id)
      if (key === 'computer-science:input-output') break
    }
    // One detour and its reason, and then the course goes on.
    expect(seen.slice(-2)).toEqual([
      ['school-math:school-counting', 'computer-science'],
      ['computer-science:input-output', undefined],
    ])
    const own = seen.map(([key]) => key!.startsWith('computer-science:'))
    expect(own.filter((is) => !is)).toHaveLength(1)
    expect(nextLesson(w)).toMatch(/^computer-science:/)
  })

  it('goes from a finished course to one that builds on it, then to the next foundation', () => {
    const w = published()
    for (const lesson of w.catalog.getOrderedCourseLessons('computer-science')) pass(w, lesson.id)
    const next = nextLesson(w)!.split(':')[0]
    const course = curriculum.degreeModules!.find((row) => row.id === next)!
    expect(course.requires).toEqual(['computer-science'])

    // A learner who opens a lesson of another subject and solves it goes on there, and can come back the same way.
    const { w: other } = divided()
    other.progress.solveUnit('computer-science', 'program/alpha')
    expect(nextLesson(other)).toBe('computer-science:program/beta')
    pass(other, 'life-living')
    expect(nextLesson(other)).toBe('school-life:life-parts')
    other.progress.solveUnit('cs-structures', 'contract')
    expect(nextLesson(other)).toBe('cs-structures:invariant')
    other.progress.solveUnit('computer-science', 'program/beta')
    expect(nextLesson(other)).toBe('computer-science:program')
    // This topic has the same ID as a lesson that the computer course needs. It belongs to its own course all the same.
    other.progress.solveUnit('civil-delay', 'assignment')
    expect(nextLesson(other)).toBe('civil-delay:externality')
  })

  it('keeps its goal when a learner only looks into another subject', () => {
    const w = published()
    for (const id of ['program', 'input-output', 'first-print']) pass(w, id)
    const next = nextLesson(w)
    expect(next).toBe('computer-science:name-value')
    const look = (course = 'school-society') => {
      const lessons = w.catalog.getOrderedCourseLessons(course)
      pass(w, lessons.find(({ id }) => w.progress.getLessonState(id) === 'ready')!.id)
      return nextLesson(w)!
    }
    expect(look()).toBe(next)
    expect(look()).toBe(next)
    // Only lessons of the same subject in a row count.
    expect(look('school-measurement')).toBe(next)
    expect(look()).toBe(next)
    expect(look()).toBe(next)
    const own = look('computer-science')
    expect(courseOf(own)).toBe('computer-science')
    expect(look()).toBe(own)
    expect(look()).toBe(own)
    // Three lessons are more than a look. The learner stays there.
    expect(courseOf(look())).toBe('school-society')
  })

  it('counts every lesson on the way to a course, so that a single look elsewhere changes nothing', () => {
    const w = published()
    const pass1 = (key: string) => pass(w, key.split(':')[1]!)
    const ready = (course: string) => {
      const lessons = w.catalog.getOrderedCourseLessons(course)
      return course + ':' + lessons.find(({ id }) => w.progress.getLessonState(id) === 'ready')!.id
    }
    pass1(ready('school-physics'))
    const way: string[] = []
    while (way.length < 2) {
      way.push(nextLesson(w)!)
      pass1(way[way.length - 1]!)
    }
    // Physics needs lessons of other subjects here.
    expect(way.map((key) => neededFor(w, key))).toEqual(['school-physics', 'school-physics'])
    const next = nextLesson(w)
    pass1(ready('school-society'))
    expect(nextLesson(w)).toBe(next)
  })

  it('changes nothing when somebody goes through an old lesson again', () => {
    const w = published()
    const [society, cs] = ['school-society', 'computer-science'].map((course) =>
      w.catalog.getOrderedCourseLessons(course).map((lesson) => lesson.id),
    )
    for (const id of [...society!.slice(0, 4), ...cs!.slice(0, 4)]) pass(w, id)
    const next = nextLesson(w)
    expect(next).toBe('computer-science:' + cs![4])
    for (const id of society!.slice(0, 4)) pass(w, id)
    expect(nextLesson(w)).toBe(next)
  })

  it('finds the present course of somebody who comes from an earlier version', () => {
    const { catalog } = published()
    const [society, cs] = ['school-society', 'computer-science'].map((course) =>
      catalog.getOrderedCourseLessons(course).map((lesson) => lesson.id),
    )
    const settled = (course: string, lessons: number) => ({ course, lessons })
    for (const [first, second, homes, look] of [
      [1, 0, [settled('school-society', 1)], undefined],
      [4, 2, [settled('school-society', 4)], settled('computer-science', 2)],
      [4, 3, [settled('school-society', 4), settled('computer-science', 3)], undefined],
    ] as const) {
      const { w, reload } = create(curriculum)
      for (const id of [...society!.slice(0, first), ...cs!.slice(0, second)]) pass(w, id)
      const { homes: _homes, look: _look, ...older } = w.progress.progressState
      const copy = published(JSON.parse(JSON.stringify(older)) as LearningProgress)
      for (const { progress } of [w, copy, reload()]) {
        expect(progress.progressState.homes).toEqual(homes)
        expect(progress.progressState.look).toEqual(look)
      }
      expect(courseOf(nextLesson(copy)!)).toBe(homes[homes.length - 1]!.course)
    }
  })

  it('goes on with a course that the learner has only looked into once the present one is finished', () => {
    const { catalog } = published()
    const society = catalog.getOrderedCourseLessons('school-society').map((lesson) => lesson.id)
    const life = catalog.getOrderedCourseLessons('school-life')[0]!.id
    const after = (ids: string[]) => {
      const w = published()
      for (const id of [...ids, life]) pass(w, id)
      // The lesson about life comes from another device, so it was only a look here.
      w.progress.progressState.homes = [{ course: 'school-society', lessons: ids.length }]
      w.progress.progressState.look = { course: 'school-life', lessons: 1 }
      return nextLesson(w)!
    }
    expect(courseOf(after(society.slice(0, 4)))).toBe('school-society')
    expect(courseOf(after(society))).toBe('school-life')
  })

  it('goes on with the course of the plan after the learner has removed the plan', () => {
    const w = published()
    w.progress.toggleSelection(w.catalog.getOrderedCourseLessons('calculus').map(({ id }) => id))
    for (let n = 0; n < 4; n++) pass(w, nextLesson(w)!.split(':')[1]!)
    const next = nextLesson(w)!
    expect(courseOf(next)).not.toBe('calculus')
    w.progress.clearTargetLessons()
    expect(nextLesson(w)).toBe(next)
    expect(neededFor(w, next)).toBe('calculus')
  })

  it('stays in a course until its end, although it shares many topics with other subjects', () => {
    const w = published()
    const math = w.catalog.getOrderedCourseLessons('school-math').map((lesson) => lesson.id)
    const way = new Set(w.catalog.getLessonStudyOrder(math))
    pass(w, 'school-counting')
    const seen = new Set<string>()
    const looks: (string | undefined)[] = []
    while (math.some((id) => w.progress.getLessonState(id) !== 'mastered')) {
      const [course, id] = nextLesson(w)!.split(':') as [string, string]
      expect(way).toContain(id)
      expect(neededFor(w, course + ':' + id) ?? course).toBe('school-math')
      pass(w, id)
      seen.add(course)
      // Right after lessons of all three subjects the learner looks into another one.
      if (seen.size === 3 && !looks.length) {
        looks.push(nextLesson(w))
        pass(w, 'program')
        looks.push(nextLesson(w))
      }
    }
    expect(looks[1]).toBeTruthy()
    expect(looks[1]).toBe(looks[0])
  })

  it('forgets a short visit when another course takes over, but not a longer one', () => {
    /** Learn some lessons of one course, then some of another one, and look what comes next. */
    function visit(short: number, long: number) {
      const w = published()
      const learn = (course: string, from: number, to: number) => {
        const lessons = w.catalog.getOrderedCourseLessons(course)
        for (const { id } of lessons.slice(from, to)) pass(w, id)
        return courseOf(nextLesson(w)!)
      }
      return [
        learn('school-society', 0, short),
        learn('computer-science', 0, long),
        // One more lesson of the first course.
        learn('school-society', short, short + 1),
      ]
    }
    const [society, computers] = ['school-society', 'computer-science']
    expect(visit(2, 5)).toEqual([society, computers, computers])
    // Somebody who has been there for longer comes back with a single lesson, and also when the other course is finished.
    expect(visit(3, 5)).toEqual([society, computers, society])
    expect(visit(3, 100)).toEqual([society, society, society])
    expect(visit(2, 100)[1]).not.toBe(society)

    // This also holds for a look in the middle of the other course.
    const w = published()
    const lessons = w.catalog.getOrderedCourseLessons(computers).map((lesson) => lesson.id)
    for (const id of lessons.slice(0, 5)) pass(w, id)
    pass(w, w.catalog.getOrderedCourseLessons(society)[0]!.id)
    for (const id of lessons.slice(5)) pass(w, id)
    expect(courseOf(nextLesson(w)!)).not.toBe(society)

    // The lessons of a degree course count the same way.
    const other = published()
    const [one, two, three] = module('cs-structures')!.units!.map((unit) => unit.id)
    for (const id of [one, two]) other.progress.solveUnit('cs-structures', id!)
    expect(courseOf(nextLesson(other)!)).toBe('cs-structures')
    for (const id of lessons.slice(0, 5)) pass(other, id)
    other.progress.solveUnit('cs-structures', three!)
    expect(courseOf(nextLesson(other)!)).toBe(computers)
  })

  it('ends an older course with its case study and then has nothing left', () => {
    const course = curriculum.degreeModules!.find((row) => row.id === 'ee-estimation')!
    const w = published({
      selectedModules: [course.id],
      solvedUnits: course.units!.map((unit) => course.id + ':' + unit.id),
    })
    const study = 'module:' + course.id
    expect(w.rounds.ahead().lesson).toBe(study)
    expect(lessonPage(w, study, true)).toEqual({
      name: 'module',
      params: { id: course.id },
      query: { session: 'active' },
    })
    w.progress.completeModule(course.id)
    expect(w.rounds.ahead().lesson).toBeUndefined()
    day(1)
    w.rounds.begin()
    // Only questions are left.
    const kinds = w.rounds.current()!.steps.map((step) => step.kind)
    expect(kinds).toEqual(Array.from({ length: 5 }, () => 'ask'))
    expect(w.rounds.current()!.dry).toBeUndefined()
    expect(w.rounds.ahead()).toMatchObject({ questions: 5, lesson: undefined })
  })
})

describe('the questions about a lesson', () => {
  it('take turns between problems and cards, also for older lessons', () => {
    const w = published()
    expect(
      questionsOf(w, 'cs-structures:contract')
        .slice(0, 3)
        .map((row) => row.kind),
    ).toEqual(['problem', 'card', 'card'])
    expect(new Set(questionsOf(w, 'module:ee-estimation').map((row) => row.kind))).toEqual(
      new Set(['card']),
    )
    const base = questionsOf(w, 'computer-science:program')
    expect(base.slice(0, 3).map((row) => row.kind)).toEqual(['check', 'card', 'check'])
    // A check asks one question, so an answer takes a moment and not a quarter of an hour.
    for (const row of base)
      expect(row.kind === 'check' ? row.assessment.items.length : 1).toBeLessThanOrEqual(1)
    expect(questionsOf(w, 'cs-structures:unknown')).toEqual([])
  })

  it('exist for every published lesson', () => {
    const w = published()
    const empty = [
      ...curriculum.degreeModules!.flatMap((course) =>
        (course.units ?? []).map((unit) => course.id + ':' + unit.id),
      ),
      ...curriculum.lessons.map(
        (lesson) => w.catalog.getLessonModule(lesson.id)!.courseId + ':' + lesson.id,
      ),
    ].filter((key) => !questionsOf(w, key).length)
    expect(empty).toEqual([])
  })
})

describe('skipped topics', () => {
  const order = (w: Workspace, course = 'computer-science') =>
    w.catalog.getOrderedCourseLessons(course).map((lesson) => course + ':' + lesson.id)
  const steps = (w: Workspace) =>
    w.rounds.current()!.steps.map((step) => step.kind + ' ' + step.key.split(':')[1])

  it('count as known with everything they build on, but not as learned', () => {
    const w = published()
    const keys = order(w)
    const at = keys.indexOf('computer-science:value-types')
    w.progress.skipTopics([keys[at]!], new Map([[keys[0]!, true]]))
    const { ideas = {} } = w.progress.progressState
    // School topics belong to the way as well. The learner need not see any of them.
    const needed = w.catalog.getLessonStudyOrder(['value-types'])
    expect(needed.length).toBeGreaterThan(4)
    expect(Object.keys(ideas)).toEqual(
      needed.map((id) => w.catalog.getLessonModule(id)!.courseId + ':' + id),
    )
    for (const id of needed) expect(w.progress.getLessonState(id)).toBe('mastered')
    expect(Object.values(ideas).filter((row) => !row.assumed)).toHaveLength(1)
    // Solving a problem in the search is not a lesson either.
    expect(lessonsLearned(w.progress.progressState)).toBe(0)
    expect(w.progress.progressState.xp).toBe(0)
    // A topic that somebody has learned keeps its date.
    const before = { ...ideas[keys[0]!]! }
    w.progress.skipTopics([keys[0]!])
    expect(ideas[keys[0]!]).toEqual(before)
    // Somebody can still learn a topic that they have skipped.
    pass(w, 'value-types')
    expect(ideas[keys[at]!]).toMatchObject({ gap: 1, asked: 0 })
    expect(ideas[keys[at]!]).not.toHaveProperty('assumed')
    expect(ideas[keys[at]!]).not.toHaveProperty('skipped')
    expect(lessonsLearned(w.progress.progressState)).toBe(1)
  })

  it('have to be known by a problem, because a card would show too little', () => {
    const w = published()
    const [first, second] = order(w) as [string, string]
    w.progress.skipTopics([first, second], new Map([[first, false]]))
    const count = { more: 0, one: 0 }
    for (const course of ['computer-science', 'school-math', 'cs-structures'])
      for (const id of (module(course)?.units ?? w.catalog.getOrderedCourseLessons(course)).map(
        (row) => row.id,
      )) {
        const key = course + ':' + id
        const problems = questionsOf(w, key).filter((question) => question.kind !== 'card')
        for (const asked of [0, 2]) {
          w.progress.progressState.ideas![key] = idea({ asked, assumed: true })
          const question = questionOf(w, { key, kind: 'check' })!
          // After a miss in the search comes another problem, or the same one if the topic has no other.
          expect(question).toEqual(problems[asked ? Math.min(1, problems.length - 1) : 0])
        }
        count[problems.length > 1 ? 'more' : 'one']++
      }
    expect(count.more).toBeGreaterThan(9)
    expect(count.one).toBeGreaterThan(9)
  })

  it('cost only one new lesson a round, however many of them are missed again', () => {
    const w = published()
    const [first, second, third] = order(w) as [string, string, string]
    w.progress.skipTopics([first, second, third])
    const missed = idea({ gap: 1, due: start, last: start - DAY, misses: 1, skipped: true })
    const { ideas = {} } = w.progress.progressState
    for (const key of [first, second, third]) ideas[key] = { ...missed }
    w.rounds.begin()
    const rows = () => w.rounds.current()!.steps
    expect(rows().filter((step) => step.kind === 'ask')).toHaveLength(3)
    while (w.rounds.step()!.key !== first) w.rounds.answer(true)
    for (const key of [second, third]) ideas[key] = { ...missed }
    expect(w.rounds.answer(false)).toBe('open')
    // The questions that could open one more topic wait until the next day.
    expect(rows().slice(-2)).toEqual([
      { key: first, kind: 'ask', right: false },
      { key: first, kind: 'lesson' },
    ])
    expect(w.rounds.step()!.kind).toBe('lesson')

    // The second topic builds on the first one, which is still open. So the first one comes, and the learner reads why.
    day(1)
    delete ideas[third]!.misses
    w.rounds.begin()
    const now = rows().map((step) => step.key)
    expect(now).toContain(third)
    // Whatever the order of the questions, the one about the third topic can still come.
    w.progress.keepRound({
      ...w.rounds.current()!,
      steps: [second, third].map((key) => ({ key, kind: 'ask' })),
    })
    expect(w.rounds.answer(false)).toBe('below')
    expect(rows().slice(1)).toEqual([
      { key: first, kind: 'lesson' },
      { key: third, kind: 'ask' },
    ])
  })

  it('bring one question a day, first about the ones that went wrong, then about the closest ones', () => {
    const w = published()
    const names = ['program', 'input-output', 'assignment', 'value-types']
    const keys = names.map((id) => 'computer-science:' + id)
    w.progress.skipTopics(keys, new Map([['computer-science:input-output', false]]))
    const next = nextLesson(w)!.split(':')[1]
    // Nobody is asked about it on the same day.
    w.rounds.begin()
    expect(steps(w)).toEqual(['lesson ' + next])

    const asked: string[] = []
    for (let n = 1; n < 5; n++) {
      day(n)
      w.rounds.begin()
      const [check, lesson, ...more] = w.rounds.current()!.steps
      expect(check!.kind).toBe('check')
      expect(lesson!.kind).toBe('lesson')
      expect(more).toEqual([])
      asked.push(check!.key.split(':')[1]!)
      expect(w.rounds.answer(true)).toBeUndefined()
      w.rounds.taught(lesson!.key)
      // The second round of the day asks nothing more.
      w.rounds.begin()
      expect(steps(w).filter((step) => step.startsWith('check'))).toEqual([])
      w.rounds.taught(w.rounds.step()!.key)
    }
    expect(asked[0]).toBe('input-output')
    expect(asked[1]).toBe('value-types')
    expect(new Set(asked).size).toBe(4)
  })

  it('come back as a lesson after a miss, and what builds on them waits', () => {
    const { w, reload } = divided()
    const program = 'computer-science:program'
    w.progress.skipTopics(['computer-science:input-output'])
    const later = nextLesson(w)!
    day(1)
    w.progress.progressState.ideas![program]!.asked = 2
    w.rounds.begin()
    expect(steps(w)).toEqual(['check program', 'lesson ' + later.split(':')[1]])
    expect(w.rounds.answer(false)).toBe('open')
    expect(steps(w)).toEqual(['check program', 'lesson program/alpha'])
    // A reload changes nothing.
    expect(reload().rounds.open()).toEqual({ key: program + '/alpha', kind: 'lesson' })
    expect(w.rounds.open()).toEqual({ key: program + '/alpha', kind: 'lesson' })
    w.progress.solveUnit('computer-science', 'program/alpha')
    w.rounds.taught(program + '/alpha')
    expect(nextLesson(w)).toBe(program + '/beta')

    // As long as this topic is open, no question comes about a topic that builds on it.
    day(2)
    w.rounds.begin()
    expect(steps(w)).toEqual(['ask program/alpha', 'lesson program/beta'])
    w.rounds.answer(true)
    w.progress.solveUnit('computer-science', 'program/beta')
    w.rounds.taught(program + '/beta')
    pass(w, 'program')
    expect(nextLesson(w)).toBe(later)
    expect(w.progress.progressState.ideas![program]).toMatchObject({ gap: 1, asked: 0 })
    day(3)
    w.rounds.begin()
    expect(steps(w)).toContain('check input-output')
  })

  it('are known again when the learner takes a miss back', () => {
    for (const key of ['computer-science:program', 'cs-structures:contract']) {
      const { w } = divided({ selectedModules: ['cs-structures'] })
      w.progress.skipTopics([key])
      day(1)
      w.rounds.begin()
      const before = JSON.stringify(w.progress.progressState.ideas)
      const plan = w.rounds.current()!.steps
      expect(plan[0]).toEqual({ key, kind: 'check' })
      expect(w.rounds.answer(false)).toBe('open')
      expect(w.progress.isUnitSolved(key)).toBe(false)
      w.rounds.takeBack()
      expect(w.progress.isUnitSolved(key)).toBe(true)
      expect(JSON.stringify(w.progress.progressState.ideas)).toBe(before)
      expect(w.rounds.current()!.steps).toEqual(plan)
      expect(w.rounds.answer(true)).toBeUndefined()
      expect(w.progress.progressState.ideas![key]).toMatchObject({ gap: 14, asked: 1 })
      day(0)
    }
  })

  it('give way to another subject that the learner has chosen in the meantime', () => {
    const { w } = divided({ selectedModules: ['cs-structures'] })
    w.progress.skipTopics([topic])
    day(1)
    w.rounds.begin()
    w.rounds.answer(false)
    expect(w.rounds.open()).toEqual({ key: alpha, kind: 'lesson' })
    w.progress.toggleModule('cs-structures')
    w.progress.setLearningGoal(['life-living'])
    expect(w.rounds.open()).toEqual({ key: 'school-life:life-living', kind: 'lesson' })
  })

  it('wait while a round has no room for a lesson and after a long break', () => {
    const { w } = divided({ selectedModules: ['cs-structures'] })
    w.progress.skipTopics([topic])
    const others = Object.fromEntries(
      ['invariant', 'witnesses', 'slots', 'addresses', 'records', 'grid'].map((id) => [
        'cs-structures:' + id,
        idea(),
      ]),
    )
    w.progress.progressState.solvedUnits!.push(...Object.keys(others))
    Object.assign(w.progress.progressState.ideas!, others)
    day(1)
    expect(planRound(w, Date.now()).steps.map((step) => step.kind)).not.toContain('check')
    // The check takes the place of a question, so the round does not grow.
    for (const id of ['grid', 'records']) {
      delete w.progress.progressState.ideas!['cs-structures:' + id]
      const { steps: small } = planRound(w, Date.now())
      expect(small.map((step) => step.kind)).toEqual([...Array(4).fill('ask'), 'check', 'lesson'])
    }
  })

  it('come one a day too when the learner has nothing new left', () => {
    const { w } = divided({ selectedModules: ['cs-structures'] })
    const all = topicsAhead(w, 'cs-structures')
    w.progress.startAt('cs-structures', all, new Map())
    w.progress.progressState.completedModules = ['cs-structures']
    expect(nextLesson(w)).toBeUndefined()
    const asked = [1, 2].map((n) => {
      day(n)
      w.rounds.begin()
      const [check, ...more] = w.rounds.current()!.steps
      expect(check!.kind).toBe('check')
      expect(more).toEqual([])
      w.rounds.answer(true)
      return check!.key
    })
    expect(asked).toEqual([all[all.length - 1], all[all.length - 2]])
  })

  it('come first from the subject of the next lesson', () => {
    const subjects = ['cs-structures', 'school-life']
    for (const [course, other] of [subjects, [...subjects].reverse()] as [string, string][]) {
      const w = published({
        selectedModules: ['cs-structures'],
        targetLessonIds: order(published(), 'school-life').map((key) => key.split(':')[1]!),
      })
      const own = topicsAhead(w, course)
      w.progress.skipTopics(own.slice(0, 1))
      // Among equal topics the last one would come first.
      w.progress.skipTopics(topicsAhead(w, other).slice(0, 1))
      w.progress.startAt(course, [], new Map(), own[1])
      expect(nextLesson(w)).toBe(own[1])
      day(1)
      w.rounds.begin()
      expect(w.rounds.step()).toEqual({ key: own[0], kind: 'check' })
      day(0)
    }
  })

  it('come to somebody who learns once a week too', () => {
    for (const sittings of [1, 2]) {
      const { w } = divided({ selectedModules: ['cs-structures'] })
      const { units = [] } = module('cs-structures')!
      w.progress.skipTopics(units.slice(0, 6).map((unit) => 'cs-structures:' + unit.id))
      const checks: string[] = []
      for (let week = 0; week < 7; week++) {
        day(7 * week)
        for (let n = 0; n < sittings; n++) {
          w.rounds.begin()
          const planned = steps(w)
          checks.push(...planned.filter((step) => step.startsWith('check')))
          for (let step; (step = w.rounds.open());) {
            if (step.kind !== 'lesson') w.rounds.answer(true)
            else {
              const [course, id] = step.key.split(':') as [string, string]
              w.progress.solveUnit(course, id)
              w.rounds.taught(step.key)
            }
          }
        }
        expect(checks).toHaveLength(week)
      }
      expect(new Set(checks).size).toBe(6)
      day(0)
    }
  })

  it('do not come after a missed question at the start after a long break', () => {
    const { w } = divided({ selectedModules: ['cs-structures'] })
    w.progress.skipTopics(['cs-structures:invariant'])
    w.progress.solveUnit('cs-structures', 'contract/alpha')
    day(9)
    w.rounds.begin()
    expect(steps(w)).toEqual(['ask contract/alpha', 'check invariant', 'lesson contract/beta'])
    expect(w.rounds.answer(false)).toBe('now')
    expect(steps(w)).toEqual(['ask contract/alpha', 'lesson contract/alpha'])
  })

  it('do not come back with their last small lesson after a long break', () => {
    const { w } = divided()
    const key = 'computer-science:program'
    w.progress.startAt('computer-science', order(w).slice(0, 2), new Map([[key, true]]))
    day(30)
    w.rounds.begin()
    expect(w.rounds.step()).toMatchObject({ key, kind: 'ask', back: true })
    // Everybody can slip once. This learner has never seen the lessons of the topic.
    expect(w.rounds.answer(false)).toBe('soon')
    expect(w.progress.progressState.ideas![key]).not.toHaveProperty('again')
  })

  it('come from the start after two misses in a row, although a problem about them went well', () => {
    const input = 'computer-science:input-output'
    for (const { w } of [create(curriculum), divided()]) {
      w.progress.startAt(
        'computer-science',
        order(w).slice(0, 2),
        new Map([[input, true]]),
        order(w)[2],
      )
      const { ideas = {} } = w.progress.progressState
      expect(ideas[input]).toMatchObject({ gap: 7, skipped: true })
      expect(ideas[input]).not.toHaveProperty('assumed')
      day(7)
      w.progress.progressState.ideas = { [input]: ideas[input]! }
      w.rounds.begin()
      expect(steps(w)[0]).toBe('ask input-output')
      // Everybody can slip once.
      expect(w.rounds.answer(false)).toBe('soon')
      expect(w.progress.isUnitSolved(input)).toBe(true)
      day(8)
      w.rounds.begin()
      const later = w.rounds.current()!.steps.slice(-1)[0]!
      expect(w.rounds.answer(false)).toBe('open')
      expect(steps(w)).toEqual(['ask input-output', 'lesson input-output'])
      expect(w.rounds.open()!.key).not.toBe(later.key)
      // It counts as learned only when the learner has gone through it.
      expect(w.progress.isUnitSolved(input)).toBe(false)
      expect(w.progress.progressState.ideas).not.toHaveProperty(input)
      w.rounds.takeBack()
      expect(w.progress.isUnitSolved(input)).toBe(true)
      expect(w.progress.progressState.first).toEqual([order(w)[2]])
      day(0)
    }
  })

  it('come from the start too if the learner has proved one alone, but a small lesson comes alone', () => {
    for (const [key, after] of [
      [alpha, 'again'],
      ['cs-structures:invariant', 'open'],
    ] as const) {
      const { w } = divided({ selectedModules: ['cs-structures'] })
      w.progress.solveUnit('cs-structures', key.split(':')[1]!)
      w.progress.knew(key)
      // The learner was here yesterday, so this is no long break.
      const { ideas = {} } = w.progress.progressState
      ideas['cs-structures:witnesses'] = idea({ due: start + 60 * DAY, last: start + 6 * DAY })
      day(7)
      w.rounds.begin()
      expect(w.rounds.answer(false)).toBe('soon')
      day(8)
      w.rounds.begin()
      expect(steps(w)[0]).toBe('ask ' + key.split(':')[1])
      expect(w.rounds.answer(false)).toBe(after)
      expect(w.progress.isUnitSolved(key)).toBe(after === 'again')
      if (after === 'again') day(9)
      w.rounds.begin()
      expect(w.rounds.open()).toEqual({ key, kind: 'lesson' })
      w.progress.solveUnit('cs-structures', key.split(':')[1]!)
      w.rounds.taught(key)
      expect(ideas[key]).toMatchObject({ gap: 1 })
      expect(ideas[key]).not.toHaveProperty('skipped')
      day(0)
    }
  })

  it('rest after three misses if the learner does not need them now', () => {
    const w = published({ targetLessonIds: ['life-living'] })
    const input = 'computer-science:input-output'
    w.progress.skipTopics([input], new Map([[input, true]]))
    day(1)
    w.rounds.begin()
    // Nobody asks about the topic before it, which the plan does not need either.
    expect(steps(w)).toEqual(['lesson life-living'])
    const answers = [7, 8, 9].map((n) => {
      day(n)
      w.rounds.begin()
      expect(steps(w)[0]).toBe('ask input-output')
      return w.rounds.answer(false)
    })
    expect(answers).toEqual(['soon', 'hard', 'rest'])
    expect(w.progress.isUnitSolved(input)).toBe(true)
  })

  it('come if the subject of the learner builds on them', () => {
    const program = 'computer-science:program'
    const w = published({ selectedModules: ['cs-structures'] })
    w.progress.skipTopics([program])
    day(1)
    w.rounds.begin()
    expect(steps(w)[0]).toBe('check program')
    expect(w.rounds.answer(false)).toBe('open')
    // The learner closes the app before the lesson. It still comes first on the next day.
    day(2)
    w.rounds.begin()
    expect(steps(w)).toEqual(['lesson program'])
    // Without this subject nobody needs the topic.
    w.progress.toggleModule('cs-structures')
    w.progress.setLearningGoal(['life-living'])
    expect(nextLesson(w)).toBe('school-life:life-living')
  })

  it('come before the questions that wait for a second try', () => {
    const { w } = divided({ selectedModules: ['cs-structures'] })
    w.progress.skipTopics(['cs-structures:invariant'])
    w.progress.solveUnit('cs-structures', 'contract/alpha')
    day(1)
    w.rounds.begin()
    expect(w.rounds.answer(false)).toBe('soon')
    expect(w.rounds.answer(false)).toBe('open')
    expect(steps(w)).toEqual([
      'ask contract/alpha',
      'check invariant',
      'lesson invariant',
      'repeat contract/alpha',
    ])
  })

  it('leave the round when the learner has learned them or changed the plan in the meantime', () => {
    const plan = () => {
      const { w } = divided({ selectedModules: ['cs-structures'] })
      w.progress.skipTopics(['cs-structures:invariant'])
      day(1)
      w.rounds.begin()
      expect(steps(w)).toEqual(['check invariant', 'lesson contract/alpha'])
      return w
    }
    const learned = plan()
    learned.progress.solveUnit('cs-structures', 'invariant')
    expect(learned.rounds.open()).toEqual({ key: alpha, kind: 'lesson' })
    expect(steps(learned)).toEqual(['lesson contract/alpha'])
    day(0)
    const changed = plan()
    changed.progress.toggleModule('cs-structures')
    changed.progress.setLearningGoal(['life-living'])
    expect(changed.rounds.open()).toEqual({ key: 'school-life:life-living', kind: 'lesson' })
  })

  it('do not count as the subject that the learner studied last', () => {
    const w = published({ selectedModules: ['cs-structures', 'ee-two-port'] })
    const keys = topicsAhead(w, 'cs-structures')
    w.progress.startAt('cs-structures', keys.slice(0, 4), new Map(), keys[4])
    expect(neededFor(w, keys[4]!)).toBeUndefined()
    // The learner starts where they wanted to, today and also tomorrow.
    for (const n of [0, 1]) {
      day(n)
      w.rounds.begin()
      expect(w.rounds.current()!.steps.slice(-1)).toEqual([{ key: keys[4], kind: 'lesson' }])
    }
    w.progress.solveUnit('cs-structures', keys[4]!.split(':')[1]!)
    expect(w.progress.progressState.first).toEqual([])
    expect(courseOf(nextLesson(w)!)).toBe('ee-two-port')
  })

  it('let the learner begin with what the chosen topic builds on', () => {
    const w = published()
    const keys = order(w, 'calculus')
    const at = keys.findIndex((_, n) => startAfter(w, keys, n).detour.length > 2)
    w.progress.toggleSelection(keys.map((key) => key.split(':')[1]!))
    const [first] = startAfter(w, keys, at).detour
    w.progress.startAt('calculus', keys.slice(0, at), new Map(), keys[at])
    expect(nextLesson(w)).toBe(first)
  })

  it('end the search for a place, and so does a course with few topics', () => {
    const w = published()
    const program = 'computer-science:program'
    expect(canFindPlace(w, program)).toBe(true)
    expect(topicsAhead(w, 'computer-science').slice(0, 2)).toEqual(order(w).slice(0, 2))
    // Of a detour only the needed topics count.
    w.progress.setLearningGoal(['ai-agent'])
    expect(topicsAhead(w, 'computer-science').length).toBeLessThan(4)
    expect(canFindPlace(w, program)).toBe(false)
    // They stand in the order in which the app teaches them, and the course can have another one.
    w.progress.setLearningGoal(['loops'])
    const path = w.catalog.getLessonStudyOrder(['loops']).map((id) => 'computer-science:' + id)
    expect(path).not.toEqual(order(w).filter((key) => path.includes(key)))
    expect(topicsAhead(w, 'computer-science')).toEqual(path)
    // This also holds on the way to a later course that names only whole courses.
    w.progress.setLearningGoal([])
    w.progress.toggleModule('ee-two-port')
    const lessons = module('ee-two-port')!.requires.flatMap((course) => order(w, course))
    const way = new Set(
      w.catalog.getLessonStudyOrder(lessons.map((lesson) => lesson.split(':')[1]!)),
    )
    const some = topicsAhead(w, 'school-geometry')
    expect(some.every((key) => way.has(key.split(':')[1]!))).toBe(true)
    expect(some.length).toBeGreaterThan(0)
    expect(some.length).toBeLessThan(order(w, 'school-geometry').length)
    // Nobody needs this course there. Whoever opens its search all the same gets all of it.
    expect(topicsAhead(w, 'school-society')).toEqual(order(w, 'school-society'))
    w.progress.toggleModule('ee-two-port')
    w.progress.startAt('computer-science', order(w).slice(0, 1), new Map())
    const next = order(w)[1]!
    expect(topicsAhead(w, 'computer-science')[0]).toBe(next)
    expect(canFindPlace(w, next)).toBe(false)
    expect(w.progress.progressState.placed).toEqual(['computer-science'])
    pass(w, 'social-choice')
    expect(w.progress.progressState.look).toEqual({ course: 'school-society', lessons: 1 })
    w.progress.resetProgress()
    expect(canFindPlace(w, next)).toBe(true)
    expect(w.progress.progressState).not.toHaveProperty('homes')
    expect(w.progress.progressState).not.toHaveProperty('look')

    // A subject on the way to another one has its own search.
    w.progress.toggleSelection(order(w, 'calculus').map((key) => key.split(':')[1]!))
    w.progress.startAt('calculus', [], new Map())
    const first = nextLesson(w)!
    expect(courseOf(first)).toBe('school-math')
    expect(canFindPlace(w, first)).toBe(true)
  })

  it('count together with everything in other subjects that they build on', () => {
    const w = published()
    const keys = order(w, 'calculus')
    const at = keys.findIndex((key) => startAfter(w, [key], 0).detour.length > 2)
    const { key, detour, known } = startAfter(w, keys.slice(at), 0)
    expect(key).toBe(keys[at])
    expect(detour.every((row) => courseOf(row) !== 'calculus')).toBe(true)
    expect(known).toEqual([])
    const later = startAfter(w, keys, at + 1)
    expect(later.key).toBe(keys[at + 1])
    expect(later.known).toEqual(expect.arrayContaining([...keys.slice(0, at + 1), ...detour]))
    // The learner gets exactly what the page has announced.
    w.progress.skipTopics(keys.slice(0, at + 1))
    expect(Object.keys(w.progress.progressState.ideas!).sort()).toEqual([...later.known].sort())
    expect(startAfter(w, keys.slice(at), 0).detour).toEqual([])
    const last = topicsAhead(w, 'cs-structures')
    expect(startAfter(w, last, last.length)).toEqual({ key: undefined, detour: [], known: last })
  })

  it('are never announced twice', () => {
    const w = published()
    const keys = order(w, 'calculus')
    for (const n of keys.keys()) {
      const { key, detour, known } = startAfter(w, keys, n)
      expect(key).toBe(keys[n])
      expect(detour.filter((row) => known.includes(row))).toEqual([])
    }
  })

  it('leave the learner in the course that needs a longer detour', () => {
    const w = published()
    const keys = order(w, 'calculus')
    w.progress.startAt('calculus', keys.slice(0, 1), new Map(), keys[1])
    const seen: string[] = []
    while (seen.length < 20) {
      const key = nextLesson(w)!
      expect(neededFor(w, key) ?? courseOf(key)).toBe('calculus')
      pass(w, key.split(':')[1]!)
      seen.push(courseOf(key))
    }
    expect(seen.filter((course) => course !== 'calculus').length).toBeGreaterThan(2)
  })

  it('leave the learner in the course where they wanted to start', () => {
    const cs = 'computer-science'
    // At the very beginning of a course nothing is skipped.
    for (const place of [0, 1, 3]) {
      const w = published()
      for (const key of order(w).slice(0, 4)) pass(w, key.split(':')[1]!)
      const keys = order(w, 'calculus')
      w.progress.startAt('calculus', keys.slice(0, place), new Map(), keys[place])
      for (let n = 0; n < 6; n++) {
        const key = nextLesson(w)!
        expect(neededFor(w, key) ?? courseOf(key)).toBe('calculus')
        pass(w, key.split(':')[1]!)
      }
      // One look back into the first course is enough, because the learner has settled there before.
      pass(w, order(w)[4]!.split(':')[1]!)
      expect(courseOf(nextLesson(w)!)).toBe(cs)
    }
  })

  /** On the next day the learner misses the check, which brings its topic from the start. */
  function miss(w: Workspace) {
    day(1)
    while (w.rounds.open()?.kind !== 'check')
      if (w.rounds.step()) w.rounds.answer(true)
      else w.rounds.begin()
    const { key } = w.rounds.step()!
    expect(w.rounds.answer(false)).toBe('open')
    expect(w.rounds.step()).toEqual({ key, kind: 'lesson' })
    return key
  }

  it('stay in their course when one of them turns out to be new', () => {
    const w = published()
    for (const key of order(w).slice(0, 4)) pass(w, key.split(':')[1]!)
    const keys = order(w, 'school-math').slice(0, 4)
    w.progress.startAt('school-math', keys.slice(0, 3), new Map(), keys[3])
    expect(nextLesson(w)).toBe(keys[3])
    expect(keys.slice(0, 3)).toContain(miss(w))
    // The end of the round must not say that everything was still there.
    expect(w.rounds.result()).toMatchObject({ asked: 5, right: 4 })
  })

  it('leave the learner in the course that builds on them when one turns out to be new', () => {
    const [cs, structures] = ['computer-science', 'cs-structures']
    const units = module(structures)!.units!.map((unit) => structures + ':' + unit.id)
    for (const [skipped, learned] of [
      [1000, 1],
      [1000, 2],
      [1000, 3],
      [30, 5],
    ] as const) {
      const w = published()
      const learn = (key: string) => {
        w.progress.solveUnit(courseOf(key), key.split(':')[1]!)
        if (courseOf(key) !== structures) pass(w, key.split(':')[1]!)
      }
      order(w, 'school-society').slice(0, 4).forEach(learn)
      const topics = order(w)
      const place = Math.min(skipped, topics.length)
      const { key: begin } = startAfter(w, topics, place)
      w.progress.startAt(cs, topics.slice(0, place), new Map(), begin)
      if (begin) learn(begin)
      units.slice(0, learned).forEach(learn)
      const next = units[learned]
      expect(nextLesson(w)).toBe(next)
      const missed = miss(w)
      expect(courseOf(missed)).toBe(cs)
      // The page tells what this topic is good for.
      expect(neededFor(w, missed)).toBe(structures)
      learn(missed)
      w.rounds.taught(missed)
      expect(nextLesson(w)).toBe(next)
      expect(w.progress.progressState.homes!.pop()!.course).toBe(structures)
      day(0)
    }
  })

  it('belong to the course that needs them, together with what has to come before', () => {
    const [structures, algorithms] = ['cs-structures', 'cs-algorithms']
    expect(module(algorithms)!.requires).toContain(structures)
    const { document, add } = dividedCurriculum()
    add()
    // This topic of the computer course needs something from another subject.
    for (const row of [...document.lessons, ...document.skills])
      if (row.id === 'input-output') row.prerequisiteSkillIds = ['program', 'school-counting']
    const { w } = create(document)
    w.progress.startAt('computer-science', order(w).slice(0, 1), new Map(), order(w)[1], structures)
    expect(nextLesson(w)).toBe('school-math:school-counting')
    expect(neededFor(w, 'school-math:school-counting')).toBe(structures)
    expect(neededFor(w, 'school-math:school-addition')).toBeUndefined()

    // A degree course can build on another one too, and its topics have small lessons.
    const { w: other } = create(document)
    other.progress.startAt(structures, [topic], new Map(), undefined, algorithms)
    expect(neededFor(other, topic)).toBeUndefined()
    other.progress.answerIdea(topic, false)
    expect(nextLesson(other)).toBe(alpha)
    expect(neededFor(other, alpha)).toBe(algorithms)
    for (const id of ['contract/alpha', 'contract/beta', 'contract'])
      other.progress.solveUnit(structures, id)
    expect(courseOf(nextLesson(other)!)).toBe(algorithms)
  })

  it('bring the learner back to the place that they had chosen in another course', () => {
    // Whoever opens a topic of this course again wants to go back. The topic can also be one that they have skipped.
    for (const place of [0, 2]) {
      const w = published()
      const topics = order(w, 'school-society')
      w.progress.startAt('school-society', topics.slice(0, 2), new Map(), topics[2])
      for (const { id } of module('cs-structures')!.units!.slice(0, 3))
        w.progress.solveUnit('cs-structures', id)
      expect(courseOf(nextLesson(w)!)).toBe('cs-structures')
      expect(neededFor(w, topics[place]!)).toBeUndefined()
      pass(w, topics[place]!.split(':')[1]!)
      expect(courseOf(nextLesson(w)!)).toBe('school-society')
    }
  })

  it('have no date of their own when the plan does not need them', () => {
    const w = published()
    w.progress.startAt('computer-science', order(w).slice(0, 10), new Map())
    expect(daysToQuestion(w, Date.now())).toBe(1)
    w.progress.setLearningGoal(['school-counting'])
    expect(daysToQuestion(w, Date.now())).toBeUndefined()
    pass(w, 'school-counting')
    expect(nextLesson(w)).toBeUndefined()
    expect(daysToQuestion(w, Date.now())).toBe(1)
    day(1)
    w.progress.answerIdea('school-math:school-counting', true)
    const { due } = w.progress.progressState.ideas!['school-math:school-counting']!
    expect(due).toBe(morning(Date.now(), daysToQuestion(w, Date.now())))
    expect(due).toBeGreaterThan(morning(Date.now(), 1))
    // Whoever has left a question open for days meets it tomorrow.
    expect(daysToQuestion(w, due + 3 * DAY)).toBe(1)
    // A lesson that a new version has taken away says nothing.
    w.progress.progressState.ideas!['school-math:gone'] = idea()
    expect(daysToQuestion(w, Date.now())).toBeGreaterThan(1)
  })

  it('let the course go on that needs them', () => {
    const w = published()
    const biology = order(w, 'biology')
    w.progress.toggleSelection(biology.map((key) => key.split(':')[1]!))
    // Now only the topics about life are missing.
    w.progress.skipTopics(order(w, 'school-measurement'))
    const [first] = biology
    const needed = startAfter(w, biology, 0).detour
    const topics = topicsAhead(w, 'school-life')
    expect(topics.slice(0, needed.length)).toEqual(needed)
    expect(topics.length).toBeGreaterThan(needed.length)
    // As long as the first lesson of biology needs one of these topics, the learner starts there.
    needed.forEach((key, place) => expect(startAfter(w, topics, place).key).toBe(key))
    // The others come when biology needs them.
    for (const place of [needed.length, topics.length - 1]) {
      const { key, known } = startAfter(w, topics, place)
      expect(key).toBe(first)
      expect(known).toHaveLength(place)
    }
    w.progress.startAt('school-life', topics.slice(0, -1), new Map(), first, 'biology')
    expect(nextLesson(w)).toBe(first)
    // This was only a detour. Without the plan the learner goes on with biology too.
    w.progress.clearTargetLessons()
    expect(nextLesson(w)).toBe(first)
  })

  it('make no subject of their own out of what a finished course needed', () => {
    for (const learned of [false, true]) {
      const w = published()
      w.progress.startAt('calculus', order(w, 'calculus'), new Map())
      const { ideas = {} } = w.progress.progressState
      expect(new Set(Object.keys(ideas).map(courseOf)).size).toBeGreaterThan(2)
      if (learned) for (const row of Object.values(ideas)) delete row.assumed
      // The next subject builds on this one. Nobody has asked for the rest of the school subjects.
      expect(module(courseOf(nextLesson(w)!))?.requires).toContain('calculus')
      // Somebody who has gone on there by themselves goes on with that.
      const ids = topicsAhead(w, 'school-geometry').map((key) => key.split(':')[1]!)
      const more = ids.find((id) => w.progress.getLessonState(id) === 'ready')!
      pass(w, more)
      expect(courseOf(nextLesson(w)!)).toBe('school-geometry')
    }
  })
})

describe('the texts to keep offline', () => {
  it('belong to the next step, the plan and everything started', () => {
    const w = published()
    // A new learner needs only the course of the first lesson.
    expect(learnersCourses(w)).toHaveLength(1)
    w.progress.setLearningGoal(['bio-cell'])
    w.progress.toggleModule('ee-two-port')
    const planned = learnersCourses(w)
    expect(planned).toHaveLength(3)
    expect(planned).toEqual(
      expect.arrayContaining([
        'school-life',
        w.catalog.getLessonModule('bio-cell')!.courseId,
        'ee-two-port',
      ]),
    )
    // A course outside the plan still has something to repeat. An unknown course has no texts.
    pass(w, 'program')
    w.progress.progressState.ideas = {
      ...w.progress.progressState.ideas,
      'cs-pipelines:any': idea(),
      'removed-course:any': idea(),
    }
    expect(learnersCourses(w)).toEqual(
      expect.arrayContaining([...planned, 'computer-science', 'cs-pipelines']),
    )
    expect(learnersCourses(w)).not.toContain('removed-course')
  })

  it('hold the next topics of each course and all topics with a date', () => {
    const { w } = divided({ selectedModules: ['cs-structures'], solvedUnits: [alpha] })
    const texts = learnersTexts(w)
    expect(texts).toEqual(expect.arrayContaining(['cs-structures', topic]))
    expect(texts.length).toBeLessThan(20)
    // Of the skipped topics only the next ones will be asked about soon.
    const { units = [] } = curriculum.degreeModules!.find((row) => row.id === 'cs-structures')!
    w.progress.skipTopics(units.slice(1, 60).map((unit) => 'cs-structures:' + unit.id))
    const later = learnersTexts(w)
    expect(later.length).toBeLessThan(28)
    expect(later).toContain('cs-structures:' + units[59]!.id)
    expect(later).not.toContain('cs-structures:' + units[30]!.id)
  })
})
