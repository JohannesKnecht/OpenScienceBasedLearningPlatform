import type { LessonGraphEdge, LessonGraphNode } from '../content/catalog'
import { t } from './language'

export type GraphMode = 'Map' | 'Connections' | 'Path'
type GraphSource = {
  nodes: LessonGraphNode[]
  edges: LessonGraphEdge[]
  courseByModule: ReadonlyMap<string, { id: string; title: string }>
  selectedId: string
  pathIds: readonly string[]
}
type Section = { course?: string; title?: string; nodes: LessonGraphNode[] }
type Position = { x: number; y: number; lane: number }
type Lane = { id: string; title: string; courses: string[] }

// Each course has one visual home, even when many semester plans reuse it.
// Custom courses still get a column without requiring any OSBLP metadata.
const subjects: Lane[] = [
  {
    id: 'cs',
    title: t('Computer Science'),
    courses: ['computer-science', 'machine-learning', 'artificial-intelligence'],
  },
  { id: 'school', title: t('School · K–12'), courses: ['school-math', 'school-society'] },
  {
    id: 'math',
    title: t('Mathematics'),
    courses: ['school-geometry', 'calculus', 'engineering-math', 'linear-algebra', 'discrete'],
  },
  {
    id: 'physics',
    title: t('Physics'),
    courses: ['school-measurement', 'school-physics', 'physics-1', 'physics-2', 'measurement'],
  },
  { id: 'ee', title: t('Electrical Engineering'), courses: ['electrical-engineering'] },
  { id: 'civil', title: t('Civil Engineering'), courses: ['civil-engineering'] },
  { id: 'materials', title: t('Materials Science'), courses: ['materials-science'] },
  { id: 'chem', title: t('Chemistry'), courses: ['school-matter', 'chemistry'] },
  { id: 'bio', title: t('Biology'), courses: ['school-life', 'biology'] },
  { id: 'med', title: t('Medicine'), courses: ['anatomy', 'medicine'] },
  { id: 'psychology', title: t('Psychology'), courses: ['psychology'] },
  { id: 'data', title: t('Statistics and Data Science'), courses: ['data-science'] },
  { id: 'economics', title: t('Economics'), courses: ['economics'] },
]
function lanesFor(groups: Section[]) {
  const active = new Set(groups.map((g) => g.course))
  const lanes = subjects.filter((s) => s.courses.some((c) => active.has(c)))
  for (const section of groups) {
    const id = section.course
    if (id && !lanes.some((l) => l.courses.includes(id)))
      lanes.push({ id, title: section.title ?? id, courses: [id] })
  }
  return lanes
}

// x is a percentage of the board. y uses 100 units per lesson row.
const rowHeight = 100
const sectionHeight = 34

export function graphColumns(boardWidth: number) {
  return Math.max(1, Math.min(4, Math.floor(boardWidth / 134)))
}

function sections(source: GraphSource, mode: GraphMode): Section[] {
  const { nodes, courseByModule, edges } = source
  if (mode === 'Connections') {
    const selected = nodes.find((n) => n.lessonId === source.selectedId)
    if (!selected) return []
    return [
      {
        title: t('Direct prerequisites'),
        nodes: nodes.filter((n) => selected.prerequisiteLessonIds.includes(n.lessonId)),
      },
      { nodes: [selected] },
      {
        title: t('Used directly by'),
        nodes: nodes.filter((n) => n.prerequisiteLessonIds.includes(selected.lessonId)),
      },
    ].filter((section) => section.nodes.length)
  }

  const path = mode === 'Path' ? new Set(source.pathIds) : null
  const visible = path ? nodes.filter((n) => path.has(n.lessonId)) : nodes
  const groups = new Map<string, Section & { index: number }>()
  const order = new Map<string, number>()
  for (const node of visible) {
    const course = courseByModule.get(node.moduleId)
    const key = course?.id ?? ''
    if (!groups.has(key))
      groups.set(key, { index: groups.size, course: course?.id, title: course?.title, nodes: [] })
    const group = groups.get(key)!
    group.nodes.push(node)
    order.set(node.lessonId, group.index)
  }
  // An external catalog can have edges in both directions between courses.
  // Keep the global topological order instead of drawing backwards.
  const backwards = edges.some(({ fromLessonId, toLessonId }) => {
    const from = order.get(fromLessonId),
      to = order.get(toLessonId)
    return from !== undefined && to !== undefined && from > to
  })
  return backwards && mode === 'Path'
    ? [{ title: path ? t('Prerequisite path') : t('All lessons'), nodes: visible }]
    : [...groups.values()]
}

