import { describe, expect, it } from 'vitest'
import { flashcards } from '../flashcards'
import { rateFlashcard, type FlashcardSchedule } from '../flashcardEngine'
import { curriculum } from '../../content'
import { createLearningWorkspace } from '../workspace'
import { learnersCourses, selectStudyStep, studyPlan } from '../studySession'

describe('guided session planner', () => {
  function workspace() {
    return createLearningWorkspace({
      curriculum,
      learning: { load: () => null, save: () => {} },
      flashcards: {
        cards: [
          {
            id: 'outside',
            kind: 'definition',
            front: 'Outside?',
            back: 'Outside',
            prerequisites: [],
            source: { label: 'Reference', url: 'https://example.com' },
          },
          {
            id: 'in-scope',
            kind: 'translation',
            front: 'In scope?',
            back: 'In scope',
            prerequisites: ['program'],
            source: { label: 'Reference', url: 'https://example.com' },
          },
        ],
        persistence: { load: () => ({}), save: () => true },
      },
    })
  }
  it('rotates between selected subjects after a pass and preserves the other selections', () => {
    const w = workspace()
    w.progress.toggleSelection(['program', 'input-output'])
    w.progress.toggleSelection(['bio-cell', 'bio-tissue'])
    const next = () => studyPlan(w, {}, 0).nextLesson?.id
    const complete = (id: string) => {
      const bank = w.catalog.getAssessment(w.catalog.getLesson(id)!.assessmentId)!
      w.progress.completeAssessment(bank.id, {
        passed: true,
        correctCount: 2,
        totalCount: 2,
        itemResults: bank.items
          .slice(0, 2)
          .map((item) => ({ itemId: item.id, skillId: item.skillId, correct: true })),
      })
    }
    expect(next()).toBe('program')
    complete('program')
    expect(next()).toBe('life-living')
    complete('life-living')
    expect(next()).toBe('input-output')
    w.progress.toggleSelection(['program', 'input-output'])
    expect(next()).toBe('life-parts')
    expect(w.progress.isSkillMastered('program')).toBe(true)
  })

  it('starts biology with signs of life and brings in measurement only when needed', () => {
    const w = workspace()
    const targets = w.catalog.getOrderedCourseLessons('biology').map((l) => l.id)
    w.progress.toggleSelection(targets)
    const path = w.progress.targetPathLessonIds.value
    expect(path.slice(0, 3)).toEqual(['life-living', 'life-parts', 'measure-k-observe'])
    expect(path.indexOf('measure-k-ruler')).toBeLessThan(path.indexOf('life-size'))
    expect(path.indexOf('life-size')).toBeLessThan(path.indexOf('bio-cell'))
    expect(path.indexOf('school-counting')).toBeGreaterThan(path.indexOf('bio-cell'))
    expect(new Set(path).size).toBe(path.length)
    expect(w.progress.getLessonState('bio-cell')).toBe('locked')
    expect(studyPlan(w, {}, 0).nextLesson?.id).toBe('life-living')
  })

  function passProgram(w: ReturnType<typeof workspace>) {
    const bank = w.catalog.getAssessment('program-check')!
    w.progress.completeAssessment(bank.id, {
      passed: true,
      correctCount: 2,
      totalCount: 2,
      itemResults: bank.items.slice(0, 2).map((item) => ({
        itemId: item.id,
        skillId: item.skillId,
        correct: true,
      })),
    })
  }
  it('teaches before introducing cards and retains unreviewed new cards across midnight and course switches', () => {
    const w = workspace()
    w.deck!.cards = flashcards
    const now = new Date(2026, 1, 6, 23, 59).getTime()
    w.progress.setLearningGoal(['program'])
    const first = studyPlan(w, {}, now)
    expect(first.fresh.map((c) => c.id)).toEqual([
      'definition:program:Computer',
      'definition:program:Instruction',
      'definition:program:Program',
      'fact-program',
    ])
    expect(first.newCard).toBeUndefined()
    expect(selectStudyStep(w, {}, now)).toMatchObject({ kind: 'lesson', lesson: { id: 'program' } })
    w.progress.startDailyLesson(first.key!, now)
    passProgram(w)
    w.progress.setLearningGoal(['bio-cell'])
    let schedule: FlashcardSchedule = {}
    for (const card of first.fresh) {
      expect(selectStudyStep(w, schedule, now + 60_000)).toMatchObject({
        kind: 'card',
        card: { id: card.id },
        newCard: true,
      })
      schedule = rateFlashcard(schedule, card.id, 'easy', now + 60_000, flashcards)
    }
    expect(selectStudyStep(w, schedule, now + 60_000)).toMatchObject({
      kind: 'lesson',
      lesson: { id: 'life-living' },
    })
  })
  it('teaches first, clears overdue reviews and only then introduces new cards', () => {
    const w = workspace()
    w.deck!.cards = flashcards
    const now = Date.now()
    const due = flashcards.filter((c) => c.moduleId).slice(0, 8)
    let schedule: FlashcardSchedule = {}
    for (const [i, c] of due.entries()) schedule[c.id] = { streak: 1, dueAt: now - 10 + i }
    w.progress.setLearningGoal(['program'])
    expect(selectStudyStep(w, schedule, now)).toMatchObject({
      kind: 'lesson',
      lesson: { id: 'program' },
    })
    w.progress.startDailyLesson('lesson:program', now)
    passProgram(w)
    for (const c of due) {
      expect(selectStudyStep(w, schedule, now)).toMatchObject({
        kind: 'card',
        card: { id: c.id },
        newCard: false,
      })
      schedule = rateFlashcard(schedule, c.id, 'easy', now, flashcards)
    }
    expect(selectStudyStep(w, schedule, now)).toMatchObject({
      kind: 'card',
      card: { id: 'definition:program:Computer' },
      newCard: true,
    })
  })
  it('starts the selected physics path when an unfinished daily lesson belongs to a removed course', () => {
    const w = workspace()
    const now = Date.now()
    w.progress.setLearningGoal(['program'])
    w.progress.startDailyLesson('lesson:program', now)
    w.progress.setLearningGoal(w.catalog.getOrderedCourseLessons('physics-1').map((l) => l.id))
    const next = selectStudyStep(w, {}, now)
    expect(next.kind).toBe('lesson')
    expect(studyPlan(w, {}, now).key).not.toBe('lesson:program')
    const plan = studyPlan(w, {}, now)
    expect(plan.replacePinned).toBe(true)
    w.progress.startDailyLesson(plan.key!, now, plan.replacePinned)
    expect(w.progress.dailyPlan(now)).toMatchObject({ current: plan.key, completed: 0 })
    expect(studyPlan(w, {}, now).replacePinned).toBe(false)
    expect(studyPlan(w, {}, now).key).toBe(plan.key)
    expect(w.progress.dailyPlan(now).completed).toBe(0)
  })
  it('replaces an abandoned module slot while preserving the number of earlier completed lessons', () => {
    const w = workspace()
    const now = Date.now()
    w.progress.setDailyLessonGoal(2)
    w.progress.setLearningGoal(['program'])
    w.progress.startDailyLesson('lesson:program', now)
    passProgram(w)
    w.progress.toggleModule('ee-two-port')
    let plan = studyPlan(w, {}, now)
    expect(plan.key).toBe('unit:ee-two-port:node-balance')
    w.progress.startDailyLesson(plan.key!, now)
    w.progress.clearTargetLessons()
    w.progress.setLearningGoal(['bio-cell'])
    plan = studyPlan(w, {}, now)
    expect(plan.key).toBe('lesson:life-living')
    expect(plan.replacePinned).toBe(true)
    w.progress.startDailyLesson(plan.key!, now, plan.replacePinned)
    expect(w.progress.dailyPlan(now)).toMatchObject({
      current: 'lesson:life-living',
      completed: 1,
      remaining: 1,
    })
  })

  it('adds every course and university module of a study program, and retains unrelated selections', () => {
    const w = workspace()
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
    const now = Date.now()
    expect(selectStudyStep(w, {}, now).kind).not.toBe('done')
    // Removing a member makes the program partial; re-adding restores the union.
    w.progress.toggleModule(allModules[0]!.id)
    expect(w.progress.programSelection(field.id).all).toBe(false)
    w.progress.toggleProgram(field.id)
    expect(w.progress.programSelection(field.id).all).toBe(true)
    w.progress.toggleProgram(field.id)
    expect(w.progress.targetLessonIds.value).toEqual(['program'])
    expect(w.progress.selectedModules.value).toEqual([])
  })

  it('starts on a foundation by default and includes program modules without an explicit selection', () => {
    const w = workspace()
    const now = Date.now()
    expect(w.progress.hasExplicitSelection.value).toBe(false)
    expect(selectStudyStep(w, {}, now)).toMatchObject({ kind: 'lesson', lesson: { id: 'program' } })
    passProgram(w)
    w.progress.progressState.lastStudyFormat = 'lesson'
    // The unrestricted selection also includes the prerequisite-free school unit.
    expect(selectStudyStep(w, {}, now)).toMatchObject({
      kind: 'module',
      module: { id: 'school-grade-0' },
    })
    w.progress.setLearningGoal(w.catalog.getOrderedCourseLessons('physics-1').map((l) => l.id))
    expect(w.progress.hasExplicitSelection.value).toBe(true)
    expect(selectStudyStep(w, {}, now)).toMatchObject({ kind: 'lesson' })
  })
  it('names the courses to keep offline: the next step, the plan and everything started', () => {
    const w = workspace()
    const now = Date.now()
    // A new learner needs only the course of the first lesson.
    expect(learnersCourses(w, {}, now)).toEqual(['computer-science'])
    w.progress.setLearningGoal(['bio-cell'])
    w.progress.toggleModule('ee-two-port')
    const planned = learnersCourses(w, {}, now)
    expect(planned).toHaveLength(2)
    expect(planned).toEqual(
      expect.arrayContaining([w.catalog.getLessonModule('bio-cell')!.courseId, 'ee-two-port']),
    )
    // A course outside the plan still has cards to review. An unknown course has no texts.
    passProgram(w)
    w.progress.progressState.solvedUnits = ['cs-pipelines:any', 'removed-course:any']
    const kept = learnersCourses(w, {}, now)
    expect(kept).toHaveLength(4)
    expect(kept).toEqual(expect.arrayContaining([...planned, 'computer-science', 'cs-pipelines']))
  })
  it('allows one lesson per session and preserves the plan on exit', () => {
    const w = workspace()
    w.session.start()
    w.session.complete()
    w.session.complete()
    expect(w.session.state.completed).toBe(1)
    w.progress.setLearningGoal(['program'])
    w.session.stop()
    expect(w.session.state.completed).toBe(0)
    expect(w.progress.targetLessonIds.value).toEqual(['program'])
  })
})
