import type { CourseProblem, CourseUnit, DegreeModule, Lesson } from '../content/model'
import { localDate } from './activity'
import type { Flashcard, FlashcardSchedule } from './flashcardEngine'
import { courseContents } from './courseContents'
import { courseStatus } from './programCourse'
import { cardsOf, laterProblem, lessonOf, nextInRow, rowKey, solvedRows } from './smallLessons'
import type { LearningWorkspace } from './workspace'

export type StudyStep =
  | { kind: 'review'; skillId: string }
  | { kind: 'card'; card: Flashcard; newCard: boolean }
  | { kind: 'lesson'; lesson: Lesson; warmup: boolean }
  /** A small lesson, or the lesson at the end of its row. */
  | { kind: 'small'; key: string }
  | { kind: 'exercise'; key: string; unit: CourseProblem }
  | { kind: 'module'; module: DegreeModule }
  | { kind: 'done' }

/** The course whose texts a step shows. */
export function stepCourse({ catalog }: LearningWorkspace, step: StudyStep): string | undefined {
  const ofLesson = (id?: string) => id && catalog.getLessonModule(id)?.courseId
  const ofSkill = (id?: string) => ofLesson(id && catalog.getSkill(id)?.lessonIds[0]) || undefined
  if (step.kind === 'module') return step.module.id
  if (step.kind === 'lesson') return ofLesson(step.lesson.id) || undefined
  if (step.kind === 'exercise' || step.kind === 'small') return step.key.split(':')[0]
  if (step.kind === 'review') return ofSkill(step.skillId)
  if (step.kind === 'card') return step.card.moduleId ?? ofSkill(step.card.prerequisites[0])
}

/** The latest solved lessons in rows of small ones. Their new cards come up in the next session, also after free play. */
function latelySolved({ catalog, progress }: LearningWorkspace) {
  const keys = (progress.progressState.solvedUnits ?? []).slice(-40)
  return keys.filter((key) => catalog.getRow(rowKey(key))?.size)
}

/** The course of a step and the rows of small lessons whose texts it needs. */
export function stepTexts(workspace: LearningWorkspace, step: StudyStep) {
  const key =
    step.kind === 'card'
      ? /^unit:(.+):\d+$/.exec(step.card.id)?.[1]
      : step.kind === 'small' || step.kind === 'exercise'
        ? step.key
        : undefined
  const rows = [...latelySolved(workspace), ...(key ? [key] : [])].map(rowKey)
  return [...new Set([stepCourse(workspace, step), ...rows])].filter((id): id is string => !!id)
}

/** The courses that this learner needs next, all rows with something to review and the next rows of each course. */
export function learnersTexts(workspace: LearningWorkspace, cards: FlashcardSchedule, now: number) {
  const { catalog, progress } = workspace
  const courses = learnersCourses(workspace, cards, now)
  const rows = solvedRows(progress.progressState.solvedUnits)
  const ahead = courses.flatMap((id) => {
    const units = catalog.curriculum.degreeModules?.find((row) => row.id === id)?.units
    const next = units
      ? units.filter((unit) => !rows.get(id + ':' + unit.id)?.whole)
      : catalog
          .getOrderedCourseLessons(id)
          .filter((lesson) => progress.getLessonState(lesson.id) !== 'mastered')
    return next.slice(0, 12).map((row) => id + ':' + row.id)
  })
  return [...new Set([...courses, ...ahead, ...rows.keys()])]
}

/** The courses that this learner needs next: the plan, everything started and the course of the next step. */
export function learnersCourses(
  workspace: LearningWorkspace,
  cards: FlashcardSchedule,
  now: number,
) {
  const { catalog, progress, deck, findCard } = workspace
  const state = progress.progressState
  const known = new Set(
    [...catalog.allCourses, ...(catalog.curriculum.degreeModules ?? [])].map((row) => row.id),
  )
  const started = [
    ...(state.solvedUnits ?? []).map((key) => key.split(':')[0]),
    ...(state.completedModules ?? []),
    ...Object.keys(cards)
      .flatMap((id) => (deck && findCard(id)) || [])
      .map((card) => stepCourse(workspace, { kind: 'card', card, newCard: false })),
    ...Object.entries(state.skillProgress)
      .filter(([, skill]) => skill.state !== 'not_started')
      .map(([skillId]) => stepCourse(workspace, { kind: 'review', skillId })),
  ]
  const planned = [
    ...progress.selectedPaths.value.map((path) => path.courseId),
    ...progress.selectedModules.value.map((course) => course.id),
  ]
  const next = stepCourse(workspace, selectStudyStep(workspace, cards, now))
  return [...new Set([next, ...planned, ...started])].filter(
    (id): id is string => !!id && known.has(id),
  )
}

