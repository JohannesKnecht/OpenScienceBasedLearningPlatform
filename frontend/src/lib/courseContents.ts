import type { AssessmentItem, Lesson } from '../content/model'
import type { Flashcard } from './flashcardEngine'
import { t } from './language'
import type { Learning } from './workspace'

type LessonContents = {
  lesson: Lesson
  cards: Flashcard[]
  questions: Array<{ label: string; item: AssessmentItem }>
}

/** Browse the entire course independently of progress, daily limits and selected goals. */
export function courseContents(
  { catalog, deck }: Pick<Learning, 'catalog' | 'deck'>,
  courseId: string,
): LessonContents[] {
  const rows = catalog.getOrderedCourseLessons(courseId).map<LessonContents>((lesson) => ({
    lesson,
    cards: [],
    questions: [],
  }))
  if (!rows.length) return rows

  const bySkill = new Map<string, LessonContents>()
  for (const row of rows) {
    for (const id of row.lesson.skillIds) bySkill.set(id, row)
  }
  const seen = new Set<string>()
  function add(label: string, item?: AssessmentItem) {
    if (!item || seen.has(item.id)) return
    const row = bySkill.get(item.skillId)
    if (!row) return
    seen.add(item.id)
    row.questions.push({ label, item })
  }

  add(t('Warm-up'), catalog.curriculum.warmup)
  for (const type of ['lesson-check', 'review', 'diagnostic'] as const) {
    for (const assessment of catalog.allAssessments) {
      if (assessment.type !== type) continue
      assessment.items.forEach((item, index) => {
        if (type === 'lesson-check') add(t('Practice {n}', { n: index + 1 }), item)
        else add(type === 'review' ? t('Review') : t('Diagnostic'), item)
      })
      add(t('Written application'), assessment.application)
    }
  }

  const cards = deck?.cards.filter((card) => !card.moduleId) ?? []
  const dependents = new Map<string, Flashcard[]>()
  for (const card of cards) {
    for (const id of card.prerequisites) {
      if (!dependents.has(id)) dependents.set(id, [])
      dependents.get(id)!.push(card)
    }
  }
  // Start at the latest matching lesson so a multi-skill card appears once.
  // Following the reverse links also reaches cards that depend only on cards.
  const owner = new Map<string, LessonContents>()
  for (const row of [...rows].reverse()) {
    const pending = row.lesson.skillIds.flatMap((id) => dependents.get(id) ?? [])
    if (row === rows[0] && courseId === catalog.primaryCourse?.id) {
      pending.push(...cards.filter((card) => !card.prerequisites.length))
    }
    for (const card of pending) {
      if (owner.has(card.id)) continue
      owner.set(card.id, row)
      pending.push(...(dependents.get(card.id) ?? []))
    }
  }
  for (const card of cards) owner.get(card.id)?.cards.push(card)
  return rows
}
