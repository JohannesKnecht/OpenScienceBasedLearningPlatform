import { toRaw } from 'vue'
import type { CurriculumCatalog } from '../content/catalog'
import type { CourseUnit, CurriculumDocument, SmallSteps } from '../content/model'
import { rowsOf } from '../content/steps'
import type { Flashcard } from './flashcardEngine'
import type { LearningProgress } from './learningEngine'
import { t } from './language'
import { canType } from './answers'

/**
 * A small lesson has the key `course:lesson/step`. The published lesson at the end of its row keeps the key
 * `course:lesson` that learners have saved before.
 */
export const rowKey = (key: string) => key.split('/')[0]!

export interface SolvedRow {
  /** The learner solved the published lesson. Then every small lesson in front of it counts too. */
  whole: boolean
  steps: Set<string>
  /** The place of the last solved lesson in the record. */
  latest: number
}
const records = new WeakMap<object, { count: number; rows: Map<string, SolvedRow> }>()

/** The solved lessons by published lesson. A record only grows, so each lesson is read once. */
export function solvedRows(keys: readonly string[] = []) {
  const count = keys.length
  const raw = toRaw(keys)
  let record = records.get(raw)
  if (!record || record.count > count) records.set(raw, (record = { count: 0, rows: new Map() }))
  for (; record.count < count; record.count++) {
    const key = raw[record.count]!
    const name = rowKey(key)
    let row = record.rows.get(name)
    if (!row) record.rows.set(name, (row = { whole: false, steps: new Set(), latest: 0 }))
    if (name === key) row.whole = true
    else row.steps.add(key.slice(key.indexOf(':') + 1))
    row.latest = record.count
  }
  return record.rows
}

/** The same count for the progress of this browser and for a backup, also for one from an earlier version of the app. */
export function lessonsLearned(
  state: Pick<LearningProgress, 'solvedUnits' | 'skillProgress' | 'ideas'>,
) {
  const skills = Object.values(state.skillProgress).filter((skill) => skill.state === 'mastered')
  const skipped = Object.values(state.ideas ?? {}).filter((idea) => idea.skipped)
  return (state.solvedUnits?.length ?? 0) + skills.length - skipped.length
}

/** The first lesson of a row that the learner has not solved. The index alone cannot name a small one. */
export function nextInRow<T extends SmallSteps>(row: T, solved?: SolvedRow): T | CourseUnit {
  return row.steps?.find((step) => !solved?.steps.has(step.id)) ?? row
}

/**
 * The IDs of the lessons in a row that the learner has solved. Whoever solves the last one needs none of the others. A topic
 * that the learner has skipped shows what they have really done.
 */
export function solvedLessons(
  progress: {
    progressState: Pick<LearningProgress, 'solvedUnits' | 'ideas'>
    isUnitSolved: (key: string) => boolean
  },
  key: string,
  row: SmallSteps & { id: string },
) {
  const { solvedUnits, ideas } = progress.progressState
  const all = progress.isUnitSolved(key) && !ideas?.[key]?.assumed
  const steps = solvedRows(solvedUnits).get(key)?.steps
  const lessons = [...(row.steps ?? []), row].map((item) => item.id)
  return new Set(lessons.filter((id) => all || steps?.has(id)))
}

/** How many lessons of a row the learner has solved. */
export function solvedInRow(row: SmallSteps, solved?: SolvedRow) {
  const size = row.size ?? 1
  return solved?.whole ? size : Math.min(solved?.steps.size ?? 0, size - 1)
}

/** The lesson behind a key, once the texts of its course are there. */
export function lessonOf(catalog: CurriculumCatalog, key: string) {
  const row = catalog.getRow(rowKey(key))
  if (!row || rowKey(key) === key) return row
  const id = key.slice(key.indexOf(':') + 1)
  return row.steps?.find((step) => step.id === id)
}

const cardId = /^unit:([^:]+:[^:/]+\/[^:/]+):([1-9]\d?)$/