/** The dashboard and the session use the same eligibility and ordering rules. */
export function studyPlan(workspace: LearningWorkspace, cards: FlashcardSchedule, now: number) {
  const { catalog, progress, deck, findCard } = workspace
  const rows = solvedRows(progress.progressState.solvedUnits)
  const hasGoal = progress.hasExplicitSelection.value
  const modules = hasGoal
    ? progress.selectedModules.value
    : (catalog.curriculum.degreeModules ?? [])
  const statuses = new Map(modules.map((m) => [m.id, courseStatus(m, progress.progressState)]))
  const pending = new Set(modules.filter((m) => !statuses.get(m.id)?.done).map((m) => m.id))
  for (const path of progress.selectedPaths.value) {
    if (path.targets.some((id) => progress.getLessonState(id) !== 'mastered'))
      pending.add(path.courseId)
  }
  if (!hasGoal) {
    // All programs include their shared foundation courses too. A module
    // must not jump ahead of an unfinished selected prerequisite course.
    for (const course of catalog.allCourses) {
      if (
        catalog
          .getOrderedCourseLessons(course.id)
          .some((lesson) => progress.getLessonState(lesson.id) !== 'mastered')
      )
        pending.add(course.id)
    }
  }
  // Use prerequisite order among selected modules. A learner with prior
  // knowledge can also choose a single advanced topic directly.
  // Rotate eligible subjects by the most recently solved exercise, also after a reload.
  const unit = modules
    .filter((m) => pending.has(m.id) && m.requires.every((id) => !pending.has(id)))
    .sort((a, b) => statuses.get(a.id)!.latest - statuses.get(b.id)!.latest)[0]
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
  const paused = daily.remaining === 0
  function keyFor(course: DegreeModule) {
    const next = statuses.get(course.id)?.next
    return next ? 'unit:' + course.id + ':' + next.id : 'module:' + course.id
  }
  function courseLesson(id: string) {
    return catalog.getLessonModule(id)?.courseId + ':' + id
  }
  function lessonKey(lesson: Lesson) {
    const next = nextInRow(lesson, rows.get(courseLesson(lesson.id)))
    return next === lesson
      ? 'lesson:' + lesson.id
      : 'unit:' + courseLesson(lesson.id).split(':')[0] + ':' + next.id
  }
  /** The published lesson to which a key of the daily plan belongs. */
  function rowOf(key: string) {
    return key.startsWith('lesson:') ? courseLesson(key.slice(7)) : rowKey(key.replace(/^\w+:/, ''))
  }
  // A pinned lesson stays pinned while it is in the current selection.
  // Removing its course must not strand the remaining daily slot until midnight.
  // A row of small lessons goes on for the rest of the day before another subject follows.
  const last = progress.progressState.dailyLesson
  const held = daily.current ?? (last?.date === localDate(now) ? last.key : undefined)
  const pinnedModule = held
    ? modules.find((m) => pending.has(m.id) && rowOf(keyFor(m)) === rowOf(held))
    : undefined
  const pinnedLesson =
    held && !pinnedModule
      ? lessons.find(
          (l) =>
            courseLesson(l.id) === rowOf(held) &&
            ['ready', 'learning'].includes(progress.getLessonState(l.id)),
        )
      : undefined
  const nextModule =
    paused || pinnedLesson
      ? undefined
      : (pinnedModule ??
        (readyLesson &&
        (progress.progressState.lastStudyFormat === 'module' ||
          (!hasGoal && !progress.progressState.lastStudyFormat))
          ? undefined
          : unit))
  const nextLesson = paused || nextModule ? undefined : (pinnedLesson ?? readyLesson)
  const key = nextModule ? keyFor(nextModule) : nextLesson ? lessonKey(nextLesson) : undefined
  const replacePinned = !!daily.current && daily.current !== key
  const due = !deck
    ? []
    : Object.keys(cards)
        .filter((id) => cards[id]!.dueAt <= now)
        .sort((a, b) => cards[a]!.dueAt - cards[b]!.dueAt)
        .flatMap((id) => findCard(id) ?? [])
  function cardsFor(key: string | undefined) {
    if (!key) return []
    if (key.includes('/')) return deck ? cardsOf(catalog, key.slice(5)) : []
    if (key.startsWith('unit:') || key.startsWith('module:'))
      return deck?.cards.filter((card) => card.id.startsWith(key + ':')) ?? []
    const lesson = catalog.getLesson(key.slice(7))
    const courseId = lesson && catalog.getLessonModule(lesson.id)?.courseId
    return courseId && lesson
      ? (courseContents(workspace, courseId).find((row) => row.lesson.id === lesson.id)?.cards ??
          [])
      : []
  }
  function unseen(key: string | undefined) {
    return cardsFor(key)
      .filter((card) => !cards[card.id])
      .sort((a, b) => Number(!!b.preview) - Number(!!a.preview))
  }
  // The recorded daily lesson remains the anchor after its assessment passes,
  // even when a reload, a goal change or the next daily slot changes the plan.
  // Never introduce cards from the *next* lesson before it has been taught.
  const previous = progress.progressState.dailyLesson?.key
  const taughtKey =
    previous &&
    (previous.startsWith('lesson:')
      ? progress.getLessonState(previous.slice(7)) === 'mastered'
      : previous.startsWith('unit:')
        ? progress.isUnitSolved(previous.slice(5))
        : previous.startsWith('module:') &&
          progress.progressState.completedModules?.includes(previous.slice(7)))
      ? previous
      : undefined
  const taught = new Set(taughtKey ? [taughtKey] : [])
  for (const key of latelySolved(workspace)) {
    const lesson = catalog.getLesson(rowKey(key).split(':')[1]!)
    taught.add('unit:' + key)
    if (lesson && progress.getLessonState(lesson.id) === 'mastered')
      taught.add('lesson:' + lesson.id)
  }
  const taughtFresh = [...taught].flatMap(unseen)
  const plannedFresh = unseen(key)
  const newCard = taughtFresh[0]
  const schedule = progress.progressState.unitReviews ?? {}
  const exercises = Object.entries(schedule)
    .filter(([, entry]) => entry && entry.dueAt <= now)
    .sort(([, a], [, b]) => a!.dueAt - b!.dueAt)
    .flatMap(([key, entry]) => {
      const unit = lessonOf(catalog, key) as CourseUnit | undefined
      if (unit) return [{ key, unit: laterProblem(unit, (entry!.memory?.reps ?? 1) - 1) }]
      // The problem of a small lesson arrives with its texts. Nobody can solve a lesson that was taken out.
      const row = catalog.getRow(rowKey(key))
      return row?.size && !row.steps ? [{ key, unit: { task: '', answers: [], solution: '' } }] : []
    })
  const reviewCount = due.length + reviews.length + exercises.length
  const resumeRecall =
    taughtFresh.length > 0 ||
    (!!taughtKey &&
      (daily.completed > 0 || workspace.session.state.completed > 0) &&
      reviewCount > 0)
  return {
    nextLesson,
    nextModule,
    reviews,
    exercises,
    key,
    fresh: resumeRecall ? taughtFresh : plannedFresh,
    due,
    newCard,
    daily,
    replacePinned,
    taughtFresh,
    plannedFresh,
    resumeRecall,
    reviewCount,
  }
}

export function selectStudyStep(
  workspace: LearningWorkspace,
  cards: FlashcardSchedule,
  now: number,
): StudyStep {
  const { catalog, progress } = workspace
  const plan = studyPlan(workspace, cards, now)
  const { nextLesson, nextModule, key, reviews, exercises, due, newCard, resumeRecall } = plan
  function newLesson(): StudyStep | undefined {
    const small = key?.startsWith('lesson:')
      ? catalog.getLessonModule(key.slice(7))?.courseId + key.slice(6)
      : key?.replace(/^\w+:/, '')
    if (small && catalog.getRow(rowKey(small))?.size) return { kind: 'small', key: small }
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
  }
  // The first step on a new study day is teaching, not a recall prompt.
  // Finish any interrupted recall round before opening the next lesson.
  if (!resumeRecall) {
    const next = newLesson()
    if (next) return next
  }
  if (due[0]) return { kind: 'card', card: due[0], newCard: false }
  if (reviews[0]) return { kind: 'review', skillId: reviews[0] }
  if (exercises[0]) return { kind: 'exercise', ...exercises[0] }
  if (newCard) return { kind: 'card', card: newCard, newCard: true }
  return newLesson() ?? { kind: 'done' }
}
