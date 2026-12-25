import type { CourseUnit, CurriculumDocument, Lesson, SmallSteps } from './model'

type Entry = Required<Pick<SmallSteps, 'can' | 'screens' | 'words' | 'reviews'>> & {
  steps: CourseUnit[]
}
/** The small lessons of a course by the published lesson at the end of each row. */
export type StepBank = Record<string, Entry>

/** Every published lesson with its key, for all kinds of courses. */
export function* rowsOf(document: CurriculumDocument): Generator<[key: string, row: Row]> {
  const courseOf = new Map(document.modules.map((row) => [row.id, row.courseId]))
  for (const lesson of document.lessons)
    yield [courseOf.get(lesson.moduleId)! + ':' + lesson.id, lesson]
  for (const course of document.degreeModules ?? [])
    for (const unit of course.units ?? []) yield [course.id + ':' + unit.id, unit]
}
type Row = (Lesson | CourseUnit) & { teaches?: unknown }

/** Put the texts of the small lessons into a compiled curriculum, which itself knows only their titles. */
export function addSteps(document: CurriculumDocument, banks: Record<string, StepBank>) {
  for (const [key, row] of rowsOf(document)) {
    if (!row.steps) continue
    delete row.teaches
    const entry = banks[key.split(':')[0]!]?.[row.id]
    if (entry && entry.steps.length !== row.steps.length)
      throw new Error('Compile the courses again. The small lessons of ' + key + ' have changed.')
    row.size = row.steps.length + 1
    row.steps = row.steps.map((step, i) => ({
      ...step,
      ...small(entry?.steps[i]),
      id: row.id + '/' + step.id,
    }))
    if (entry) {
      const { can, screens, words, reviews } = entry
      Object.assign(row, { can, screens, words, reviews })
    }
  }
}

function small(step?: CourseUnit) {
  if (!step) return {}
  const {
    teaches: _teaches,
    checked: _checked,
    ...texts
  } = step as CourseUnit & Record<string, unknown>
  return texts
}