function levelsFor(section: Section, mode: GraphMode, columns: number, parents: Set<string>) {
  if (mode === 'Connections') return [section.nodes]
  const levels = new Map<number, LessonGraphNode[]>()
  for (const node of section.nodes) {
    const row = levels.get(node.level) ?? []
    row.push(node)
    levels.set(node.level, row)
  }
  // Let an isolated lesson fill a later gap rather than separating a pair
  // of connected lessons on small screens.
  const first = levels.get(0)
  if (first) {
    for (const node of first.slice()) {
      if (first.length <= columns) break
      if (parents.has(node.lessonId)) continue
      let slot = 1
      while ((levels.get(slot)?.length ?? 0) >= columns) slot++
      first.splice(first.indexOf(node), 1)
      levels.set(slot, [...(levels.get(slot) ?? []), node])
    }
  }
  return [...levels].sort(([a], [b]) => a - b).map(([, level]) => level)
}

function route(from: Position, to: Position, count: number) {
  // The SVG spans 1000 horizontal units per subject. Anchor connectors outside the
  // marker and its two-line caption and use the margin for multi-row links.
  const x = from.x * 10 * count,
    end = to.x * 10 * count
  const bottom = from.y + 33,
    top = to.y - 40
  const middle = (bottom + top) / 2
  if (from.lane !== to.lane) {
    // All columns use the same row grid. Enter the gutter below the
    // prerequisite and return from the gutter above the dependent skill.
    const side = from.lane < to.lane ? 1 : -1
    const rail = (from.lane + (side === 1 ? 1 : 0)) * 1000
    const a = from.y + 50,
      b = to.y - 50
    const d = [`M${x} ${bottom} V${a - 10} Q${x} ${a} ${x + 24 * side} ${a}`]
    if (a !== b) {
      const travel = Math.sign(b - a)
      d.push(
        `H${rail - 24 * side} Q${rail} ${a} ${rail} ${a + 10 * travel}`,
        `V${b - 10 * travel} Q${rail} ${b} ${rail + 24 * side} ${b}`,
      )
    }
    d.push(`H${end - 24 * side} Q${end} ${b} ${end} ${top}`)
    return { long: true, d: d.join(' ') }
  }
  if (to.y - from.y <= rowHeight + sectionHeight) {
    return {
      long: false,
      d: `M${x} ${bottom} C${x} ${middle + 8}, ${end} ${middle - 8}, ${end} ${top}`,
    }
  }
  const origin = from.lane * 1000
  const left = x + end < 2 * origin + 1000
  const rail = origin + (left ? 16 : 984)
  const bend = left ? rail + 22 : rail - 22
  const d = [
    `M${x} ${bottom} V${from.y + 39}`,
    `Q${x} ${from.y + 50} ${x + (rail - x) * 0.1} ${from.y + 50}`,
    `H${bend} Q${rail} ${from.y + 50} ${rail} ${from.y + 60}`,
    `V${to.y - 60} Q${rail} ${to.y - 50} ${bend} ${to.y - 50}`,
    `H${end + (rail - end) * 0.1} Q${end} ${to.y - 50} ${end} ${top}`,
  ].join(' ')
  return { long: true, d }
}

