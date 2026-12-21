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
  const paths = progress.selectedPaths.value
  const lessons = hasGoal
    ? [...new Set(paths.flatMap((path) => path.ids))].flatMap((id) => catalog.getLesson(id) ?? [])
    : catalog.allLessons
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
    // Pick from the least recently introduced course. Each course can
    // preview its next ready lesson, even if another course has a backlog.
    function pickFrom(scope: Set<string>, next: Lesson | undefined) {
      const relevant = (c: Flashcard) =>
        paths.length < 2 || c.prerequisites.some((id) => scope.has(id))
      const queue = available.filter(relevant)
      const preview = deck!.cards.find(
        (c) =>
          c.preview &&
          !cards[c.id] &&
          relevant(c) &&
          c.prerequisites.every(
            (id) => next?.skillIds.includes(id) || progress.isSkillMastered(id),
          ) &&
          (!hasGoal || sharesFocus(c.id)),
      )
      return queue.find((c) => c.kind !== 'translation') ?? preview ?? queue[0]
    }
    if (paths.length > 1) {
      const choices = paths.map(({ ids }) => {
        const path = ids.flatMap((id) => catalog.getLesson(id) ?? [])
        const scope = new Set(path.flatMap((lesson) => lesson.skillIds))
        const next = path.find((l) => ['ready', 'learning'].includes(progress.getLessonState(l.id)))
        let last = 0
        for (const c of deck.cards) {
          const day = cards[c.id]?.introduced
          if (!day || !c.prerequisites.some((id) => scope.has(id))) continue
          const [year = 0, month = 0, date = 0] = day.split('-').map(Number)
          last = Math.max(last, year * 10000 + month * 100 + date)
        }
        return { last, card: pickFrom(scope, next) }
      })
      newCard = choices.sort((a, b) => a.last - b.last).find((x) => x.card)?.card ?? available[0]
    } else newCard = pickFrom(skills, nextLesson)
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
