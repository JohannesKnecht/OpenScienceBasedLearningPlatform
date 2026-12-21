// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { ZodError } from 'zod'
import { curriculum } from '../../content'
import { decode, encode, parseBackup } from '../../public/transfer'
import { flashcards } from '../flashcards'
import { rateFlashcard, readFlashcardSchedule } from '../flashcardEngine'
import { type LearningProgress } from '../learningEngine'
import { selectStudyStep, studyPlan } from '../studySession'
import { createLearningWorkspace } from '../workspace'

const now = new Date(2026, 8, 29, 12).getTime()
const tomorrow = now + 86_400_000
const unitId = 'ee-two-port'
const first = 'module:ee-two-port:1'
const reviewed = rateFlashcard({}, first, 'easy', now, flashcards)

function create(state: Partial<LearningProgress> | null = null) {
  return createLearningWorkspace({
    curriculum,
    learning: { load: () => state, save() {} },
    flashcards: { cards: flashcards, persistence: { load: () => ({}), save: () => true } },
  })
}

describe('university modules', () => {
  it('keeps new module cards opt-in and shares one daily introduction across selections', () => {
    const w = create()
    expect(studyPlan(w, {}, now).newCard?.front).toBe('What is a computer?')
    w.progress.toggleModule(unitId)
    expect(selectStudyStep(w, {}, now)).toMatchObject({ kind: 'card', card: { id: first } })
    expect(selectStudyStep(w, reviewed, now)).toMatchObject({
      kind: 'module',
      module: { id: unitId },
    })
    w.progress.toggleSelection(['program'])
    expect(studyPlan(w, reviewed, now).newCard).toBeUndefined()
    expect(studyPlan(w, reviewed, tomorrow).newCard?.prerequisites).toEqual(['program'])
    w.progress.clearTargetLessons()
    expect(w.progress.selectedModules.value).toEqual([])
    expect(selectStudyStep(w, reviewed, reviewed[first]!.dueAt)).toMatchObject({
      kind: 'card',
      card: { id: first },
      newCard: false,
    })
  })

  it('prioritizes selected prerequisites and alternates without awarding mastery for self-checks', () => {
    const child = curriculum.degreeModules!.find((unit) => unit.requires.includes(unitId))!
    const w = create({ selectedModules: [child.id, unitId] })
    expect(studyPlan(w, {}, now).nextModule?.id).toBe(unitId)
    expect(studyPlan(w, {}, now).newCard?.id).toBe(first)
    w.progress.toggleSelection(['program', 'input-output'])
    w.progress.completeModule(unitId)
    w.progress.completeModule(unitId)
    expect(w.progress.masteredSkillCount.value).toBe(0)
    expect(w.progress.progressState.xp).toBe(0)
    expect(w.progress.progressState.completedModules).toEqual([unitId])
    expect(w.progress.recentActivity(1)[0]?.answers).toBe(1)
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
    expect(copy.progress.selectedModules.value.map((m) => m.id)).toEqual([unitId])
    expect(selectStudyStep(copy, deck, now).kind).toBe('done')
    expect(studyPlan(copy, deck, tomorrow).newCard?.id).toBe('module:ee-two-port:2')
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