/** Stable geometry. In Map mode a new focus or selection only changes the paint. */
export function graphLayout(source: GraphSource, mode: GraphMode, columns: number) {
  const layout: (LessonGraphNode & Position)[] = []
  const groups = sections(source, mode)
  const lanes = mode === 'Map' ? lanesFor(groups) : []
  const count = lanes.length || 1
  // In each subject put the introductory course at the top. A common
  // measurement module belongs after the core mechanics and fields courses.
  if (lanes.length) {
    const order = lanes.flatMap((l) => l.courses)
    groups.sort((a, b) => order.indexOf(a.course ?? '') - order.indexOf(b.course ?? ''))
  }
  const heights = Array<number>(count).fill(0)
  const headings: { title: string; x: number; y: number; course?: string; ids: string[] }[] = []
  const positions = new Map<string, Position>()
  const parents = new Set(source.edges.map((edge) => edge.fromLessonId))
  const columnsPerLane = count > 1 ? 2 : columns
  const spacing = 100 / (count * columnsPerLane)

  function centre(node: LessonGraphNode, lane: number) {
    const known = node.prerequisiteLessonIds.flatMap((id) =>
      positions.get(id)?.lane === lane ? positions.get(id)!.x : [],
    )
    return known.length
      ? known.reduce((a, b) => a + b, 0) / known.length
      : ((lane + 0.5) * 100) / count
  }

  for (const section of groups) {
    const lane = Math.max(
      0,
      lanes.findIndex((l) => l.courses.includes(section.course ?? '')),
    )
    const midpoint = ((lane + 0.5) * 100) / count
    let y = heights[lane]!

    if (section.title) {
      const gap = count > 1 ? (y === 0 ? 78 : 100) : section.course ? 74 : sectionHeight
      headings.push({
        title: section.title,
        x: midpoint,
        y: y + gap / 2,
        course: section.course,
        ids: section.nodes.map((n) => n.lessonId),
      })
      y += gap
    }
    for (const level of levelsFor(section, mode, columnsPerLane, parents)) {
      const ordered = level
        .slice()
        .sort((a, b) => centre(a, lane) - centre(b, lane) || a.order - b.order)
      const perRow = Math.ceil(ordered.length / Math.ceil(ordered.length / columnsPerLane))
      for (let start = 0; start < ordered.length; start += perRow) {
        const row = ordered.slice(start, start + perRow)
        row.forEach((node, column) => {
          const x = midpoint + (column - (row.length - 1) / 2) * spacing
          const placed = { ...node, x, lane, y: y + rowHeight / 2 }
          layout.push(placed)
          positions.set(node.lessonId, placed)
        })
        y += rowHeight
      }
    }
    heights[lane] = y
  }
  layout.sort((a, b) => a.y - b.y || a.x - b.x)
  const edges = source.edges.flatMap((edge) => {
    const from = positions.get(edge.fromLessonId),
      to = positions.get(edge.toLessonId)
    if (!from || !to) return []
    if (
      mode === 'Connections' &&
      edge.fromLessonId !== source.selectedId &&
      edge.toLessonId !== source.selectedId
    )
      return []
    return [{ ...edge, cross: from.lane !== to.lane, ...route(from, to, count) }]
  })
  return {
    layout,
    lanes,
    width: count * 1000,
    edges,
    headings,
    incoming: new Set(edges.map((edge) => edge.toLessonId)),
    height: Math.max(rowHeight, ...heights),
    hitWidth: spacing * 0.9,
  }
}

export function paintEdges(
  geometry: ReturnType<typeof graphLayout>,
  selected: string,
  path: Set<string>,
  focus: Set<string> | null,
) {
  const direct: string[] = []
  const edges = geometry.edges.map(({ id, d, long, cross, fromLessonId: from, toLessonId: to }) => {
    if (from === selected || to === selected) direct.push(d)
    return {
      id,
      d,
      long,
      cross,
      highlighted: path.has(from) && path.has(to),
      context: !!focus && (!focus.has(from) || !focus.has(to)),
    }
  })
  return { edges, direct: direct.join(' ') }
}
