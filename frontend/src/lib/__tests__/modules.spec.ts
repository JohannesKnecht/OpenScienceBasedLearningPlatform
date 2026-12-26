// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { ZodError } from 'zod'
import { curriculum } from '../../content'
import { decode, encode, parseBackup } from '../../public/transfer'
import { flashcards } from '../flashcards'
import { type LearningProgress } from '../learningEngine'
import { nextLesson } from '../round'
import { acceptsAnswer, misspelled } from '../answers'
import { courseStatus } from '../programCourse'
import { createLearningWorkspace } from '../workspace'

const unitId = 'ee-estimation'

function create(state: Partial<LearningProgress> | null = null) {
  return createLearningWorkspace({
    curriculum,
    learning: { load: () => state, save() {} },
    flashcards: { cards: flashcards },
  })
}

describe('university modules', () => {
  it('preserves legacy case credit, rotates between fields and gives every solved lesson a date', () => {
    const current = curriculum.degreeModules!.find((m) => m.id === 'cs-structures')!
    const w = create({
      completedModules: [current.id],
      selectedModules: [current.id, 'ee-two-port'],
    })
    const status = () => courseStatus(current, w.progress.progressState)
    expect(status().done).toBe(false)
    expect(status().caseStudied).toBe(true)
    expect(status().next!.id).toBe('contract')
    expect(nextLesson(w)).toBe('cs-structures:contract')
    w.progress.solveUnit(current.id, 'contract')
    const ideas = () => w.progress.progressState.ideas!
    const { due } = ideas()['cs-structures:contract']!
    w.progress.solveUnit(current.id, 'contract')
    expect(status().solved).toBe(1)
    expect(ideas()['cs-structures:contract']!.due).toBe(due)
    // The case study that was solved in an earlier version has a date too.
    expect(Object.keys(ideas()).sort()).toEqual(['cs-structures:contract', 'module:cs-structures'])
    expect(nextLesson(w)).toBe('ee-two-port:node-balance')
    w.progress.resetProgress()
    expect(status().solved).toBe(0)
    expect(ideas()).toEqual({})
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
    // A course in the field comes only after the base course that it builds on.
    expect(nextLesson(w)).toMatch(/^school-grade-0:/)
    w.progress.toggleModule('school-grade-0')
    expect(nextLesson(w)).toBe('computer-science:program')
  })
  it('adds every course of a study program and keeps other choices', () => {
    const w = create()
    w.progress.setLearningGoal(['program'])
    const field = w.catalog.getTrack('field-physics')!
    const allModules = w.catalog.curriculum.degreeModules!.filter((m) => m.fieldId === field.id)
    const allLessons = w.catalog
      .getTrackCourses(field.id)
      .flatMap((c) => w.catalog.getOrderedCourseLessons(c.id).map((l) => l.id))
    w.progress.toggleProgram(field.id)
    expect(w.progress.programSelection(field.id)).toMatchObject({
      selected: field.courseIds.length + allModules.length,
      total: field.courseIds.length + allModules.length,
      all: true,
    })
    expect(w.progress.targetLessonIds.value).toEqual(expect.arrayContaining(allLessons))
    expect(w.progress.selectedModules.value.map((m) => m.id).sort()).toEqual(
      allModules.map((m) => m.id).sort(),
    )
    expect(nextLesson(w)).toBeDefined()
    // Without one of its courses the program is no longer complete. Adding it again brings back the whole.
    w.progress.toggleModule(allModules[0]!.id)
    expect(w.progress.programSelection(field.id).all).toBe(false)
    w.progress.toggleProgram(field.id)
    expect(w.progress.programSelection(field.id).all).toBe(true)
    w.progress.toggleProgram(field.id)
    expect(w.progress.targetLessonIds.value).toEqual(['program'])
    expect(w.progress.selectedModules.value).toEqual([])
  })

  it('reads groups of digits, decimals and pairs of numbers as the author meant them', () => {
    const accepts = (input: string, ...answers: string[]) =>
      acceptsAnswer({ task: 'How many codes are there?', answers }, input)
    // English and German separate the groups of a large number with different signs.
    for (const input of ['10000', '10,000', '10.000', '10 000', '10’000', '10,000 codes'])
      expect(accepts(input, '10000')).toBe(true)
    for (const list of [['10000', '10,000'], ['10,000'], ['10.000']]) {
      expect(accepts('10000', ...list)).toBe(true)
      expect(accepts('10', ...list)).toBe(false)
      expect(accepts('10,0', ...list)).toBe(false)
    }
    expect(accepts('4', '4000000', '4,000,000')).toBe(false)
    expect(accepts('10,000', '10')).toBe(false)
    expect(accepts('1.365', '1365')).toBe(true)
    expect(accepts('1365', '1.365', '1,365')).toBe(false)
    expect(accepts('0,125', '0.125')).toBe(true)
    expect(accepts('0.1250', '0.125')).toBe(true)
    expect(accepts('34', '34.000', '34')).toBe(true)
    // Two numbers are no decimal number.
    expect(accepts('84,80', '84, 80', '84,80')).toBe(true)
    expect(accepts('84.8', '84, 80', '84,80')).toBe(false)
    // A program that shows 3.0 does not show 3.
    expect(accepts('3.0', '3.0')).toBe(true)
    for (const input of ['3', '3.', '3.00', 'three']) expect(accepts(input, '3.0')).toBe(false)
    expect(accepts('3', '3.0', '3')).toBe(true)
  })

  it('accepts equivalent phone input and preserves exact long integers', () => {
    const accepts = (input: string, answer: string, task = '') =>
      acceptsAnswer({ task, answers: [answer] }, input)
    expect(accepts(' −0,50 ', '-0.5')).toBe(true)
    expect(accepts('.40', '0.4')).toBe(true)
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
    // Somebody who counts how often it happens types a number or a word.
    for (const input of ['1', 'one', 'once', 'einmal']) expect(accepts(input, 'Once.')).toBe(true)
    expect(accepts('2', 'Once.')).toBe(false)
    expect(accepts('A', 'a')).toBe(true)
    // Nothing is a number only where the question asks how many.
    const roots = 'How many real square roots does $-9$ have?'
    for (const input of ['0', 'zero', 'none']) expect(accepts(input, 'None.', roots)).toBe(true)
    expect(accepts('keine', '0', 'Wie viele Dateien bleiben übrig?')).toBe(true)
    expect(accepts('0', 'None', 'The search finds nothing. Does it return `0` or `None`?')).toBe(
      false,
    )
    expect(accepts('2', 'None', roots)).toBe(false)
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
    const units = curriculum.degreeModules!.find((m) => m.id === unitId)!.units!
    expect(nextLesson(w)).toBe(unitId + ':' + units[0]!.id)
    w.progress.toggleSelection(['program', 'input-output'])
    w.progress.completeModule(unitId)
    w.progress.completeModule(unitId)
    expect(w.progress.masteredSkillCount.value).toBe(0)
    expect(w.progress.progressState.xp).toBe(0)
    expect(w.progress.progressState.completedModules).toEqual([unitId])
    expect(Object.values(w.progress.progressState.dailyActivity!)).toEqual([
      { cards: 0, answers: 1 },
    ])
    for (const u of units) w.progress.solveUnit(unitId, u.id)
    expect(nextLesson(w)).toBe('computer-science:program')
    const bank = w.catalog.getAssessment('program-check')!
    w.progress.completeAssessment(bank.id, {
      passed: true,
      correctCount: 2,
      totalCount: 2,
      itemResults: bank.items
        .slice(0, 2)
        .map(({ id, skillId }) => ({ itemId: id, skillId, correct: true })),
    })
    expect(nextLesson(w)!.split(':')[0]).toBe(child.id)
  })

  it('takes the progress of a course to another device and supports a reset', async () => {
    const w = create()
    w.progress.toggleModule(unitId)
    w.progress.completeModule(unitId)
    w.progress.solveUnit('cs-structures', 'stack')
    w.rounds.begin()
    const snapshot = {
      format: 'osblp-1',
      created: new Date().toISOString(),
      learning: w.progress.progressState,
      cards: {},
    }
    const restored = await decode(await encode(JSON.stringify(snapshot)))
    const copy = create(restored.learning)
    expect(copy.progress.progressState.ideas).toEqual(w.progress.progressState.ideas)
    expect(copy.progress.progressState.solvedUnits).toEqual(['cs-structures:stack'])
    expect(copy.progress.selectedModules.value.map((m) => m.id)).toEqual([unitId])
    expect(copy.rounds.step()).toEqual(w.rounds.step())
    expect(copy.rounds.ahead().lesson).toMatch(/^ee-estimation:/)
    copy.progress.resetProgress()
    expect(copy.rounds.current()).toBeUndefined()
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
