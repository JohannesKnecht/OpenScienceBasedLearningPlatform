import type { CourseUnit, CurriculumDocument, Lesson, Question, SmallSteps } from './model'

type Joint = Required<Pick<SmallSteps, 'can' | 'screens' | 'words' | 'reviews'>>
/** A digest of the English lesson at the time of its last test. */
type Checked = { checked?: string }
/** The small lessons of a course by the published lesson at the end of each row. */
export type StepBank = Record<string, Joint & Checked & { steps: (CourseUnit & Checked)[] }>
/** German lessons by `row/step`, or by `row` for the last one. `of` is the digest of the English lesson that they translate. */
export type GermanSteps = Record<string, Partial<CourseUnit> & { of: string }>

/** Every published lesson with its key, for all kinds of courses. */
export function* rowsOf(document: CurriculumDocument): Generator<[key: string, row: Row]> {
  const courseOf = new Map(document.modules.map((row) => [row.id, row.courseId]))
  for (const lesson of document.lessons)
    yield [courseOf.get(lesson.moduleId)! + ':' + lesson.id, lesson]
  for (const course of document.degreeModules ?? [])
    for (const unit of course.units ?? []) yield [course.id + ':' + unit.id, unit]
}
type Row = (Lesson | CourseUnit) & { teaches?: unknown }

/**
 * Put the texts of the small lessons into a compiled curriculum, which itself knows only their titles. A German lesson takes
 * the place of the English one as long as it belongs to its present version. Returns the share of German lessons by course.
 */
export function addSteps(
  document: CurriculumDocument,
  banks: Record<string, StepBank>,
  german?: Record<string, GermanSteps>,
) {
  const count: Record<string, [german: number, all: number]> = {}
  for (const [key, row] of rowsOf(document)) {
    if (!row.steps) continue
    delete row.teaches
    const course = key.split(':')[0]!
    const entry = banks[course]?.[row.id]
    const told = <T extends Checked>(lesson: T, id: string): T => {
      const other = german?.[course]?.[id]
      const seen = (count[course] ??= [0, 0])
      seen[1]++
      if (!other || other.of !== lesson.checked) return lesson
      seen[0]++
      return bothAnswers(other, lesson)
    }
    if (entry && entry.steps.length !== row.steps.length)
      throw new Error('Compile the courses again. The small lessons of ' + key + ' have changed.')
    row.size = row.steps.length + 1
    row.steps = row.steps.map((step, i) => ({
      ...step,
      ...small(entry && told(entry.steps[i]!, row.id + '/' + step.id)),
      id: row.id + '/' + step.id,
    }))
    if (entry) {
      const { can, screens, words, reviews } = told(entry, row.id)
      Object.assign(row, { can, screens, words, reviews })
    }
  }
  return Object.fromEntries(
    Object.entries(count).map(([course, [some, all]]) => [course, some / all]),
  )
}

function small(step?: CourseUnit) {
  if (!step) return {}
  const {
    teaches: _teaches,
    checked: _checked,
    of: _of,
    ...texts
  } = step as CourseUnit & Record<string, unknown>
  return texts
}

/** The German lesson. Learners may type an answer in either language. Both versions have the same form. */
function bothAnswers<T extends object>(other: object, lesson: T): T {
  const merged = (a: unknown, b: unknown, key = ''): unknown => {
    if (!a || typeof a !== 'object') return a
    if (key === 'answers') return [...new Set([...(a as string[]), ...((b as string[]) ?? [])])]
    if (Array.isArray(a)) return a.map((item, i) => merged(item, (b as unknown[])?.[i]))
    // The empty boxes of a table are lists of answers too. The colours of a grid are a list, so they never get here.
    if (key === 'fill') return withBoxes(a as Table, b as Table)
    const from = b as Record<string, unknown> | undefined
    return Object.fromEntries(Object.entries(a).map(([k, v]) => [k, merged(v, from?.[k], k)]))
  }
  return { ...lesson, ...(merged(other, lesson) as object) }
}

type Table = NonNullable<Question['fill']>
const withBoxes = (german: Table, english: Table): Table => ({
  ...german,
  rows: german.rows.map((cells, y) =>
    cells.map((cell, x) =>
      Array.isArray(cell) ? [...new Set([...cell, ...(english.rows[y]?.[x] ?? [])])] : cell,
    ),
  ),
})
