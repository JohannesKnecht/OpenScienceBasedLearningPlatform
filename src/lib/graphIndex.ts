import { compareLessonGraphNodes, type CurriculumCatalog, type LessonGraphEdge, type LessonGraphNode } from '../runtime/catalog'
import { maxCatalogLessons, maxCourses } from './catalogLimits.ts'

type Row = Record<string, unknown>

function check(valid: unknown): asserts valid {
  if (!valid) throw Error()
}

function fields(value: unknown, keys: string[]): asserts value is Row {
  check(value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype)
  check(Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key)))
}

function identifier(value: unknown): asserts value is string {
  check(typeof value === 'string' && /^[a-z0-9][a-z0-9_-]{0,79}$/.test(value) &&
    value !== 'module' && !(value in Object.prototype))
}

function label(value: unknown): asserts value is string {
  check(typeof value === 'string' && value.length > 0 && value.length <= 170 &&
    value.trim() === value && !/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]|<[a-z!/?]|https?:\/\//i.test(value))
}

export function createGraphIndex(nodes: LessonGraphNode[], edges: LessonGraphEdge[]) {
  const byId = new Map(nodes.map(node => [node.lessonId, node]))
  function path(targets: string[]) {
    const seen = new Set(targets)
    // Set iteration visits newly added predecessors once, including shared branches.
    for (const id of seen) {
      for (const parent of byId.get(id)?.prerequisiteLessonIds ?? []) seen.add(parent)
    }
    return [...seen].flatMap(id => byId.get(id) ?? [])
      .sort(compareLessonGraphNodes)
      .map(node => node.lessonId)
  }
  return { nodes, edges, byId, path }
}

// This separate index describes the map only. It never grants access to a lesson.
export function graphIndex(input: unknown, catalog: CurriculumCatalog, language: 'en' | 'de') {
  fields(input, ['schemaVersion', 'courses'])
  check(input.schemaVersion === 1 && Array.isArray(input.courses) &&
    input.courses.length === catalog.allCourses.length && input.courses.length <= maxCourses)
  const nodes: LessonGraphNode[] = []
  const edges: LessonGraphEdge[] = []
  const ids = new Set<string>()
  const pending = new Map<string, number>()
  const successors = new Map<string, LessonGraphNode[]>()
  const queue: LessonGraphNode[] = []

  for (const [i, row] of input.courses.entries()) {
    fields(row, ['id', 'lessons'])
    identifier(row.id)
    const course = catalog.allCourses[i]
    check(course && course.id === row.id && !ids.has(row.id))
    ids.add(row.id)
    const known = catalog.getOrderedCourseLessons(row.id)
    const later = course.laterCount ?? 0
    check(Array.isArray(row.lessons) && row.lessons.length > 0 &&
      row.lessons.length === known.length + later && nodes.length + row.lessons.length <= maxCatalogLessons)
    if (course.later) check(course.later.length === later)
    for (const [j, item] of row.lessons.entries()) {
      fields(item, ['id', 'title', 'requires'])
      identifier(item.id)
      check(item.id.startsWith(row.id + '__') && item.id.length > row.id.length + 2 && !pending.has(item.id))
      const expected = known[j] ?? course.later?.[j - known.length]
      if (expected) check(item.id === expected.id)
      fields(item.title, ['en', 'de'])
      label(item.title.en)
      label(item.title.de)
      check(Array.isArray(item.requires) && item.requires.length <= 24)
      const parents = new Set<string>()
      for (const parent of item.requires) {
        identifier(parent)
        check(parent !== item.id && !parents.has(parent))
        parents.add(parent)
      }
      const moduleId = known[j]?.moduleId ?? course.moduleIds[0]
      check(moduleId)
      const node: LessonGraphNode = {
        lessonId: item.id, moduleId, title: language === 'de' ? item.title.de : item.title.en,
        prerequisiteLessonIds: [...parents], level: 0, order: nodes.length,
      }
      nodes.push(node)
      pending.set(item.id, parents.size)
      if (!parents.size) queue.push(node)
      for (const parent of parents) {
        const children = successors.get(parent) ?? []
        children.push(node)
        successors.set(parent, children)
        edges.push({ id: parent + '->' + item.id, fromLessonId: parent, toLessonId: item.id })
      }
    }
  }

  // A cycle or absent predecessor leaves at least one node unvisited.
  for (const node of queue) {
    for (const child of successors.get(node.lessonId) ?? []) {
      child.level = Math.max(child.level, node.level + 1)
      const left = pending.get(child.lessonId)! - 1
      pending.set(child.lessonId, left)
      if (!left) queue.push(child)
    }
  }
  check(queue.length === nodes.length)
  return createGraphIndex(nodes, edges)
}
