import type { CourseUnit, CurriculumDocument, Lesson } from './model'

export function* rowsOf(document: CurriculumDocument): Generator<[key: string, row: Row]> {
  const courseOf = new Map(document.modules.map((row) => [row.id, row.courseId]))
  for (const lesson of document.lessons)
    yield [courseOf.get(lesson.moduleId)! + ':' + lesson.id, lesson]
  for (const course of document.degreeModules ?? [])
    for (const unit of course.units ?? []) yield [course.id + ':' + unit.id, unit]
}
type Row = (Lesson | CourseUnit) & { teaches?: unknown; stepCards?: unknown }
