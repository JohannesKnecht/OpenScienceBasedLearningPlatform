export interface CoursePlacementNode {
  id: string
  parents: readonly string[]
  eligible?: boolean
}

export type CoursePlacementOutcome = 'pass' | 'fail' | 'skip'

export interface CoursePlacementResult {
  passed: readonly string[]
  failed: string[]
  skipped: string[]
  nextLesson?: string
}

const probeLimit = 8
const verifiedPasses = new WeakSet<readonly string[]>()

export function isCoursePlacementResult(ids: readonly string[]): boolean {
  return verifiedPasses.has(ids)
}

export function createCoursePlacement(
  nodes: readonly CoursePlacementNode[],
  known: Iterable<string>,
  maxProbes = probeLimit,
) {
  const course = nodes.map(node => ({ ...node, parents: [...node.parents] }))
  const parentsById = new Map(course.map(node => [node.id, node.parents]))
  const previouslyKnown = new Set(known)
  const outcomes = new Map<string, CoursePlacementOutcome>()
  const limit = Number.isFinite(maxProbes)
    ? Math.max(0, Math.min(probeLimit, Math.floor(maxProbes)))
    : probeLimit

  function isKnown(id: string) {
    return previouslyKnown.has(id) || outcomes.get(id) === 'pass'
  }

  function ancestorsOf(id: string, cutAtKnown: boolean) {
    const ancestors = new Set<string>()
    const pending = [...(parentsById.get(id) ?? [])]
    while (pending.length) {
      const parent = pending.pop()!
      if (parent === id || ancestors.has(parent) || !parentsById.has(parent)) continue
      if (cutAtKnown && isKnown(parent)) continue
      ancestors.add(parent)
      pending.push(...parentsById.get(parent)!)
    }
    return ancestors
  }

  const fullAncestors = new Map(course.map(({ id }) => [id, ancestorsOf(id, false)]))
  let lastPass: string | undefined
  let current: string | undefined

  function select() {
    if (outcomes.size >= limit) return undefined

    const unresolved = course.filter(({ id }) => !isKnown(id) && !outcomes.has(id))
    const ancestors = new Map(unresolved.map(({ id }) => [id, ancestorsOf(id, true)]))
    const open = unresolved.filter(({ id }) =>
      ![...ancestors.get(id)!].some(parent => outcomes.get(parent) === 'fail'),
    )

    // A passing result supplies its own objective. Earlier nodes can be skipped
    // as probes unless an unresolved path still needs them independently.
    const beforePasses = new Set<string>()
    for (const [id, outcome] of outcomes) {
      if (outcome !== 'pass') continue
      for (const parent of fullAncestors.get(id)!) beforePasses.add(parent)
    }
    const needed = new Set<string>()
    for (const { id } of open) {
      if (beforePasses.has(id)) continue
      for (const parent of ancestors.get(id)!) needed.add(parent)
    }
    const candidates = open.filter(({ id, eligible }) =>
      eligible !== false && (!beforePasses.has(id) || needed.has(id)),
    )
    const remaining = new Set(candidates.map(node => node.id))
    const successors = lastPass === undefined
      ? []
      : candidates.filter(({ id }) => fullAncestors.get(id)!.has(lastPass!))

    let best: string | undefined
    let bestScore = -1
    for (const { id } of successors.length ? successors : candidates) {
      let before = 1
      let after = 1
      for (const parent of ancestors.get(id)!) {
        if (remaining.has(parent)) before++
      }
      for (const other of remaining) {
        if (ancestors.get(other)!.has(id)) after++
      }
      const score = Math.min(before, after)
      if (score > bestScore) {
        best = id
        bestScore = score
      }
    }
    return best
  }

  function next(): string | undefined {
    current ??= select()
    return current
  }

  function record(id: string, outcome: CoursePlacementOutcome): boolean {
    if (id !== next() || !['pass', 'fail', 'skip'].includes(outcome)) return false
    outcomes.set(id, outcome)
    current = undefined
    if (outcome === 'pass') lastPass = id
    return true
  }

  function result(): CoursePlacementResult {
    const passed: string[] = []
    const failed: string[] = []
    const skipped: string[] = []
    for (const [id, outcome] of outcomes) {
      if (outcome === 'pass') passed.push(id)
      else if (outcome === 'fail') failed.push(id)
      else skipped.push(id)
    }
    const nextLesson = course.find(({ id, parents }) =>
      !isKnown(id) && parents.every(isKnown),
    )?.id
    verifiedPasses.add(Object.freeze(passed))
    return { passed, failed, skipped, nextLesson }
  }

  return { next, record, result }
}
