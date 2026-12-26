import type { CurriculumCatalog } from '../content/catalog'
import type { DegreeModule } from '../content/model'
import type { LearningProgress } from './learningEngine'
import { courseStatus } from './programCourse'
import { rowKey } from './smallLessons'

/** A course in which a learner has settled, and how many lessons they have learned for its sake. */
export interface Home {
  course: string
  lessons: number
}
/** The way to a course: its own lessons and all lessons of other courses that it needs. */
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
    getLessonState: (id: string) => string
  }
}
type WithCatalog = Pick<Learner, 'catalog'>

/** The course of a lesson with the key `course:lesson`, `course:lesson/step` or `module:course`. */
export const courseOf = (key: string) => key.split(':')[key.startsWith('module:') ? 1 : 0]!

export const titleOfCourse = ({ catalog }: WithCatalog, id: string) =>
  (catalog.getCourse(id) ?? catalog.curriculum.degreeModules?.find((row) => row.id === id))?.title

/** The lesson of a base course that has this key. Some lessons of other courses have the same ID. */
export function baseIdOf({ catalog }: WithCatalog, key: string) {
  const id = rowKey(key).split(':')[1]!
  return catalog.getLessonModule(id)?.courseId === courseOf(key) ? id : undefined
}

/** Whether nothing of a course is left. */
export function isFinished({ catalog, progress }: Learner, id: string) {
  const course = catalog.curriculum.degreeModules?.find((row) => row.id === id)
  if (course) return courseStatus(course, progress.progressState).done
  const lessons = catalog.getOrderedCourseLessons(id)
  return lessons.every((lesson) => progress.getLessonState(lesson.id) === 'mastered')
}

/**
 * The course that a learner without a plan goes on with. They stay with their latest course until it is finished, and then go
 * back to the one before it.
 */
function homeOf(learner: Learner): string | undefined {
  const { homes = [], look } = learner.progress.progressState
  const latest = [...(look ? [look] : []), ...homes].map((home) => home.course).reverse()
  return latest.find((course) => !isFinished(learner, course))
}

function goalAt({ catalog }: WithCatalog, id: string): Goals {
  const course = catalog.curriculum.degreeModules?.find((row) => row.id === id)
  if (course) return { paths: [], courses: [course] }
  const targets = catalog.getOrderedCourseLessons(id).map((lesson) => lesson.id)
  const path = { courseId: id, targets, ids: catalog.getLessonStudyOrder(targets) }
  return { paths: [path], courses: [] }
}

/** The courses that the learner wants to learn. Without a plan that is the present one. */
export function goalsOf(learner: Learner): Goals | undefined {
  const { progress } = learner
  if (progress.hasExplicitSelection.value)
    return { paths: progress.selectedPaths.value, courses: progress.selectedModules.value }
  const home = homeOf(learner)
  return home ? goalAt(learner, home) : undefined
}

/** Tells whether a topic belongs to what the learner wants to learn or to something that this builds on. */
export function neededTopics(learner: Learner, goals = goalsOf(learner)): (key: string) => boolean {
  if (!goals) return () => true
  const { catalog } = learner
  const courses = new Set(goals.courses.map((course) => course.id))
  // The set grows during the loop, which also visits what was added.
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

/**
 * The course that needs this lesson, if the lesson comes from another one. A base course needs whatever lies on its way. A
 * degree course has no such way. It only needs the topics that have to come first.
 */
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

/** Fewer lessons than this are only a look into a course. */
const enough = 3

/** From now on this is the present course. A short visit to another one leaves nothing behind. */
export function settle(state: LearningProgress, course: string, lessons = enough) {
  const { homes = [] } = state
  const before = homes.find((home) => home.course === course)?.lessons ?? 0
  const others = homes.filter((home) => home.course !== course && home.lessons >= enough)
  state.homes = [...others, { course, lessons: before + lessons }]
  delete state.look
}

/**
 * The learner has solved a new lesson. A lesson that the present course needs counts for that one. Any other lesson is a look
 * into another subject. Three such lessons in a row make it the present course. A single one is enough if the present course
 * is finished or hardly begun, or if the learner has settled in the other one before.
 */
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

/**
 * The courses of two copies of the progress, as if the learner had learned on one device only. So one or two lessons on a new
 * device are only a look, and the learner goes on with the course that they were in before.
 */
export function joinHomes(older: Copy, newer: Copy): Homes {
  if (!newer.homes) {
    const { homes, look } = older
    // An earlier version did not name the courses of its lessons. Then the workspace finds them again.
    const lost = Object.keys(newer.ideas ?? {}).length > 0
    return lost ? { homes: undefined, look: undefined } : { homes, look }
  }
  const before = older.homes?.filter((home) => home.lessons >= enough) ?? []
  // Only the latest course can have so few lessons. If it stands first, it is the only one.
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
