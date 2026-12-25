import { describe, expect, it } from 'vitest'
import { curriculum } from '../../content'
import { fillCurriculum, OUTLINES, splitCurriculum, withOwners } from '../../content/split'
import { validateCurriculum } from '../../content/validate'
import type { CourseUnit } from '../../content/model'
import { checkedCard, definitionCards, degreeCards, rateFlashcard } from '../flashcardEngine'
import type { LearningProgress } from '../learningEngine'
import { courseStatus } from '../programCourse'
import {
  laterProblem,
  lessonAfter,
  lessonOf,
  playable,
  solvedInRow,
  solvedRows,
  stepCard,
  stepCardIds,
} from '../smallLessons'
import { selectStudyStep, studyPlan } from '../studySession'
import { createLearningWorkspace } from '../workspace'
import { dividedCurriculum, rows } from './smallFixture'

const learning = { load: () => null, save: () => {} }
function fresh(state: Partial<LearningProgress> | null = null) {
  const { document, add } = dividedCurriculum()
  add()
  const cards = [...definitionCards(document.lessons), ...degreeCards(document.degreeModules ?? [])]
  return createLearningWorkspace({
    curriculum: document,
    learning: { load: () => state, save: () => {} },
    flashcards: { cards, persistence: { load: () => ({}), save: () => true } },
  })
}
type Workspace = ReturnType<typeof fresh>
const problem31 = { task: 'Addiere 1 und 30.', answers: ['31'], solution: '31' }
function pass(w: Workspace, id: string) {
  const bank = w.catalog.getAssessment(w.catalog.getLesson(id)!.assessmentId)!
  const items = bank.items.slice(0, bank.passRule.minCorrect)
  w.progress.completeAssessment(bank.id, {
    passed: true,
    correctCount: items.length,
    totalCount: items.length,
    itemResults: items.map((item) => ({ itemId: item.id, skillId: item.skillId, correct: true })),
  })
}

