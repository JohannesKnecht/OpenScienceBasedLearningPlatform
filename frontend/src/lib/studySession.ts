import type { Lesson } from '../content/model'
import { chooseFlashcards, type Flashcard, type FlashcardSchedule } from './flashcardEngine'
import type { LearningWorkspace } from './workspace'

export type StudyStep =
  | { kind: 'review'; skillId: string }
  | { kind: 'card'; card: Flashcard; newCard: boolean }
  | { kind: 'lesson'; lesson: Lesson; warmup: boolean }
  | { kind: 'done' }

/** Choose the next exercise, never change the learner's state.
 * The selected goal is a scope, not a way to choose the method of study. */
export function selectStudyStep(
  { catalog, progress, deck }: LearningWorkspace,
  cards: FlashcardSchedule,
  now: number,
  justStudiedNewCard = false,
): StudyStep {
  const hasGoal = progress.targetLessonIds.value.length > 0
  const lessons = hasGoal ? progress.targetPathLessons.value : catalog.allLessons
  const skills = new Set(lessons.flatMap((lesson) => lesson.skillIds))
  const review = progress
    .reviewsDueAt(now)
    .find((id) => skills.has(id) && catalog.getReviewAssessmentForSkill(id))
  if (review) return { kind: 'review', skillId: review }

  const nextLesson = lessons.find((lesson) => {
    const status = progress.getLessonState(lesson.id)
    return status === 'ready' || status === 'learning'
  })
  if (deck) {
    // Precompute membership. A card can inherit scope from a prerequisite card.
    const byId = new Map(deck.cards.map((card) => [card.id, card]))
    const scoped = new Map<string, boolean>()
    function sharesFocus(id: string, active = new Set<string>()): boolean {
      if (skills.has(id)) return true
      const cached = scoped.get(id)
      if (cached !== undefined) return cached
      if (active.has(id)) return false
      active.add(id)
      const matched = byId.get(id)?.prerequisites.some((key) => sharesFocus(key, active)) ?? false
      active.delete(id)
      scoped.set(id, matched)
      return matched
    }
    const queue = chooseFlashcards(cards, 'all', now, {
      cards: deck.cards,
      isSkillMastered: progress.isSkillMastered,
      include: (card) => !hasGoal || sharesFocus(card.id),
    })
    const card = queue.due[0]
    if (card && (cards[card.id] || !justStudiedNewCard || !nextLesson)) {
      return { kind: 'card', card, newCard: cards[card.id] === undefined }
    }
  }
  if (nextLesson) {
    const warmup = catalog.curriculum.warmup
    return {
      kind: 'lesson',
      lesson: nextLesson,
      warmup: Boolean(
        warmup &&
        nextLesson.skillIds.includes(warmup.skillId) &&
        !progress.progressState.lastLessonId &&
        !progress.masteredSkillCount.value,
      ),
    }
  }
  return { kind: 'done' }
}
