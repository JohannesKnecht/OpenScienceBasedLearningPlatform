import { createHash } from 'node:crypto'
import type { CurriculumDocument } from './model'

/** Way to a text in the curriculum, then the hash of its English version and the German text. */
export type Translations = Record<string, [hash: string, text: string | string[]]>

type Box = Record<string, unknown>

function step(box: unknown, name: string) {
  if (!Array.isArray(box)) return (box as Box | undefined)?.[name]
  return (box as { id?: string }[]).find((row) => row?.id === name) ?? box[Number(name)]
}

const digest = (text: string | string[]) =>
  createHash('sha256')
    .update(Array.isArray(text) ? text.join('\n') : text)
    .digest('hex')
    .slice(0, 8)

/**
 * A copy of the curriculum with German texts. An entry whose English text has changed since is
 * skipped, so a learner never reads a translation of an older version. Learners may type an answer in either
 * language.
 */
export function translated<T extends CurriculumDocument>(source: T, texts: Translations) {
  const document = structuredClone(source)
  const done = new Map<string, number>()
  const owner = owners(document)
  for (const [path, [hash, text]] of Object.entries(texts)) {
    const names = path.split('/')
    const last = names.pop()!
    let box: unknown = document
    for (const name of names) box = step(box, name)
    const old = step(box, last) as string | string[] | undefined
    if (old === undefined || digest(old) !== hash) continue
    const value = Array.isArray(old) ? [...new Set([...text, ...old])] : text
    if (Array.isArray(box)) box[Number(last)] = value
    else (box as Box)[last] = value
    const id = owner(names)
    if (id && last !== 'title') done.set(id, (done.get(id) ?? 0) + length(old))
  }
  const share: Record<string, number> = {}
  for (const row of source.degreeModules ?? [])
    share[row.id] = (done.get(row.id) ?? 0) / Math.max(1, length(row.units ?? row.lesson))
  for (const row of source.courses) {
    const modules = new Set(row.moduleIds)
    const lessons = source.lessons.filter((lesson) => modules.has(lesson.moduleId))
    share[row.id] = (done.get(row.id) ?? 0) / Math.max(1, length(lessons.map((l) => l.sections)))
  }
  return { document, share }
}

function owners(document: CurriculumDocument) {
  const courseOfModule = new Map(document.modules.map((row) => [row.id, row.courseId]))
  const courseOfLesson = new Map(
    document.lessons.map((row) => [row.id, courseOfModule.get(row.moduleId)]),
  )
  return ([list, id]: string[]) =>
    list === 'degreeModules' ? id : list === 'lessons' ? courseOfLesson.get(id!) : undefined
}

function length(value: unknown): number {
  if (typeof value === 'string') return value.length
  if (Array.isArray(value)) return value.reduce<number>((sum, item) => sum + length(item), 0)
  if (value && typeof value === 'object') return length(Object.values(value))
  return 0
}