describe('texts of small lessons', () => {
  it('stand in files of their own, and the index knows only the length of a row', () => {
    const { document, add } = dividedCurriculum()
    validateCurriculum(document)
    add()
    const { index, chunks } = splitCurriculum(document)
    const early = createLearningWorkspace({
      curriculum: index,
      content: {} as never,
      learning,
    }).catalog
    expect(early.getRow(rows.program)).toMatchObject({ size: 3 })
    expect(early.getRow(rows.contract)).toMatchObject({ size: 3 })
    expect(JSON.stringify(index)).not.toContain('Small alpha')

    const files = withOwners(index, chunks)
    const owners = files.flatMap((file) => file.owners)
    expect(new Set(owners).size).toBe(owners.length)
    expect(owners).toEqual(expect.arrayContaining(Object.values(rows)))
    // A saved list of files names each row by its number alone.
    expect(JSON.stringify(chunks.map(({ owners, rows }) => ({ owners, rows })))).not.toContain(
      rows.contract,
    )

    const outline = files.find((file) => file.owners.includes('cs-structures'))!
    fillCurriculum(index, outline.part)
    const row = early.getRow(rows.contract)!
    expect(row.steps!.map((step) => step.title)).toEqual(['Small alpha', 'Small beta'])
    expect(row.steps![0]!.task).toBeUndefined()

    for (const { part } of JSON.parse(JSON.stringify(files))) fillCurriculum(index, part)
    expect(index).toEqual(document)
    expect(lessonOf(early, rows.contract + '/beta')).toMatchObject({
      id: 'contract/beta',
      answers: ['3'],
    })
  })

  it('come with cards of the published lesson that the app can check', () => {
    const { document, add } = dividedCurriculum()
    add()
    const wrong = ['The first one.', 'The last one.']
    const [unit, other] = document.degreeModules!.find((c) => c.id === 'cs-structures')!.units!
    const cards = [
      ['How many are two and one?', '3'],
      ['Which one counts?', 'The one in between.', wrong],
    ] as CourseUnit['cards']
    unit!.cards = other!.cards = cards
    const lesson = document.lessons.find((row) => row.id === 'program')!
    lesson.definitions = [{ term: 'program', meaning: '.', answer: 'Instructions.', wrong }]

    // The index knows the cards, and their texts arrive later.
    const { index, chunks } = splitCurriculum(document)
    const deck = [...definitionCards(index.lessons), ...degreeCards(index.degreeModules!)]
    const card = (id: string) => deck.find((row) => row.id === id)!
    expect(card('unit:cs-structures:contract:1').typed).toBe(false)
    for (const { part } of JSON.parse(JSON.stringify(chunks))) fillCurriculum(index, part)
    expect(card('unit:cs-structures:contract:1')).toMatchObject({ typed: true, keep: unit!.lesson })
    expect(card('unit:cs-structures:contract:2')).toMatchObject({ typed: false, wrong })
    expect(card('definition:program:program')).toMatchObject({
      typed: true,
      wrong,
      keep: lesson.sections[0]!.body[0],
    })
    // Nobody has looked yet whether learners can type the answers of the other lessons.
    expect(card(`unit:cs-structures:${other!.id}:1`)).not.toHaveProperty('typed')
    const fact = { id: 'x', kind: 'theorem', front: '?', back: '4', prerequisites: [] } as const
    expect(checkedCard({ ...fact, prerequisites: [] }, lesson)).toMatchObject({ typed: true })
    expect(checkedCard({ ...fact, prerequisites: [] })).not.toHaveProperty('typed')
  })

  it('must belong to the compiled courses', () => {
    const { document, banks, add } = dividedCurriculum()
    banks['cs-structures']!.contract!.steps.pop()
    expect(add).toThrow('Compile the courses again')
    delete document.lessons.find((row) => row.id === 'program')!.steps
    expect(document.lessons.some((row) => row.steps)).toBe(false)
  })

  it('are German as long as they belong to the present English version', () => {
    const { document, banks, add } = dividedCurriculum()
    const row = banks['cs-structures']!.contract!
    // The fixture shares its lessons between two courses.
    const [alpha, beta] = (row.steps = structuredClone(row.steps))
    Object.assign(alpha!, { checked: 'a1' })
    Object.assign(beta!, { checked: 'b2' })
    const { id: _id, ...texts } = alpha!
    const german = {
      ...texts,
      of: 'a1',
      title: 'Kleines Alpha',
      answers: ['2', 'zwei'],
      screens: [
        texts.screens![0]!,
        { ask: 'Wie viele Teile hat Alpha?', answers: ['2', 'zwei'], why: 'Zähle beide.' },
      ],
      reviews: [{ task: 'Addiere.', answers: ['einundzwanzig'], solution: '21' }, problem31],
    }
    const share = add({
      'cs-structures': { 'contract/alpha': german, 'contract/beta': { of: 'b1', title: 'Alt' } },
    })
    const steps = document.degreeModules!.find((c) => c.id === 'cs-structures')!.units![0]!.steps!
    expect(steps.map((step) => step.title)).toEqual(['Kleines Alpha', 'Small beta'])
    expect(steps[0]!.screens![1]).toMatchObject({ why: 'Zähle beide.', answers: ['2', 'zwei'] })
    // Whoever types the English word is right too.
    expect(steps[0]!.reviews![0]!.answers).toEqual(['einundzwanzig', '21'])
    expect(steps[0]).not.toHaveProperty('of')
    expect(share).toEqual({ 'computer-science': 0, 'cs-structures': 1 / 3 })
  })

  it('accept English words in the boxes of a German table and keep its other cells', () => {
    const { document, banks, add } = dividedCurriculum()
    const row = banks['cs-structures']!.contract!
    const [alpha] = (row.steps = structuredClone(row.steps))
    const { id: _id, ...texts } = alpha!
    const table = (head: string, cell: string, box: string[]) => [
      { ask: '?', fill: { head: ['a', head], rows: [[cell, box]] }, why: '.' },
    ]
    Object.assign(alpha!, { checked: 'a1', screens: table('state', 'door', ['open']) })
    const german = { ...texts, of: 'a1', screens: table('Zustand', 'Tür', ['offen']) }
    add({ 'cs-structures': { 'contract/alpha': german } })
    const [step] = document.degreeModules!.find((c) => c.id === 'cs-structures')!.units![0]!.steps!
    expect(step!.screens![0]!.fill).toEqual({
      head: ['a', 'Zustand'],
      rows: [['Tür', ['offen', 'open']]],
    })
  })

  it('leave the files of other courses as they are', () => {
    const { chunks } = splitCurriculum(structuredClone(curriculum))
    expect(chunks.some((chunk) => chunk.rows || chunk.part.rows)).toBe(false)
    expect(chunks[chunks.length - 1]!.owners).toEqual([OUTLINES])
  })
})

