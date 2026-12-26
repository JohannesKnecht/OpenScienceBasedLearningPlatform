// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest'
import { definitionCards, degreeCards } from '../flashcardEngine'
import type { LearningProgress } from '../learningEngine'
import { morning, rules, type Ideas } from '../memory'
import { courseStatus } from '../programCourse'
import { courseOf } from '../goals'
import { lessonPage, questionsOf } from '../round'
import { createLearningWorkspace } from '../workspace'
import { dividedCurriculum } from './smallFixture'

const DAY = 86_400_000
const start = new Date(2026, 8, 7, 18).getTime()
const { document, add } = dividedCurriculum()
add()
const cards = [...definitionCards(document.lessons), ...degreeCards(document.degreeModules ?? [])]
const courses = document.degreeModules!.filter((row) => row.units).map((row) => row.id)
afterEach(() => vi.useRealTimers())

/** The same numbers for the same learner, so a failure can be repeated. */
function dice(seed: number) {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296
  }
}

/** Two tabs share one storage, as in a browser. */
function browser() {
  let saved: Partial<LearningProgress> | null = null
  const looks: (() => void)[] = []
  const open = () =>
    createLearningWorkspace({
      curriculum: document,
      learning: {
        load: () => structuredClone(saved),
        save: (snapshot) => {
          saved = structuredClone(snapshot)
        },
        watch: (changed) => looks.push(changed),
      },
      flashcards: { cards },
    })
  const tabs = [open(), open()]
  return {
    tabs,
    /** The tab hears that the other one has saved something. */
    look: (n: number) => looks[n]!(),
    reload(n: number) {
      tabs[n] = open()
      looks[n] = looks.pop()!
    },
  }
}
type Workspace = ReturnType<typeof browser>['tabs'][number]

/** Solve the lesson of a round alone, as its page does. */
function solve({ catalog, progress, rounds }: Workspace, key: string) {
  const [course, id] = key.split(':') as [string, string]
  const lesson = catalog.getCourse(course) && catalog.getLesson(id)
  if (course === 'module') progress.completeModule(id)
  else if (lesson) {
    const bank = catalog.getAssessment(lesson.assessmentId)!
    const items = bank.items.slice(0, bank.passRule.minCorrect)
    progress.completeAssessment(bank.id, {
      passed: true,
      correctCount: items.length,
      totalCount: items.length,
      itemResults: items.map((item) => ({ itemId: item.id, skillId: item.skillId, correct: true })),
    })
  } else progress.solveUnit(course, id)
  rounds.taught(key)
}

/** Somebody who has chosen nothing gets a lesson of another subject only for a reason. */
function staysOnCourse({ catalog, progress, rounds }: Workspace) {
  const { lesson, needed } = rounds.ahead()
  const state = progress.progressState
  if (!lesson || needed || progress.hasExplicitSelection.value) return true
  const begun = new Set(Object.keys(state.ideas ?? {}).map(courseOf))
  const finished = (id: string) => {
    const course = document.degreeModules!.find((row) => row.id === id)
    return course
      ? courseStatus(course, state).done
      : catalog
          .getOrderedCourseLessons(id)
          .every((row) => progress.getLessonState(row.id) === 'mastered')
  }
  return begun.has(courseOf(lesson)) || [...begun].every(finished)
}

/**
 * Somebody learns for weeks, takes breaks, errs, reloads the page, uses two tabs and changes the subject. Returns what
 * went wrong, and how much this person has learned.
 */
function live(seed: number, turns: number) {
  const random = dice(seed)
  const chance = (p: number) => random() < p
  const one = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)]!
  const talent = 0.35 + 0.6 * random()
  const { tabs, look, reload } = browser()
  const faults: string[] = []
  let now = start
  let before: Ideas = {}
  vi.setSystemTime(now)
  for (let turn = 0; turn < turns; turn++) {
    const must = (right: boolean, rule: string) => {
      if (!right) faults.push(`turn ${turn}: ${rule}`)
    }
    const n = chance(0.15) ? 1 : 0
    look(n)
    if (chance(0.06)) reload(n)
    const tab = tabs[n]!
    const { progress, rounds } = tab
    const ideas = () => progress.progressState.ideas ?? {}
    if (chance(0.04)) progress.toggleModule(one(courses))
    if (chance(0.02)) progress.toggleSelection([one(document.lessons).id])
    if (!rounds.step() && chance(0.5)) {
      now += one([0.2, 1, 1, 1, 1, 2, 5, 20, 60]) * DAY
      vi.setSystemTime(now)
    }

    const step = rounds.open()
    const round = rounds.current()!
    const asked = round.steps.filter((row) => row.kind === 'ask').map((row) => row.key)
    must(asked.length <= rules.alone, 'a round is short')
    must(new Set(asked).size === asked.length, 'a round asks once about each lesson')
    must(round.steps.filter((row) => row.kind === 'lesson').length <= 1, 'one lesson per round')
    must((round.dry ?? 0) <= rules.patience, 'something new comes after a while')
    must(staysOnCourse(tab), 'nobody changes the subject without a reason')
    if (!step) continue
    must(!!lessonPage(tab, step.key, true), 'each lesson has a page')

    const share = rounds.share()
    const known = ideas()[step.key]
    if (step.kind === 'lesson') {
      must(!known || !!known.again, 'a lesson is new or was too hard')
      // Now and then somebody leaves in the middle of a lesson.
      if (chance(0.2)) continue
      solve(tab, step.key)
      must(ideas()[step.key]?.due === morning(now, 1), 'the first question comes on the next day')
    } else {
      must(!!known, 'a question belongs to something that the learner has solved')
      must(questionsOf(tab, step.key).length > 0, 'there is a question for each lesson')
      const shown = { key: step.key, at: round.at, done: round.done }
      if (chance(0.05)) {
        look(1 - n)
        tabs[1 - n]!.rounds.answer(chance(talent), shown)
        look(n)
        must(
          !rounds.answer(chance(talent), shown),
          'a second answer in the first tab changes no date',
        )
      } else rounds.answer(chance(talent), shown)
    }
    must(rounds.share() <= 1, 'the bar has an end')
    must(rounds.current()!.at !== round.at || rounds.share() >= share, 'the bar never goes back')
    for (const [key, idea] of Object.entries(ideas())) {
      must(idea.gap >= 1 && idea.gap <= rules.longest, 'a gap has limits: ' + key)
      must(idea.last <= now && idea.due > idea.last, 'the next question comes later: ' + key)
      must(idea.due <= morning(now, rules.longest), 'no question gets lost: ' + key)
    }
    for (const [key, { asked: count }] of Object.entries(before))
      must((ideas()[key]?.asked ?? -1) >= count, 'nothing that was learned is lost: ' + key)
    before = JSON.parse(JSON.stringify(ideas()))
  }
  return { faults, learned: Object.keys(before).length }
}

it.each([1, 2, 3, 4, 5, 6, 7, 8])('keeps the rounds in order for learner %i', (seed) => {
  vi.useFakeTimers({ toFake: ['Date'] })
  const { faults, learned } = live(seed, 120)
  expect(faults).toEqual([])
  expect(learned).toBeGreaterThan(5)
})
