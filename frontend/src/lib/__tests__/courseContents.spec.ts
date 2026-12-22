// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { curriculum } from '../../content'
import { courseContents } from '../courseContents'
import type { Flashcard, FlashcardPersistence } from '../flashcardEngine'
import { flashcards } from '../flashcards'
import type { LearningPersistence } from '../learningEngine'
import { createLearningWorkspace } from '../workspace'

function create(cards: readonly Flashcard[] = flashcards) {
  const learning = { load: () => null, save: vi.fn<LearningPersistence['save']>() }
  const persistence = {
    load: vi.fn<FlashcardPersistence['load']>(() => ({})),
    save: vi.fn<FlashcardPersistence['save']>(() => true),
  }
  const workspace = createLearningWorkspace({
    curriculum,
    learning,
    flashcards: { cards, persistence },
  })
  return { workspace, learning, persistence }
}

describe('open course contents', () => {
  it('covers every public lesson, assessment and course card without touching progress', () => {
    const { workspace, learning, persistence } = create()
    const before = JSON.stringify(workspace.progress.progressState)
    expect(curriculum.courses).toHaveLength(27)
    expect(curriculum.degreeModules!.length).toBeGreaterThanOrEqual(357)
    // Protect the published material while allowing new lessons in each subject.
    // The full set of lesson IDs is compared with the manifest below.
    for (const [id, lessons, cards, challenges] of [
      ['civil-engineering', 6, 3, 3],
      ['materials-science', 6, 3, 3],
      ['psychology', 6, 3, 3],
      ['data-science', 10, 3, 5],
      ['economics', 10, 3, 5],
      ['measurement', 10, 2, 5],
      ['calculus', 30, 2, 13],
      ['discrete', 33, 3, 11],
    ] as const) {
      const topics = courseContents(workspace, id)
      expect(topics.length).toBeGreaterThanOrEqual(lessons)
      expect(topics[0]!.lesson.prerequisiteSkillIds.length).toBeGreaterThan(0)
      for (const row of topics) {
        expect(row.cards.length).toBeGreaterThanOrEqual(cards)
        expect(row.questions).toHaveLength(6)
      }
      expect(workspace.catalog.getCourse(id)!.challenges!.length).toBeGreaterThanOrEqual(challenges)
    }
    const school = courseContents(workspace, 'school-math')
    expect(school).toHaveLength(40)
    expect(school[0]!.lesson.prerequisiteSkillIds).toEqual([])
    expect(school.every((row) => row.cards.length >= 3 && row.questions.length === 6)).toBe(true)
    for (const id of ['machine-learning', 'artificial-intelligence']) {
      const topics = courseContents(workspace, id)
      expect(topics).toHaveLength(id === 'machine-learning' ? 59 : 28)
      for (const row of topics) {
        expect(row.questions).toHaveLength(6)
        expect(row.cards.length).toBeGreaterThanOrEqual(3)
      }
    }
    const rows = curriculum.courses.flatMap((course) => {
      const contents = courseContents(workspace, course.id)
      const lessonIds = course.moduleIds.flatMap((id) => workspace.catalog.getModule(id)!.lessonIds)
      expect(contents.map(({ lesson }) => lesson.id)).toEqual(lessonIds)
      const ids = contents.flatMap(({ cards }) => cards.map((card) => card.id))
      expect(new Set(ids).size).toBe(ids.length)
      return contents
    })
    const sorted = (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id)
    expect(rows.map(({ lesson }) => lesson).sort(sorted)).toEqual(
      [...curriculum.lessons].sort(sorted),
    )
    const seen = new Set<string>()
    for (const lesson of curriculum.lessons) {
      expect(lesson.prerequisiteSkillIds.every((id) => seen.has(id))).toBe(true)
      lesson.skillIds.forEach((id) => seen.add(id))
    }
    for (const id of [
      'school-life',
      'school-physics',
      'school-geometry',
      'school-society',
      'school-measurement',
      'school-matter',
    ]) {
      const topics = courseContents(workspace, id)
      expect(topics.length).toBeGreaterThanOrEqual(14)
      expect(topics.every((row) => row.cards.length >= 2 && row.questions.length === 6)).toBe(true)
      expect(workspace.catalog.getCourse(id)!.challenges!.length).toBeGreaterThanOrEqual(3)
    }
    expect(
      rows.every(({ lesson, questions }) =>
        questions.every(({ item }) => lesson.skillIds.includes(item.skillId)),
      ),
    ).toBe(true)

    const items = rows.flatMap(({ questions }) => questions.map(({ item }) => item.id))
    const expected = curriculum.assessments.flatMap(({ items, application }) =>
      application ? [...items, application] : items,
    )
    expected.push(curriculum.warmup!)
    expect(items.sort()).toEqual(expected.map((item) => item.id).sort())
    expect(new Set(items).size).toBe(items.length)
    expect(rows[0]!.questions.map(({ label }) => label)).toEqual([
      'Warm-up',
      'Practice 1',
      'Practice 2',
      'Practice 3',
      'Review',
      'Written application',
      'Diagnostic',
    ])

    const courseIds = new Set(rows.flatMap(({ cards }) => cards.map((card) => card.id)))
    expect(courseIds).toEqual(new Set(flashcards.filter((c) => !c.moduleId).map((c) => c.id)))
    const moduleIds = curriculum.degreeModules!.flatMap((unit) => [
      ...unit.cards.map((_, index) => `module:${unit.id}:${index + 1}`),
      ...(unit.units ?? []).flatMap((u) =>
        u.cards.map((_, i) => `unit:${unit.id}:${u.id}:${i + 1}`),
      ),
    ])
    expect(new Set([...courseIds, ...moduleIds])).toEqual(new Set(flashcards.map((c) => c.id)))
    expect(JSON.stringify(workspace.progress.progressState)).toBe(before)
    expect(learning.save).not.toHaveBeenCalled()
    expect(persistence.load).not.toHaveBeenCalled()
    expect(persistence.save).not.toHaveBeenCalled()
  })

  it('follows nested prerequisites in any deck order and places shared cards once per course', () => {
    function card(id: string, ...prerequisites: string[]): Flashcard {
      return {
        id,
        prerequisites,
        kind: 'theorem',
        front: 'Q?',
        back: 'A.',
      }
    }
    const { workspace } = create([
      card('shared', 'indirect', 'calc-limit'),
      card('indirect', 'both', 'program'),
      card('both', 'program', 'assignment'),
      card('general'),
      card('general-child', 'general'),
      { ...card('degree'), moduleId: 'math-sequences' },
    ])
    function placements(courseId: string) {
      return courseContents(workspace, courseId).flatMap(({ lesson, cards }) =>
        cards.map(({ id }) => [lesson.id, id]),
      )
    }
    expect(placements('computer-science')).toEqual([
      ['program', 'general'],
      ['program', 'general-child'],
      ['assignment', 'shared'],
      ['assignment', 'indirect'],
      ['assignment', 'both'],
    ])
    expect(placements('calculus')).toEqual([['calc-limit', 'shared']])
    expect(placements('engineering-math')).toEqual([])
    expect(courseContents(workspace, 'unknown')).toEqual([])
  })

  it('works without a deck or warm-up and deduplicates repeated item references', () => {
    const custom = structuredClone(curriculum)
    delete custom.warmup
    const review = custom.assessments.find((a) => a.type === 'review')!
    review.application = review.items[0]!
    const workspace = createLearningWorkspace({
      curriculum: custom,
      learning: { load: () => null, save() {} },
    })
    const rows = courseContents(workspace, 'computer-science')
    expect(rows.flatMap((row) => row.cards)).toEqual([])
    const questions = rows.flatMap((row) => row.questions)
    expect(questions.some(({ label }) => label === 'Warm-up')).toBe(false)
    expect(questions.filter(({ item }) => item.id === review.items[0]!.id)).toHaveLength(1)
  })
})