describe('progress in small lessons', () => {
  it('counts each one and all of them once the learner solves the last', () => {
    const keys = ['cs-structures:contract/alpha']
    expect(solvedInRow({ size: 3 }, solvedRows(keys).get(rows.contract))).toBe(1)
    keys.push('cs-structures:contract/beta')
    expect(solvedInRow({ size: 3 }, solvedRows(keys).get(rows.contract))).toBe(2)
    keys.push('cs-structures:contract')
    expect(solvedInRow({ size: 3 }, solvedRows(keys).get(rows.contract))).toBe(3)
    expect(solvedRows(keys).get(rows.contract)).toMatchObject({ whole: true, latest: 2 })
    // A reset starts a new list.
    expect(solvedRows([]).size).toBe(0)
  })

  it('leads through a course in order', () => {
    const w = fresh()
    const course = w.catalog.curriculum.degreeModules!.find((row) => row.id === 'cs-structures')!
    const status = () => courseStatus(course, w.progress.progressState)
    const total = course.units!.length + 2
    expect(status()).toMatchObject({ solved: 0, total, next: { id: 'contract/alpha' } })
    w.progress.solveUnit('cs-structures', 'contract/alpha')
    expect(status()).toMatchObject({ solved: 1, total, next: { id: 'contract/beta' } })
    w.progress.solveUnit('cs-structures', 'contract/beta')
    expect(status()).toMatchObject({ solved: 2, next: { id: 'contract' } })
    w.progress.solveUnit('cs-structures', 'contract')
    expect(status()).toMatchObject({ solved: 3, next: { id: course.units![1]!.id } })
  })

  it('keeps a lesson that the learner solved before its small lessons existed', () => {
    const w = fresh({ solvedUnits: ['cs-structures:contract', 'cs-structures:contract/gone'] })
    expect(w.progress.isUnitSolved('cs-structures:contract/alpha')).toBe(true)
    const course = w.catalog.curriculum.degreeModules!.find((row) => row.id === 'cs-structures')!
    expect(courseStatus(course, w.progress.progressState).solved).toBe(3)
    pass(w, 'program')
    expect(w.progress.isUnitSolved('computer-science:program/alpha')).toBe(true)
  })

  it('accepts only lessons that exist', () => {
    const w = fresh({
      solvedUnits: ['cs-structures:contract/alpha', 'cs-structures:none/alpha', 'x:y/z'],
    })
    expect(w.progress.progressState.solvedUnits).toEqual(['cs-structures:contract/alpha'])
    w.progress.solveUnit('cs-structures', 'none/alpha')
    // A whole base lesson needs its check of several questions.
    w.progress.solveUnit('computer-science', 'program')
    w.progress.solveUnit('computer-science', 'program/alpha')
    expect(w.progress.progressState.solvedUnits).toEqual([
      'cs-structures:contract/alpha',
      'computer-science:program/alpha',
    ])
    expect(w.progress.getLessonState('program')).not.toBe('mastered')
  })

  it('names the next lesson for free play', () => {
    const { catalog } = fresh()
    expect(lessonAfter(catalog, 'cs-structures:contract/alpha')).toBe('cs-structures:contract/beta')
    expect(lessonAfter(catalog, 'cs-structures:contract/beta')).toBe('cs-structures:contract')
    expect(lessonAfter(catalog, 'cs-structures:contract')).toBeUndefined()
    expect(playable(catalog, 'computer-science:program')).toMatchObject({
      id: 'program',
      lesson: catalog.getLesson('program')!.sections[0]!.body[0],
      can: 'Use both.',
    })
  })
})

