import type { CourseProblem, CourseUnit, DegreeModule } from '../content/model'
import type { LearningProgress } from './learningEngine'
import { t } from './language'

/** Older progress records only describe the original worked case. */
export function courseStatus(course: DegreeModule, progress: LearningProgress) {
  const keys = progress.solvedUnits ?? []
  let latest = -1
  let solved = 0
  let next: CourseUnit | undefined
  for (const unit of course.units ?? []) {
    const index = keys.indexOf(course.id + ':' + unit.id)
    if (index >= 0) {
      solved++
      latest = Math.max(latest, index)
    } else next ??= unit
  }
  const caseStudied = progress.completedModules?.includes(course.id) ?? false
  return { latest, solved, next, caseStudied, done: !next && caseStudied }
}

export function acceptsAnswer(unit: CourseProblem, input: string) {
  const normalize = (text: string) => {
    const value = text.trim().toLowerCase().replace(/−/g, '-').replace(/\s+/g, ' ')
    // Compare finite decimals without parsing code, dropping units or rounding long integers.
    if (!/^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(value)) return value
    const [whole, fraction] = value.replace(/^[+-]/, '').split(/[.,]/)
    const integer = whole?.replace(/^0+/, '') || '0'
    const decimal = fraction?.replace(/0+$/, '')
    const sign = value.startsWith('-') && (integer !== '0' || decimal) ? '-' : ''
    return sign + integer + (decimal ? '.' + decimal : '')
  }
  return !!input.trim() && unit.answers.some((answer) => normalize(answer) === normalize(input))
}

export function termName(fieldId: string, semester: number) {
  if (fieldId === 'field-school')
    return semester === 0 ? t('Kindergarten') : t('Grade {n}', { n: semester })
  return fieldId === 'field-med'
    ? t('Year {year} · Semester {semester}', { year: Math.ceil(semester / 2), semester })
    : t('Semester {semester}', { semester })
}
