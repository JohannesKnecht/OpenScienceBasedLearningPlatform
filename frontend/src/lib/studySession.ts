import type { DegreeModule, Lesson } from '../content/model'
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
  | { kind: 'module'; module: DegreeModule }
  | { kind: 'done' }

/** The dashboard and the session use the same eligibility and ordering rules. */
export function studyPlan(
  { catalog, progress, deck }: LearningWorkspace,
  cards: FlashcardSchedule,
  now: number,
) {
  const modules = progress.selectedModules.value
  const completed = new Set(progress.progressState.completedModules)
  const pending = new Set(modules.filter((m) => !completed.has(m.id)).map((m) => m.id))
  // Use prerequisite order among selected modules. A learner with prior
  // knowledge can also choose a single advanced topic directly.
  const unit = modules.find((m) => pending.has(m.id) && m.requires.every((id) => !pending.has(id)))
  const hasGoal = progress.targetLessonIds.value.length > 0 || modules.length > 0
  const paths = progress.selectedPaths.value
  const lessons = hasGoal
    ? [...new Set(paths.flatMap((path) => path.ids))].flatMap((id) => catalog.getLesson(id) ?? [])
    : catalog.allLessons
  const skills = new Set(lessons.flatMap((lesson) => lesson.skillIds))
  // Every scheduled recall is global, even after a goal change.
  const reviews = progress.reviewsDueAt(now).filter((id) => catalog.getReviewAssessmentForSkill(id))
  const readyLesson = lessons.find((lesson) => {
    const status = progress.getLessonState(lesson.id)
    return status === 'ready' || status === 'learning'
  })
  const nextModule =
    readyLesson && progress.progressState.lastStudyFormat === 'module' ? undefined : unit
  const nextLesson = nextModule ? undefined : readyLesson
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
      include: (c) => !c.moduleId && (!hasGoal || sharesFocus(c.id)),
    }).due.filter((c) => !cards[c.id])
    // Pick from the least recently introduced course. Each course can
    // preview its next ready lesson, even if another course has a backlog.
    function pickFrom(scope: Set<string>, next: Lesson | undefined): Flashcard | undefined {
      const relevant = (c: Flashcard) =>
        paths.length < 2 || c.prerequisites.some((id) => scope.has(id))
      const queue = available.filter(relevant)
      const preview = deck!.cards.find(
        (c) =>
          !c.moduleId &&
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
    const introducedCards = deck.cards.flatMap((card) => {
      const day = cards[card.id]?.introduced
      if (!day) return []
      const [year = 0, month = 0, date = 0] = day.split('-').map(Number)
      return [{ card, day: year * 10000 + month * 100 + date }]
    })
    function lastDay(matches: (card: Flashcard) => boolean) {
      return introducedCards.reduce(
        (last, c) => (matches(c.card) ? Math.max(last, c.day) : last),
        0,
      )
    }
    const choices = paths.map(({ ids }) => {
      const path = ids.flatMap((id) => catalog.getLesson(id) ?? [])
      const scope = new Set(path.flatMap((lesson) => lesson.skillIds))
      const next = path.find((l) => ['ready', 'learning'].includes(progress.getLessonState(l.id)))
      const last = lastDay((c) => c.prerequisites.some((id) => scope.has(id)))
      return { last, card: pickFrom(scope, next) }
    })
    for (const m of modules) {
      if (m.requires.some((id) => pending.has(id))) continue
      const matches = (c: Flashcard) => c.moduleId === m.id
      choices.push({
        last: lastDay(matches),
        card: deck.cards.find((c) => matches(c) && !cards[c.id]),
      })
    }
    newCard = hasGoal
      ? (choices.sort((a, b) => a.last - b.last).find((x) => x.card)?.card ?? available[0])
      : pickFrom(skills, readyLesson)
  }
  return { nextLesson, nextModule, reviews, introduced, due, newCard }
}

export function selectStudyStep(
  workspace: LearningWorkspace,
  cards: FlashcardSchedule,
  now: number,
  justStudiedNewCard = false,
): StudyStep {
  const { catalog, progress } = workspace
  const { nextLesson, nextModule, reviews, due, newCard } = studyPlan(workspace, cards, now)
  if (due[0]) return { kind: 'card', card: due[0], newCard: false }
  if (newCard && !justStudiedNewCard) return { kind: 'card', card: newCard, newCard: true }
  if (reviews[0]) return { kind: 'review', skillId: reviews[0] }
  if (nextModule) return { kind: 'module', module: nextModule }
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