/** A card of a small lesson. The index does not list it, but the ID in the learner's schedule says where it belongs. */
export function stepCard(catalog: CurriculumCatalog, id: string): Flashcard | undefined {
  const [, key, place] = cardId.exec(id) ?? []
  if (!key || !catalog.getRow(rowKey(key))?.size) return undefined
  const unit = () => lessonOf(catalog, key) as CourseUnit | undefined
  const card = () => unit()?.cards?.[Number(place) - 1]
  return {
    id,
    moduleId: key.split(':')[0]!,
    kind: 'theorem',
    label: t('Flashcard'),
    get front() {
      return card()?.[0] ?? ''
    },
    get back() {
      return card()?.[1] ?? ''
    },
    get wrong() {
      return card()?.[2]
    },
    get typed() {
      return !!canType(card()?.[1] ?? '')
    },
    get keep() {
      return unit()?.lesson
    },
    prerequisites: [],
  }
}

/** A test for the IDs that may stand in a learner's schedule: the cards of the deck and those of small lessons. */
export function stepCardIds(document: CurriculumDocument, cards: readonly Flashcard[]) {
  const ids = new Set(cards.map((card) => card.id))
  const rows = new Set([...rowsOf(document)].flatMap(([key, row]) => (row.size ? key : [])))
  return (id: string) => ids.has(id) || rows.has(rowKey(cardId.exec(id)?.[1] ?? ''))
}

/** The cards of a small lesson once its texts are there. */
export function cardsOf(catalog: CurriculumCatalog, key: string) {
  const unit = lessonOf(catalog, key) as CourseUnit | undefined
  return (unit?.cards ?? []).flatMap((_, i) => stepCard(catalog, `unit:${key}:${i + 1}`) ?? [])
}

/** What the play view needs of a lesson, for all kinds of courses. A base lesson at the end of a row has no own problem. */
export function playable(catalog: CurriculumCatalog, key: string): CourseUnit | undefined {
  const lesson = lessonOf(catalog, key)
  if (!lesson || !('sections' in lesson)) return lesson as CourseUnit | undefined
  const { id, title, can, screens, words, sections } = lesson
  const keep = sections[0]?.body[0] ?? ''
  return {
    id,
    title,
    can,
    screens,
    words,
    lesson: keep,
    task: '',
    answers: [],
    solution: '',
    cards: [],
  }
}

/** The lesson after this one: the next in its row, then the first of the next row of the course. */
export function lessonAfter(catalog: CurriculumCatalog, key: string): string | undefined {
  const course = key.split(':')[0]!
  const steps = catalog.getRow(rowKey(key))?.steps ?? []
  if (rowKey(key) !== key) {
    const place = steps.findIndex((step) => course + ':' + step.id === key)
    const next = steps[place + 1]
    return next ? course + ':' + next.id : rowKey(key)
  }
  const rows =
    catalog.curriculum.degreeModules?.find((row) => row.id === course)?.units ??
    catalog.getOrderedCourseLessons(course)
  const next = rows[rows.findIndex((row) => course + ':' + row.id === key) + 1]
  return next?.steps?.[0] && course + ':' + next.steps[0].id
}

/** The address of a lesson in the play view. */
export function playRoute(key: string, active = false) {
  const [course, id] = key.split(':') as [string, string]
  const [row, step] = id.split('/')
  return {
    name: 'play',
    params: { course, row, step: step ?? '' },
    query: active ? { session: 'active' } : {},
  }
}

/** A learner who knows a topic can go from its first small lesson straight to the problem at its end. */
export function knownRoute(catalog: CurriculumCatalog, key: string, active = false) {
  const row = rowKey(key)
  const first = catalog.getRow(row)?.steps?.[0]
  if (!first || key !== `${row.split(':')[0]}:${first.id}`) return undefined
  const page = playRoute(row, active)
  return { ...page, query: { ...page.query, known: 'yes' } }
}
