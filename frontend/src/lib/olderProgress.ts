import { joined, tracesOf, type Ideas } from './memory'
import type { Learning } from './workspace'

const DAY = 86_400_000

/**
 * Before a lesson had one date, each of its cards and problems had its own. Join them, so nobody loses what the app
 * knows about their memory. Everything that was solved gets a date, also what the app never asked again and what an older
 * version of the app has solved in the meantime.
 */
export function ideasOfOlderProgress(
  { catalog, progress, deck, findCard }: Learning,
  now: number,
): Ideas {
  const state = progress.progressState
  function lessonOfSkill(id = '') {
    const lesson = catalog.getSkill(id)?.lessonIds[0] ?? ''
    const course = catalog.getLessonModule(lesson)?.courseId
    return course && course + ':' + lesson
  }
  function lessonOfCard(id: string) {
    const [, unit, study] = /^(?:unit:(.+)|(module:.+)):\d+$/.exec(id) ?? []
    return unit ?? study ?? lessonOfSkill(findCard(id)?.prerequisites[0])
  }

  const skills = Object.entries(state.skillProgress).flatMap(([id, skill]) => {
    const key = lessonOfSkill(id)
    // A missed review used to take a finished lesson away again. Now it only brings a question earlier.
    if (skill.state === 'learning' && skill.masteryCount) skill.state = 'mastered'
    if (!key || skill.state !== 'mastered') return []
    const last = Date.parse(skill.lastAssessedAt ?? skill.masteryAchievedAt ?? '') || now - 3 * DAY
    const due = Date.parse(skill.reviewDueAt ?? '') || now
    return [{ key, days: (due - last) / DAY, due, last }]
  })
  const solved = new Set(
    [
      ...(state.solvedUnits ?? []),
      ...(state.completedModules ?? []).map((id) => 'module:' + id),
      ...skills.map(({ key }) => key),
    ].filter((key) => !state.ideas?.[key]),
  )
  if (!solved.size) return {}
  const traces = [
    ...tracesOf(deck?.persistence?.load() ?? {}, lessonOfCard),
    ...tracesOf(state.unitReviews ?? {}, (key) => key),
    ...skills,
  ].filter(({ key }) => solved.has(key))
  const dated = new Set(traces.map(({ key }) => key))
  const others = [...solved].filter((key) => !dated.has(key))
  return joined(
    [...traces, ...others.map((key) => ({ key, days: 3, due: now, last: now - 3 * DAY }))],
    now,
  )
}
