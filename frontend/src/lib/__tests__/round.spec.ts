// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { curriculum } from '../../content'
import type { CurriculumDocument } from '../../content/model'
import { definitionCards, degreeCards } from '../flashcardEngine'
import { flashcards } from '../flashcards'
import type { LearningProgress } from '../learningEngine'
import { morning, rules, type Idea } from '../memory'
import {
  courseOf,
  learnersCourses,
  learnersTexts,
  lessonPage,
  neededFor,
  nextLesson,
  planRound,
  questionsOf,
} from '../round'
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
    const look = () => {
      const lessons = w.catalog.getOrderedCourseLessons('school-society')
      pass(w, lessons.find(({ id }) => w.progress.getLessonState(id) === 'ready')!.id)
      return nextLesson(w)!
    }
    expect(look()).toBe(next)
    expect(look()).toBe(next)
    // Three lessons are more than a look. The learner stays there.
    expect(courseOf(look())).toBe('school-society')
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
  })
})
