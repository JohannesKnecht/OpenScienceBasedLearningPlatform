import { courseOf, titleOfCourse } from './goals'
import { titleOf } from './round'
import { lessonOf, rowKey } from './smallLessons'
import type { Learning } from './workspace'

/** A line of the list of what the learner can do: a finished topic or a small lesson of an open one. */
export interface Ability {
  key: string
  /** What the learner can do. An older lesson has only its title. */
  text: string
  /** Where it belongs. */
  from: string
}

/** The latest one comes first. Nobody has shown yet that they know what they have skipped without a question. */
export function abilitiesOf(learning: Learning): string[] {
  const { catalog, progress } = learning
  const { ideas = {} } = progress.progressState
  const isThere = (key: string) => key.startsWith('module:') || !!catalog.getRow(rowKey(key))
  // A finished topic stands for all of its lessons.
  const isShown = (key: string) => rowKey(key) === key || !progress.isUnitSolved(rowKey(key))
  return Object.keys(ideas)
    .filter((key) => !ideas[key]!.assumed && isThere(key) && isShown(key))
    .reverse()
}

/** What a lesson teaches, as the end of “Now you can”. */
export const canOf = (lesson: { can?: string } | undefined) => lesson?.can?.replace(/\.$/, '')

/** The texts of its course and of an open topic have to be there. */
export function abilityOf(learning: Learning, key: string): Ability {
  const { catalog } = learning
  const row = catalog.getRow(rowKey(key))
  return {
    key,
    text: canOf(lessonOf(catalog, key)) ?? titleOf(learning, key),
    from: (row?.size && row.title) || (titleOfCourse(learning, courseOf(key)) ?? ''),
  }
}
