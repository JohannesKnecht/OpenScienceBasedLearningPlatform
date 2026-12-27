import type { CurriculumCatalog } from '../runtime/catalog'
import type { DegreeModule } from '../runtime/model'
import type { LearningProgress } from './learningEngine'
import { courseStatus } from './programCourse'
import { rowKey } from './smallLessons'

export interface Home {
  course: string
  lessons: number
}

interface Path {
  courseId: string
  targets: string[]
  ids: string[]
}
interface Goals {
  paths: Path[]
  courses: DegreeModule[]
}
interface Learner {
  catalog: CurriculumCatalog
  progress: {
    progressState: LearningProgress
    hasExplicitSelection: { readonly value: boolean }
    selectedPaths: { readonly value: Path[] }
    selectedModules: { readonly value: DegreeModule[] }
    isLessonKnown: (id: string) => boolean
    isLessonUnlocked: (id: string) => boolean
  }
}
type WithCatalog = Pick<Learner, 'catalog'>

export const courseOf = (key: string) => key.split(':')[key.startsWith('module:') ? 1 : 0]!

export const titleOfCourse = ({ catalog }: WithCatalog, id: string) =>
  (catalog.getCourse(id) ?? catalog.curriculum.degreeModules?.find((row) => row.id === id))?.title

export function baseIdOf({ catalog }: WithCatalog, key: string) {
  const id = rowKey(key).split(':')[1]!
  return catalog.getLessonModule(id)?.courseId === courseOf(key) ? id : undefined
}

export function masteredTopics({ catalog, progress }: Learner): ReadonlySet<string> {
  const ids = catalog.allLessons.map((lesson) => lesson.id)
  return new Set(ids.filter(progress.isLessonKnown))
}

export function wayTo(learner: Learner, targets: string[], known?: ReadonlySet<string>) {
  // For a small selection, only read progress on branches we actually visit.
  return learner.catalog.getLessonStudyOrder(
    targets,
    (id) => known?.has(id) ?? learner.progress.isLessonKnown(id),
  )
}

export function wholeWay(learner: Learner, targets: string[], known = masteredTopics(learner)) {
  const ahead = new Set(wayTo(learner, targets, known))
  const way = learner.catalog.getLessonGraphPathLessonIds(targets)
  return way.filter((id) => ahead.has(id) || known.has(id))
}

export function isFinished({ catalog, progress }: Learner, id: string) {
  const course = catalog.curriculum.degreeModules?.find((row) => row.id === id)
  if (course) return courseStatus(course, progress.progressState).done
  const lessons = catalog.getOrderedCourseLessons(id)
  return lessons.every((lesson) => progress.isLessonKnown(lesson.id))
}

function homeOf(learner: Learner): string | undefined {
  const { homes = [], look } = learner.progress.progressState
  const latest = [...(look ? [look] : []), ...homes].map((home) => home.course).reverse()
  // A paused course remains unfinished, but should not strand a returning learner.
  return latest.find((id) => {
    if (!learner.catalog.getCourse(id)) return !isFinished(learner, id)
    const pending = learner.catalog.getOrderedCourseLessons(id)
      .filter(lesson => lesson.metadata.status !== 'unpublished' && !learner.progress.isLessonKnown(lesson.id))
      .map(lesson => lesson.id)
    return pending.some(learner.progress.isLessonUnlocked) ||
      wayTo(learner, pending).some(learner.progress.isLessonUnlocked)
  })
}

function goalAt({ catalog }: WithCatalog, id: string): Goals {
  const course = catalog.curriculum.degreeModules?.find((row) => row.id === id)
  if (course) return { paths: [], courses: [course] }
  const targets = catalog.getOrderedCourseLessons(id)
    .filter((lesson) => lesson.metadata.status !== 'unpublished')
    .map((lesson) => lesson.id)
  const path = { courseId: id, targets, ids: catalog.getLessonStudyOrder(targets) }
  return { paths: [path], courses: [] }
}

