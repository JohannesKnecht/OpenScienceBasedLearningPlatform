// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { ZodError } from 'zod'
import { curriculum } from '../../content'
import { decode, encode, parseBackup } from '../../public/transfer'
import { flashcards } from '../flashcards'
import { rateFlashcard, readFlashcardSchedule } from '../flashcardEngine'
import { type LearningProgress } from '../learningEngine'
import { selectStudyStep, studyPlan } from '../studySession'
import { acceptsAnswer, misspelled } from '../answers'
import { courseStatus } from '../programCourse'
import { createLearningWorkspace } from '../workspace'

const now = new Date(2026, 8, 29, 12).getTime()
const tomorrow = now + 86_400_000
const unitId = 'ee-estimation'
const first = 'module:ee-estimation:1'
const reviewed = rateFlashcard({}, first, 'easy', now, flashcards)

function create(state: Partial<LearningProgress> | null = null) {
  return createLearningWorkspace({
    curriculum,
    learning: { load: () => state, save() {} },
    flashcards: { cards: flashcards, persistence: { load: () => ({}), save: () => true } },
  })
}

describe('university modules', () => {
  it('preserves legacy case credit, rotates between fields and schedules every solved problem independently', () => {
    const current = curriculum.degreeModules!.find((m) => m.id === 'cs-structures')!
    const w = create({
      completedModules: [current.id],
      selectedModules: [current.id, 'ee-two-port'],
    })
    const status = () => courseStatus(current, w.progress.progressState)
    expect(status().done).toBe(false)
    expect(status().caseStudied).toBe(true)
    const plan = studyPlan(w, {}, now)
    const opening = current.units![0]!
    expect(opening.id).toBe('contract')
    expect(opening.cards.length).toBeGreaterThanOrEqual(6)
    expect(plan.fresh.map((c) => c.id)).toEqual(
      opening.cards.map((_, i) => `unit:cs-structures:contract:${i + 1}`),
    )
    const unit = status().next!
    w.progress.solveUnit(current.id, unit.id)
    w.progress.solveUnit(current.id, unit.id)
    expect(status().solved).toBe(1)
    expect(studyPlan(w, {}, now).nextModule?.id).toBe('ee-two-port')
    const key = 'cs-structures:contract'
    const due = w.progress.progressState.unitReviews![key]!.dueAt
    w.progress.clearTargetLessons()
    w.progress.setDailyLessonGoal(0)
    expect(selectStudyStep(w, {}, due)).toMatchObject({ kind: 'exercise', key })
    w.progress.reviewUnit(key, false, due)
    expect(w.progress.progressState.unitReviews![key]!.dueAt).toBeGreaterThan(due)
    expect(w.progress.progressState.unitReviews![key]!.memory?.reps).toBe(2)
    expect(w.progress.progressState.unitReviews![key]!.dueAt).toBeLessThan(due + 86400000)
    w.progress.resetProgress()
    expect(status().solved).toBe(0)
    expect(w.progress.progressState.unitReviews).toEqual({})
  })
  it('adds prerequisites once, studies shared foundations first and keeps other fields', () => {
    const w = create({ selectedModules: ['school-grade-0'] })
    w.progress.addCoursePath('cs-pipelines')
    w.progress.addCoursePath('cs-pipelines')
    const keys = w.progress.selectedModules.value.map((m) => m.id)
    expect(keys).toEqual(
      expect.arrayContaining([
        'school-grade-0',
        'cs-number-systems',
        'cs-pipelines',
        'cs-machine',
        'cs-datapath',
        'cs-sequential',
      ]),
    )
    expect(new Set(keys).size).toBe(keys.length)
    expect(studyPlan(w, {}, now).nextModule?.id).toBe('school-grade-0')
    w.progress.toggleModule('school-grade-0')
    expect(studyPlan(w, {}, now).nextModule).toBeUndefined()
    expect(studyPlan(w, {}, now).nextLesson?.id).toBe('program')
  })

  it('accepts equivalent phone input and preserves exact long integers', () => {
    const accepts = (input: string, answer: string, task = '') =>
      acceptsAnswer({ task, answers: [answer], solution: '' }, input)
    expect(accepts(' −0,50 ', '-0.5')).toBe(true)
    expect(accepts('.4', '0.40')).toBe(true)
    expect(accepts('1/2', '0.5')).toBe(false)
    expect(accepts('9007199254740993', '9007199254740992')).toBe(false)
    expect(accepts('1.5 cm', '1.5')).toBe(false)
    expect(accepts('', '0')).toBe(false)
    // The question names the letter, the thing that is counted or the unit.
    expect(accepts('a = 0,5', '0.5', 'What is $a$?')).toBe(true)
    expect(accepts('b=0.5', '0.5', 'What is $a$?')).toBe(false)
    expect(accepts('- 20 pages', '-20', 'What is the change in the pages left?')).toBe(true)
    expect(accepts('1 page', '1', 'How many pages are left?')).toBe(true)
    expect(accepts('5 mV', '5', 'What is the voltage in V?')).toBe(false)
    expect(accepts('5 V', '5', 'What is the voltage in V?')).toBe(true)
    expect(accepts('40 %', '40', 'How many % of them are red?')).toBe(true)
    expect(accepts('2/4', '1/2', 'Write it as short as possible.')).toBe(false)
    expect(accepts('Four.', '4')).toBe(true)
    expect(accepts('a queue', 'queue')).toBe(true)
    expect(accepts('A', 'a')).toBe(true)
  })
  it('tells a slip in the spelling from another answer', () => {
    const slips = ['algoritm', 'algorithmm', 'Algorithn', 'the algorithms']
    expect(slips.filter((input) => !misspelled(['algorithm'], input))).toEqual([])
    const others = ['algorithm', 'algebra', 'logarithm', '']
    expect(others.filter((input) => misspelled(['algorithm'], input))).toEqual([])
    expect(misspelled(['cat', 'x = 5'], 'cut')).toBe(false)
    expect(misspelled(['x = 5'], 'x = 6')).toBe(false)
  })

  it('prioritizes selected prerequisites and alternates without awarding mastery for self-checks', () => {
    const child = curriculum.degreeModules!.find((unit) => unit.requires.includes(unitId))!
    const w = create({ selectedModules: [child.id, unitId] })
    expect(studyPlan(w, {}, now).nextModule?.id).toBe(unitId)
    const units = curriculum.degreeModules!.find((m) => m.id === unitId)!.units!
    expect(studyPlan(w, {}, now).plannedFresh[0]?.id).toBe(
      'unit:' + unitId + ':' + units[0]!.id + ':1',
    )
    w.progress.toggleSelection(['program', 'input-output'])
    w.progress.completeModule(unitId)
    w.progress.completeModule(unitId)
    expect(w.progress.masteredSkillCount.value).toBe(0)
    expect(w.progress.progressState.xp).toBe(0)
    expect(w.progress.progressState.completedModules).toEqual([unitId])
    expect(w.progress.recentActivity(1)[0]?.answers).toBe(1)
    for (const u of units) w.progress.solveUnit(unitId, u.id)
    expect(studyPlan(w, reviewed, now).nextLesson?.id).toBe('program')
    const bank = w.catalog.getAssessment('program-check')!
    w.progress.completeAssessment(bank.id, {
      passed: true,
      correctCount: 2,
      totalCount: 2,
      itemResults: bank.items
        .slice(0, 2)
        .map(({ id, skillId }) => ({ itemId: id, skillId, correct: true })),
    })
    expect(studyPlan(w, reviewed, now).nextModule?.id).toBe(child.id)
  })

  it('round-trips module progress and FSRS data through a real transfer and supports reset', async () => {
    const w = create()
    w.progress.toggleModule(unitId)
    w.progress.completeModule(unitId)
    w.progress.startDailyLesson('module:' + unitId, now)
    w.progress.solveUnit('cs-structures', 'stack')
    const snapshot = {
      format: 'osblp-1',
      created: new Date().toISOString(),
      learning: w.progress.progressState,
      cards: reviewed,
    }
    const restored = await decode(await encode(JSON.stringify(snapshot)))
    const copy = create(restored.learning)
    const deck = readFlashcardSchedule(
      { getItem: () => JSON.stringify(restored.cards) },
      flashcards,
    )
    expect(deck).toEqual(reviewed)
    expect(copy.progress.progressState.unitReviews).toEqual(w.progress.progressState.unitReviews)
    expect(copy.progress.progressState.solvedUnits).toEqual(['cs-structures:stack'])
    expect(copy.progress.progressState.dailyLesson?.key).toBe('module:' + unitId)
    expect(copy.progress.selectedModules.value.map((m) => m.id)).toEqual([unitId])
    expect(selectStudyStep(copy, deck, now).kind).toBe('card')
    expect(studyPlan(copy, deck, tomorrow).plannedFresh[0]?.id).toMatch(/^unit:ee-estimation:/)
    copy.progress.resetProgress()
    expect(copy.progress.progressState.completedModules).toEqual([])
    expect(copy.progress.selectedModules.value).toEqual([])
    expect(copy.progress.progressState.lastStudyFormat).toBeUndefined()
    const invalid = {
      ...snapshot,
      learning: { ...snapshot.learning, selectedModules: ['__proto__'] },
    }
    expect(() => parseBackup(JSON.stringify(invalid))).toThrow(ZodError)
  })

  it('ignores unknown modules and duplicate IDs from a previous catalog', () => {
    const w = create({
      selectedModules: ['unknown', unitId, unitId],
      completedModules: ['unknown'],
    })
    w.progress.completeModule('unknown')
    w.progress.toggleModule('unknown')
    expect(w.progress.progressState.selectedModules).toEqual([unitId])
    expect(w.progress.progressState.completedModules).toEqual([])
  })
})
