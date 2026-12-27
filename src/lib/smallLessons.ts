import { toRaw } from 'vue'
import type { CurriculumCatalog } from '../runtime/catalog'
import type { CourseUnit, CurriculumDocument, SmallSteps } from '../runtime/model'
import { rowsOf } from '../runtime/steps'
import type { Flashcard } from './flashcardEngine'
import type { LearningProgress } from './learningEngine'
import { t } from './language'
import { canType } from './answers'

export const rowKey = (key: string) => key.split('/')[0]!

export interface SolvedRow {

  whole: boolean
  steps: Set<string>

  latest: number
}
const records = new WeakMap<object, { count: number; rows: Map<string, SolvedRow> }>()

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

export function lessonsLearned(
  state: Pick<LearningProgress, 'solvedUnits' | 'skillProgress' | 'ideas'>,
  catalog?: CurriculumCatalog,
  legacySkillIds?: ReadonlyMap<string, string>,
) {
  const skills = Object.entries(state.skillProgress).filter(([, skill]) => skill.state === 'mastered')
  if (!catalog) {
    const skipped = Object.values(state.ideas ?? {}).filter((idea) => idea.skipped)
    return (state.solvedUnits?.length ?? 0) + skills.length - skipped.length
  }

  const completed = new Set<string>()
  for (const key of state.solvedUnits ?? []) {
    if (state.ideas?.[key]?.skipped || state.ideas?.[key]?.assumed) continue
    // The split edition encodes course, row and optional step in the published lesson ID.
    const match = /^([^:/]+):([^:/]+)(?:\/([^:/]+))?$/.exec(key)
    const candidate = match && `${match[1]}:${match.slice(1).filter(Boolean).join('__')}`
    const unit = candidate && !catalog.getRow(key) && catalog.getRow(candidate) ? candidate : key
    completed.add('unit:' + unit)
  }
  for (const [id, skill] of skills) {
    const alias = legacySkillIds?.get(id)
    const lesson = catalog.getSkill(alias ?? id)?.lessonIds[0]
    const course = lesson && catalog.getLessonModule(lesson)?.courseId
    if (!lesson || !course) {
      completed.add('skill:' + id)
      continue
    }
    const key = `${course}:${lesson}`
    const prior = alias && state.ideas?.[`${course}:${id}`]
    const idea = prior || state.ideas?.[key]
    if (idea?.skipped || (idea?.assumed && !skill.masteryCount)) continue
    completed.add('unit:' + key)
  }
  return completed.size
}

export function nextInRow<T extends SmallSteps>(row: T, solved?: SolvedRow): T | CourseUnit {
  return row.steps?.find((step) => !solved?.steps.has(step.id)) ?? row
}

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

export function solvedSteps(row: SmallSteps, solved?: SolvedRow) {
  const ids = row.steps?.map((step) => step.id).filter((id) => solved?.steps.has(id))
  return Math.min(ids?.length ?? solved?.steps.size ?? 0, (row.size ?? 1) - 1)
}

export const solvedInRow = (row: SmallSteps, solved?: SolvedRow) =>
  solved?.whole ? (row.size ?? 1) : solvedSteps(row, solved)

export function lessonOf(catalog: CurriculumCatalog, key: string) {
  const row = catalog.getRow(rowKey(key))
  if (!row || rowKey(key) === key) return row
  const id = key.slice(key.indexOf(':') + 1)
  return row.steps?.find((step) => step.id === id)
}

const cardId = /^unit:([^:]+:[^:/]+\/[^:/]+):([1-9]\d?)$/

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
    get figure() {
      return card()?.[3]
    },
    get keep() {
      return unit()?.lesson
    },
    prerequisites: [],
  }
}

export function stepCardIds(document: CurriculumDocument, cards: readonly Flashcard[]) {
  const ids = new Set(cards.map((card) => card.id))
  const rows = new Set([...rowsOf(document)].flatMap(([key, row]) => (row.size ? key : [])))
  return (id: string) => ids.has(id) || rows.has(rowKey(cardId.exec(id)?.[1] ?? ''))
}

export function cardsOf(catalog: CurriculumCatalog, key: string) {
  const unit = lessonOf(catalog, key) as CourseUnit | undefined
  return (unit?.cards ?? []).flatMap((_, i) => stepCard(catalog, `unit:${key}:${i + 1}`) ?? [])
}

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
  return next && next.size ? course + ':' + (next.steps?.[0]?.id ?? next.id) : undefined
}

export function playRoute(key: string, active = false) {
  const [course, id] = key.split(':') as [string, string]
  const [row, step] = id.split('/')
  return {
    name: 'play',
    params: { course, row, step: step ?? null },
    query: active ? { session: 'active' } : {},
  }
}

export function knownRoute(catalog: CurriculumCatalog, key: string, active = false) {
  const row = rowKey(key)
  const first = catalog.getRow(row)?.steps?.[0]
  if (!first || key !== `${row.split(':')[0]}:${first.id}`) return undefined
  const page = playRoute(row, active)
  return { ...page, query: { ...page.query, known: 'yes' } }
}
