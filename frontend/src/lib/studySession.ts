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

/** The dashboard and the session use the same eligibility and ordering rules. */
export function studyPlan(
  { catalog, progress, deck }: LearningWorkspace,
  cards: FlashcardSchedule,
  now: number,
) {
  const hasGoal = progress.targetLessonIds.value.length > 0
  const lessons = hasGoal ? progress.targetPathLessons.value : catalog.allLessons
  const skills = new Set(lessons.flatMap((lesson) => lesson.skillIds))
  // Every scheduled recall is global, even after a goal change.
  const reviews = progress.reviewsDueAt(now).filter((id) => catalog.getReviewAssessmentForSkill(id))
  const nextLesson = lessons.find((lesson) => {
    const status = progress.getLessonState(lesson.id)
    return status === 'ready' || status === 'learning'
  })
  const introduced = Object.values(cards).some((entry) => entry?.introduced === localDay(now))
  const due = (deck?.cards ?? [])
    .filter((c) => cards[c.id] && cards[c.id]!.dueAt <= now)
    .sort((a, b) => cards[a.id]!.dueAt - cards[b.id]!.dueAt)
  let newCard: Flashcard | undefined
  if (deck && !introduced) {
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
    const available = chooseFlashcards(cards, 'all', now, {
      cards: deck.cards,
      isSkillMastered: progress.isSkillMastered,
      include: (c) => !hasGoal || sharesFocus(c.id),
    }).due.filter((c) => !cards[c.id])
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
    newCard = available.find((c) => c.kind !== 'translation') ?? preview ?? available[0]
  }
  return { nextLesson, reviews, introduced, due, newCard }
}

export function selectStudyStep(
  workspace: LearningWorkspace,
  cards: FlashcardSchedule,
  now: number,
  justStudiedNewCard = false,
): StudyStep {
  const { catalog, progress } = workspace
  const { nextLesson, reviews, due, newCard } = studyPlan(workspace, cards, now)
  if (due[0]) return { kind: 'card', card: due[0], newCard: false }
  if (newCard && !justStudiedNewCard) return { kind: 'card', card: newCard, newCard: true }
  if (reviews[0]) return { kind: 'review', skillId: reviews[0] }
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