describe('sessions with small lessons', () => {
  const day = new Date(2026, 8, 29, 9).getTime()

  it('teaches one step, asks for its cards and goes on with the same topic', () => {
    const w = fresh()
    w.progress.setLearningGoal(['program'])
    w.progress.toggleModule('cs-structures')
    let cards = {}
    const seen: string[] = []
    for (let n = 0; n < 40; n++) {
      const step = selectStudyStep(w, cards, day + n)
      if (step.kind === 'small') {
        seen.push(step.key)
        const plan = studyPlan(w, cards, day + n)
        w.progress.startDailyLesson(plan.key!, day + n, plan.replacePinned)
        if (step.key.includes('/'))
          w.progress.solveUnit(...(step.key.split(':') as [string, string]))
        else if (step.key === rows.program) pass(w, 'program')
        else w.progress.solveUnit('cs-structures', 'contract')
      } else if (step.kind === 'card') {
        seen.push(step.newCard ? 'card' : 'review')
        cards = rateFlashcard(cards, step.card.id, 'good', day + n, [step.card])
      } else {
        seen.push(step.kind)
        break
      }
    }
    // Three small lessons are the usual goal of a day.
    expect(seen.filter((name) => name !== 'card')).toEqual([
      rows.program + '/alpha',
      rows.program + '/beta',
      rows.program,
      'done',
    ])
    expect(seen.slice(0, 5)).toEqual([
      rows.program + '/alpha',
      'card',
      'card',
      rows.program + '/beta',
      'card',
    ])
  })

  it('asks for the cards of lessons that the learner played freely', () => {
    const w = fresh()
    w.progress.toggleModule('cs-structures')
    w.progress.solveUnit('cs-structures', 'contract/alpha')
    const step = selectStudyStep(w, {}, Date.now())
    expect(step).toMatchObject({
      kind: 'card',
      newCard: true,
      card: { id: 'unit:cs-structures:contract/alpha:1', front: 'What is alpha?' },
    })
  })

  it('brings another problem on each later day', () => {
    const w = fresh()
    const unit = lessonOf(w.catalog, 'cs-structures:contract/alpha') as CourseUnit
    expect([0, 1, 2].map((visit) => laterProblem(unit, visit).answers![0])).toEqual([
      '21',
      '31',
      '21',
    ])
    w.progress.solveUnit('cs-structures', 'contract/alpha')
    const due = w.progress.progressState.unitReviews!['cs-structures:contract/alpha']!.dueAt
    expect(studyPlan(w, {}, due).exercises).toMatchObject([
      { key: 'cs-structures:contract/alpha', unit: { answers: ['21'] } },
    ])
  })

  it('lets the app check a card whose answer is one word or that has wrong answers', () => {
    const { document, banks, add } = dividedCurriculum()
    const [alpha] = (banks['cs-structures']!.contract!.steps = structuredClone(
      banks['cs-structures']!.contract!.steps,
    ))
    alpha!.cards = [
      ['How many parts has alpha?', '2'],
      ['Why is alpha no beta?', 'It has two parts.', ['It has no part.', 'It is older.']],
      ['What is alpha?', 'The first idea.'],
    ]
    add()
    const { catalog } = createLearningWorkspace({ curriculum: document, learning })
    const card = (n: number) => stepCard(catalog, 'unit:cs-structures:contract/alpha:' + n)
    expect(card(1)).toMatchObject({ typed: true, keep: 'Keep alpha in mind.' })
    expect(card(2)).toMatchObject({ typed: false, wrong: ['It has no part.', 'It is older.'] })
    expect(card(3)).toMatchObject({ typed: false, wrong: undefined })
  })

  it('recognizes the cards before their texts are there', () => {
    const { document, add } = dividedCurriculum()
    add()
    const { index } = splitCurriculum(document)
    const { catalog } = createLearningWorkspace({
      curriculum: index,
      content: {} as never,
      learning,
    })
    const known = stepCardIds(index, [])
    expect(known('unit:cs-structures:contract/alpha:1')).toBe(true)
    expect(known('unit:cs-structures:none/alpha:1')).toBe(false)
    expect(known('unit:cs-structures:contract:1')).toBe(false)
    expect(stepCard(catalog, 'unit:cs-structures:contract/alpha:1')).toMatchObject({
      front: '',
      moduleId: 'cs-structures',
    })
  })
})
