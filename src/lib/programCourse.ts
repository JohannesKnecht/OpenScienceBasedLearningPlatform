import type { CurriculumCatalog } from '../runtime/catalog'
import type { CourseUnit, DegreeModule } from '../runtime/model'
import type { LearningProgress } from './learningEngine'
import { t } from './language'
import { nextInRow, solvedInRow, solvedRows } from './smallLessons'

export const educationGroups = [
  { id: 'school', label: 'School' },
  { id: 'university', label: 'University' },
] as const

export type EducationGroup = typeof educationGroups[number]['id']

export function educationGroup(field?: { grades?: Record<string, number> }): EducationGroup {
  return field?.grades ? 'school' : 'university'
}

export function courseStatus(course: DegreeModule, progress: LearningProgress) {
  const rows = solvedRows(progress.solvedUnits)
  let latest = -1
  let solved = 0
  let total = 0
  let next: CourseUnit | undefined
  for (const unit of course.units ?? []) {
    const row = rows.get(course.id + ':' + unit.id)
    total += unit.size ?? 1
    solved += solvedInRow(unit, row)
    latest = Math.max(latest, row?.latest ?? -1)
    if (!row?.whole) next ??= nextInRow(unit, row)
  }
  const caseStudied = progress.completedModules?.includes(course.id) ?? false
  return { latest, solved, total, next, caseStudied, done: !next && caseStudied }
}

export function termName(grades: boolean, semester: number) {
  if (grades) return semester === 0 ? t('Kindergarten') : t('Grade {n}', { n: semester })
  return t('Semester {semester}', { semester })
}

export function hasStudyPath(catalog: CurriculumCatalog, fieldId?: string) {
  if (!fieldId) return false
  const field = catalog.getTrack(fieldId)
  return field?.bachelorSemesters !== undefined ||
    (catalog.curriculum.degreeModules?.some((module) => module.fieldId === fieldId) ?? false)
}
