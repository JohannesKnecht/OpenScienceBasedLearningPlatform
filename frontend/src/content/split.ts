import type { CurriculumDocument, SmallSteps } from './model'
import { rowsOf } from './steps.ts'

type Lists = Pick<CurriculumDocument, 'courses' | 'lessons' | 'assessments'> & {
  degreeModules: NonNullable<CurriculumDocument['degreeModules']>
}
/** Full texts of a few courses. Rows match the entries of the index by ID. `rows` holds the texts of small lessons. */
export type ContentPart = Partial<Lists> & { rows?: Record<string, SmallSteps> }
export interface ContentChunk {
  owners: string[]
  /** The number of rows with small lessons. The files follow the order of the curriculum, so the number names them all. */
  rows?: number
  part: ContentPart
}

/** The file with the titles of all lessons in university courses. Only the list of courses needs them. */
export const OUTLINES = 'outlines'

// A phone at 5 Mbit/s should fetch the texts of a chosen course in well under a second.
const targetSize = 250_000

/**
 * Divide a validated curriculum into an index for planning, search and the graph
 * and chunks with the texts a learner reads. The index keeps the shape and every
 * ID, so a chunk can be filled into the same objects later. The library grows by
 * thousands of lessons, so the index holds only the first title of each course.
 */
export function splitCurriculum<T extends CurriculumDocument>(document: T) {
  const parts = new Map<string, Lists>()
  function part(owner: string) {
    let entry = parts.get(owner)
    if (!entry) {
      entry = { courses: [], lessons: [], assessments: [], degreeModules: [] }
      parts.set(owner, entry)
    }
    return entry
  }
  const courseOfModule = new Map(document.modules.map((row) => [row.id, row.courseId]))
  const courseOfLesson = new Map(
    document.lessons.map((row) => [row.id, courseOfModule.get(row.moduleId)!]),
  )
  const lessonOfSkill = new Map(document.skills.map((row) => [row.id, row.lessonIds[0]!]))

  const index = {
    ...document,
    courses: document.courses.map((row) => {
      part(row.id).courses.push(row)
      return { ...row, ...(row.challenges ? { challenges: row.challenges.map(challenge) } : {}) }
    }),
    lessons: document.lessons.map((row) => {
      part(courseOfLesson.get(row.id)!).lessons.push(titles(row))
      return {
        id: row.id,
        ...(row.size ? { size: row.size } : {}),
        moduleId: row.moduleId,
        title: row.title,
        ...(row.shortTitle ? { shortTitle: row.shortTitle } : {}),
        summary: row.summary,
        estimatedMinutes: row.estimatedMinutes,
        skillIds: row.skillIds,
        prerequisiteSkillIds: row.prerequisiteSkillIds,
        assessmentId: row.assessmentId,
        definitions: row.definitions.map(({ term }) => ({ term })),
      }
    }),
    assessments: document.assessments.map((row) => {
      const lesson = row.lessonId ?? lessonOfSkill.get(row.skillIds[0]!)
      part(courseOfLesson.get(lesson!)!).assessments.push(row)
      return {
        ...row,
        items: row.items.map(item),
        ...(row.application ? { application: item(row.application) } : {}),
      }
    }),
    degreeModules: (document.degreeModules ?? []).map((row) => {
      part(row.id).degreeModules.push(
        row.units?.some((unit) => unit.size) ? { ...row, units: row.units.map(titles) } : row,
      )
      const { lesson: _lesson, task: _task, solution: _solution, sections: _, ...rest } = row
      return {
        ...rest,
        cards: row.cards.map(() => []),
        ...(row.challenges ? { challenges: row.challenges.map(challenge) } : {}),
        ...(row.units
          ? {
              units: row.units.map((unit, i) => ({
                id: unit.id,
                ...(unit.size ? { size: unit.size } : {}),
                ...(i ? {} : { title: unit.title }),
                cards: unit.cards.map(() => []),
                ...(unit.review ? { review: {} } : {}),
              })),
            }
          : {}),
      }
    }),
  } as unknown as T

  const chunks: ContentChunk[] = []
  let size = Infinity
  for (const [owner, lists] of parts) {
    const length = JSON.stringify(lists).length
    if (size + length > targetSize) {
      chunks.push({ owners: [], part: {} })
      size = 0
    }
    const chunk = chunks[chunks.length - 1]!
    chunk.owners.push(owner)
    size += length
    for (const key of Object.keys(lists) as (keyof Lists)[]) {
      if (lists[key].length)
        (chunk.part[key] as unknown[]) = [...(chunk.part[key] ?? []), ...lists[key]]
    }
  }
  // A course can hold hundreds of small lessons, so their texts stand in files with a few rows each.
  size = Infinity
  for (const [key, row] of rowsOf(document)) {
    if (!row.size) continue
    const { can, screens, words, reviews, steps } = row
    const texts = { can, screens, words, reviews, steps }
    const length = JSON.stringify(texts).length
    if (size + length > targetSize) {
      chunks.push({ owners: [], rows: 0, part: { rows: {} } })
      size = 0
    }
    const chunk = chunks[chunks.length - 1]!
    chunk.part.rows![key] = texts
    chunk.rows!++
    size += length
  }
  const outlines = (document.degreeModules ?? []).map(({ id, units = [] }) => ({
    id,
    units: units.map(({ title }) => ({ title })),
  }))
  chunks.push({ owners: [OUTLINES], part: { degreeModules: outlines } as unknown as ContentPart })
  return { index, chunks }
}

/** The course page lists small lessons by title. */
function titles<T extends SmallSteps>(row: T): T {
  if (!row.size) return row
  const { screens: _screens, words: _words, reviews: _reviews, ...rest } = row
  return { ...rest, steps: row.steps!.map(({ id, title }) => ({ id, title })) } as unknown as T
}

/** Name the rows with small lessons in each file, such as `course:lesson`. */
export function withOwners<T extends { owners: readonly string[]; rows?: number }>(
  document: CurriculumDocument,
  files: readonly T[],
) {
  const keys = [...rowsOf(document)].filter(([, row]) => row.size).map(([key]) => key)
  return files.map((file) => ({
    ...file,
    owners: [...file.owners, ...keys.splice(0, file.rows ?? 0)],
  }))
}

function challenge(row: { title: string; parts?: unknown[] }) {
  return { title: row.title, ...(row.parts ? { parts: row.parts.map(() => ({})) } : {}) }
}

function item(row: { id: string; skillId: string; type: string }) {
  return { id: row.id, skillId: row.skillId, type: row.type }
}

/** Copy texts into existing objects, so cards, steps and views keep their references. */
export function fillCurriculum(document: CurriculumDocument, part: ContentPart) {
  for (const key of ['courses', 'lessons', 'assessments', 'degreeModules'] as const) {
    fillRows(document[key] ?? [], part[key] ?? [])
  }
  if (part.rows)
    for (const [key, row] of rowsOf(document)) if (part.rows[key]) fill(row, part.rows[key])
}

export function fillRows(rows: { id: string }[], part: { id: string }[]) {
  const sources = new Map(part.map((row) => [row.id, row]))
  for (const row of rows) {
    const source = sources.get(row.id)
    if (source) fill(row, source)
  }
}

function fill(target: object, source: object) {
  const into = target as Record<string, unknown>
  for (const [key, value] of Object.entries(source)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue
    const current = into[key]
    if (current && value && typeof current === 'object' && typeof value === 'object') {
      fill(current, value)
    } else into[key] = value
  }
}
