import type { CourseProblem, DegreeModule, Lesson } from '../content/model'
import type { Flashcard, FlashcardSchedule } from './flashcardEngine'
import { courseContents } from './courseContents'
import { courseStatus } from './programCourse'
import type { LearningWorkspace } from './workspace'

export type StudyStep =
  | { kind: 'review'; skillId: string }
  | { kind: 'card'; card: Flashcard; newCard: boolean }
  | { kind: 'lesson'; lesson: Lesson; warmup: boolean }
  | { kind: 'exercise'; key: string; unit: CourseProblem }
  | { kind: 'module'; module: DegreeModule }
  | { kind: 'done' }

/** The dashboard and the session use the same eligibility and ordering rules. */
export function studyPlan(workspace: LearningWorkspace, cards: FlashcardSchedule, now: number) {
  const { catalog, progress, deck } = workspace
  const modules = progress.selectedModules.value
  const statuses = new Map(modules.map((m) => [m.id, courseStatus(m, progress.progressState)]))
  const pending = new Set(modules.filter((m) => !statuses.get(m.id)?.done).map((m) => m.id))
  for (const path of progress.selectedPaths.value) {
    if (path.targets.some((id) => progress.getLessonState(id) !== 'mastered'))
      pending.add(path.courseId)
  }
  // Use prerequisite order among selected modules. A learner with prior
  // knowledge can also choose a single advanced topic directly.
  // Rotate eligible subjects by the most recently solved exercise, also after a reload.
  const unit = modules
    .filter((m) => pending.has(m.id) && m.requires.every((id) => !pending.has(id)))
    .sort((a, b) => statuses.get(a.id)!.latest - statuses.get(b.id)!.latest)[0]
  const hasGoal = progress.targetLessonIds.value.length > 0 || modules.length > 0
  const paths = progress.selectedPaths.value
  const lessons = hasGoal
    ? [...new Set(paths.flatMap((path) => path.ids))].flatMap((id) => catalog.getLesson(id) ?? [])
    : catalog.allLessons
  // Every scheduled recall is global, even after a goal change.
  const reviews = progress.reviewsDueAt(now).filter((id) => catalog.getReviewAssessmentForSkill(id))
  const readyLesson = lessons.find((lesson) => {
    const status = progress.getLessonState(lesson.id)
    return status === 'ready' || status === 'learning'
  })
  // Keep the current lesson across reloads. Only a completed lesson opens
  // the next slot, and review work always remains independent of the goal.
  const daily = progress.dailyPlan(now)
  const pinned = daily.current
  const paused = daily.remaining === 0
  function keyFor(course: DegreeModule) {
    const next = statuses.get(course.id)?.next
    return next ? 'unit:' + course.id + ':' + next.id : 'module:' + course.id
  }
  const nextModule = paused
    ? undefined
    : pinned
      ? modules.find((m) => pending.has(m.id) && keyFor(m) === pinned)
      : readyLesson && progress.progressState.lastStudyFormat === 'module'
        ? undefined
        : unit
  const nextLesson = paused
    ? undefined
    : pinned
      ? lessons.find(
          (l) =>
            'lesson:' + l.id === pinned &&
            ['ready', 'learning'].includes(progress.getLessonState(l.id)),
        )
      : nextModule
        ? undefined
        : readyLesson
  const key = nextModule ? keyFor(nextModule) : nextLesson ? 'lesson:' + nextLesson.id : undefined
  const due = (deck?.cards ?? [])
    .filter((c) => cards[c.id] && cards[c.id]!.dueAt <= now)
    .sort((a, b) => cards[a.id]!.dueAt - cards[b.id]!.dueAt)
  const courseId = nextLesson && catalog.getLessonModule(nextLesson.id)?.courseId
  // Use exactly the cards shown in the reader, including indirect prerequisite cards.
  const lessonCards = nextModule
    ? deck?.cards.filter((card) => card.id.startsWith(key + ':'))
    : courseId
      ? courseContents(workspace, courseId).find((row) => row.lesson.id === nextLesson?.id)?.cards
      : []
  const fresh = (lessonCards ?? [])
    .filter((card) => !cards[card.id])
    .sort((a, b) => Number(!!b.preview) - Number(!!a.preview))
  const newCard = fresh[0]
  const schedule = progress.progressState.unitReviews ?? {}
  const exercises = Object.entries(schedule)
    .filter(([, entry]) => entry && entry.dueAt <= now)
    .sort(([, a], [, b]) => a!.dueAt - b!.dueAt)
    .flatMap(([key]) => {
      const [courseId, id] = key.split(':')
      const unit = catalog.curriculum.degreeModules
        ?.find((c) => c.id === courseId)
        ?.units?.find((u) => u.id === id)
      return unit ? [{ key, unit: unit.review ?? unit }] : []
    })
  return { nextLesson, nextModule, reviews, exercises, key, fresh, due, newCard, daily }
}

export function selectStudyStep(
  workspace: LearningWorkspace,
  cards: FlashcardSchedule,
  now: number,
): StudyStep {
  const { catalog, progress } = workspace
  const { nextLesson, nextModule, reviews, exercises, due, newCard } = studyPlan(
    workspace,
    cards,
    now,
  )
  if (due[0]) return { kind: 'card', card: due[0], newCard: false }
  if (reviews[0]) return { kind: 'review', skillId: reviews[0] }
  if (exercises[0]) return { kind: 'exercise', ...exercises[0] }
  if (newCard) return { kind: 'card', card: newCard, newCard: true }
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