export function goalsOf(learner: Learner): Goals | undefined {
  const { progress } = learner
  if (progress.hasExplicitSelection.value)
    return { paths: progress.selectedPaths.value, courses: progress.selectedModules.value }
  const home = homeOf(learner)
  return home ? goalAt(learner, home) : undefined
}

export function neededTopics(learner: Learner, goals = goalsOf(learner)): (key: string) => boolean {
  if (!goals) return () => true
  const { catalog } = learner
  const courses = new Set(goals.courses.map((course) => course.id))

  for (const id of courses) {
    const course = catalog.curriculum.degreeModules?.find((row) => row.id === id)
    for (const need of course?.requires ?? []) courses.add(need)
  }
  const lessons = [...courses].flatMap((id) => catalog.getOrderedCourseLessons(id))
  const ids = new Set([
    ...goals.paths.flatMap((path) => path.ids),
    ...catalog.getLessonStudyOrder(lessons.map((lesson) => lesson.id)),
  ])
  return (key) => {
    const id = baseIdOf(learner, key)
    return id ? ids.has(id) : courses.has(courseOf(key))
  }
}

export function neededFor(learner: Learner, key: string): string | undefined {
  const { paths, courses } = goalsOf(learner) ?? { paths: [], courses: [] }
  const own = courseOf(key)
  if (paths.some((path) => path.courseId === own) || courses.some((course) => course.id === own))
    return undefined
  const id = baseIdOf(learner, key)
  const path = id && paths.find((path) => path.ids.includes(id))
  if (path) return path.courseId
  const { first = [] } = learner.progress.progressState
  return courses.find((course) => {
    const firsts = first.filter(neededTopics(learner, { paths: [], courses: [course] }))
    const ends = firsts.flatMap((row) => baseIdOf(learner, row) ?? [])
    return (
      firsts.includes(rowKey(key)) ||
      (!!id && learner.catalog.getLessonStudyOrder(ends).includes(id))
    )
  })?.id
}

const enough = 3

export function settle(state: LearningProgress, course: string, lessons = enough) {
  const { homes = [] } = state
  const before = homes.find((home) => home.course === course)?.lessons ?? 0
  const others = homes.filter((home) => home.course !== course && home.lessons >= enough)
  state.homes = [...others, { course, lessons: before + lessons }]
  delete state.look
}

export function visit(learner: Learner, key: string) {
  const { progressState: state } = learner.progress
  const { homes = [], look } = state
  const course = neededFor(learner, key) ?? courseOf(key)
  const lessons = look?.course === course ? look.lessons + 1 : 1
  const present = homes[homes.length - 1]
  if (
    !present ||
    present.lessons < enough ||
    lessons >= enough ||
    homes.some((home) => home.course === course) ||
    isFinished(learner, present.course)
  )
    settle(state, course, lessons)
  else state.look = { course, lessons }
}

type Homes = Pick<LearningProgress, 'homes' | 'look'>
type Copy = Homes & Pick<LearningProgress, 'ideas'>

export function joinHomes(older: Copy, newer: Copy): Homes {
  if (!newer.homes) {
    const { homes, look } = older

    const lost = Object.keys(newer.ideas ?? {}).length > 0
    return lost ? { homes: undefined, look: undefined } : { homes, look }
  }
  const before = older.homes?.filter((home) => home.lessons >= enough) ?? []

  const [first] = newer.homes
  if (first && first.lessons < enough && before.length) return { homes: before, look: first }
  const lessons = new Map(before.map((home) => [home.course, home.lessons]))
  const homes = newer.homes.map((home) => {
    const others = lessons.get(home.course) ?? 0
    lessons.delete(home.course)
    return { ...home, lessons: Math.max(home.lessons, others) }
  })
  return {
    homes: [...before.filter((home) => lessons.has(home.course)), ...homes],
    look: newer.look,
  }
}
