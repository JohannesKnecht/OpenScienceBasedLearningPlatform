import { courseOf, titleOfCourse } from './goals'
import { language, t, type Language } from './language'
import { titleOf } from './round'
import { lessonOf, rowKey } from './smallLessons'
import type { Learning } from './workspace'

export interface Ability {
  key: string

  text: string

  from: string
}

export function abilitiesOf(learning: Learning): string[] {
  const { catalog, progress } = learning
  const { ideas = {} } = progress.progressState
  const isThere = (key: string) => key.startsWith('module:')
    ? !!catalog.curriculum.degreeModules?.some(item => 'module:' + item.id === key)
    : !!catalog.getRow(rowKey(key))
  const known = Object.keys(ideas).filter((key) => !ideas[key]!.assumed && isThere(key))

  const lines = new Set(known)
  return known.filter((key) => rowKey(key) === key || !lines.has(rowKey(key))).reverse()
}

export const canOf = (lesson: { can?: string } | undefined) => lesson?.can?.replace(/\.$/, '')

export function goalOf(row: { can?: string; objective?: string }, into: Language = language) {
  if (into === 'de' && !row.can && row.objective)
    return { label: t('Learning objective'), text: row.objective }
  const text = canOf(row) || row.objective?.replace(/\.$/, '')
  if (!text) return undefined
  const end = into === 'en' ? text.replace(/^[A-Z](?=[a-z])/, (first) => first.toLowerCase()) : text
  return { label: t('After this you can'), text: end }
}

export function abilityOf(learning: Learning, key: string): Ability {
  const { catalog } = learning
  const row = catalog.getRow(rowKey(key))
  return {
    key,
    text: canOf(lessonOf(catalog, key)) ?? titleOf(learning, key),
    from: (row?.size && row.title) || (titleOfCourse(learning, courseOf(key)) ?? ''),
  }
}
