import type { Lesson } from '../content/model'
import {
  chooseFlashcards,
  localDay,
  type Flashcard,
  type FlashcardSchedule,
} from './flashcardEngine'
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
  // Every scheduled recall is global, even after a goal change.
  const review = progress.reviewsDueAt(now).find((id) => catalog.getReviewAssessmentForSkill(id))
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
    const due = deck.cards
      .filter((c) => cards[c.id] && cards[c.id]!.dueAt <= now)
      .sort((a, b) => cards[a.id]!.dueAt - cards[b.id]!.dueAt)
    if (due[0]) return { kind: 'card', card: due[0], newCard: false }
    const introduced = Object.values(cards).some((entry) => entry?.introduced === localDay(now))
    if (!introduced && !justStudiedNewCard) {
      const available = chooseFlashcards(cards, 'all', now, {
        cards: deck.cards,
        isSkillMastered: progress.isSkillMastered,
        include: (c) => !hasGoal || sharesFocus(c.id),
      }).due
      // Only authored previews may introduce a concept before lesson mastery.
      const preview = deck.cards.find(
        (c) =>
          c.preview &&
          !cards[c.id] &&
          c.prerequisites.every(
            (id) => nextLesson?.skillIds.includes(id) || progress.isSkillMastered(id),
          ) &&
          (!hasGoal || sharesFocus(c.id)),
      )
      const card = available.find((c) => c.kind !== 'translation') ?? preview ?? available[0]
      if (card) return { kind: 'card', card, newCard: true }
    }
  }
  if (review) return { kind: 'review', skillId: review }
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
