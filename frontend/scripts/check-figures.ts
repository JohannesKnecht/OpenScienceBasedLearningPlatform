/**
 * Draw every figure in these JSON files as the app does and report each label that a learner could not read:
 * node scripts/check-figures.ts FILE... prints one line per fault and ends with an error if there is one.
 * The files can be banks of small lessons, drafts or replies of the course factory. Without a name it checks all banks.
 * With --json it prints the faults of each lesson instead, and the course factory sends them back to the author.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { draw, textWidth, type Shape } from '../src/lib/figure.ts'

type Text = Extract<Shape, { type: 'text' }>
interface Area {
  left: number
  right: number
  top: number
  bottom: number
}

function area(shape: Text): Area {
  const width = textWidth(shape.text, shape.size) * (shape.bold ? 1 : 0.94)
  const left = shape.x - { start: 0, middle: width / 2, end: width }[shape.anchor]
  return {
    left,
    right: left + width,
    top: shape.y - shape.size * 0.72,
    bottom: shape.y + shape.size * 0.08,
  }
}

const shared = (a: Area, b: Area) => [
  Math.min(a.right, b.right) - Math.max(a.left, b.left),
  Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top),
]

export function faults(figure: Parameters<typeof draw>[0]) {
  const { width, height, shapes } = draw(figure)
  const found: string[] = []
  const texts = shapes.filter((s): s is Text => s.type === 'text' && !!s.text.trim())
  const areas = texts.map(area)
  texts.forEach((text, i) => {
    const place = areas[i]!
    if (place.left < -2 || place.right > width + 2 || place.top < -2 || place.bottom > height + 2)
      found.push(`“${text.text}” reaches beyond the edge`)
    if (text.size < 9) found.push(`“${text.text}” is tiny`)
    for (let j = i + 1; j < texts.length; j++) {
      const [across, down] = shared(place, areas[j]!)
      if (across! > 1.5 && down! > 1.5) found.push(`“${text.text}” covers “${texts[j]!.text}”`)
    }
    for (const box of shapes) {
      if (box.type !== 'box' || box.tone === 'none') continue
      const frame = { left: box.x, right: box.x + box.w, top: box.y, bottom: box.y + box.h }
      const middle = (place.left + place.right) / 2
      const line = (place.top + place.bottom) / 2
      const inside =
        middle > frame.left && middle < frame.right && line > frame.top && line < frame.bottom
      if (inside && (place.left < frame.left - 1 || place.right > frame.right + 1))
        found.push(`“${text.text}” is wider than its box`)
    }
  })
  if (figure.kind === 'graph')
    for (const box of shapes)
      if (box.type === 'box' && shapes.some((shape) => shape.type === 'path' && runs(shape.d, box)))
        found.push(`a line runs through “${box.name}”`)
  return [...new Set(found)]
}

/** Whether a straight line or a curve leads through a box. Its own ends lie on the border of a box. */
function runs(d: string, box: Extract<Shape, { type: 'box' }>) {
  const [x0, y0, ...rest] = d.match(/-?[\d.]+/g)!.map(Number) as [number, number, ...number[]]
  // The head of an arrow has three points and touches its box.
  if (rest.length !== 2 && !d.includes('Q')) return false
  const [x2, y2] = rest.slice(-2) as [number, number]
  const [x1, y1] = d.includes('Q') ? (rest as [number, number]) : [(x0 + x2) / 2, (y0 + y2) / 2]
  return Array.from({ length: 39 }, (_, i) => (i + 1) / 40).some((t) => {
    const at = (a: number, b: number, c: number) =>
      (1 - t) ** 2 * a + 2 * t * (1 - t) * b + t ** 2 * c
    const [x, y] = [at(x0, x1, x2) - box.x, at(y0, y1, y2) - box.y]
    return x > 3 && x < box.w - 3 && y > 3 && y < box.h - 3
  })
}

type Place = [lesson: string, spot: string, figure: Parameters<typeof draw>[0]]
/** Each figure with its lesson and the place where it stands. A figure without a place belongs to the last task. */
function* figures(value: unknown, lesson = '', spot = 'task'): Generator<Place> {
  if (!value || typeof value !== 'object') return
  const { figure, id } = value as { figure?: Place[2]; id?: string }
  if (figure?.kind) yield [id ?? lesson, spot, figure]
  for (const [key, part] of Object.entries(value)) {
    if (key === 'figure') continue
    if (Array.isArray(part))
      for (const [i, row] of part.entries()) {
        const place = { screens: `screen ${i + 1}`, reviews: `review ${i + 1}` }[key]
        yield* figures(row, id ?? lesson, place ?? spot)
      }
    // In a bank the published lesson has no id of its own. It stands under its key.
    else yield* figures(part, id ?? (Array.isArray(value) ? lesson : key), spot)
  }
}

if (process.argv[1]?.endsWith('check-figures.ts')) {
  // German names are often longer, so the figures of both languages count.
  const all = ['steps', 'de/steps']
    .map((name) => join(import.meta.dirname, '../../content', name))
    .flatMap((folder) =>
      existsSync(folder) ? readdirSync(folder).map((name) => join(folder, name)) : [],
    )
    .filter((name) => name.endsWith('.json'))
  const given = process.argv.slice(2).filter((name) => name !== '--json')
  const report: Record<string, string[]> = {}
  let count = 0
  let bad = 0
  for (const file of given.length ? given : all)
    for (const [lesson, spot, figure] of figures(JSON.parse(readFileSync(file, 'utf8')))) {
      count++
      let found: string[]
      try {
        found = faults(figure)
      } catch (error) {
        found = [String(error)]
      }
      if (found.length) bad++
      for (const fault of found) (report[lesson] ??= []).push(`${spot}: ${figure.kind}: ${fault}`)
    }
  if (process.argv.includes('--json')) console.log(JSON.stringify(report))
  else {
    for (const [lesson, found] of Object.entries(report))
      for (const fault of found) console.log(`${lesson}, ${fault}`)
    console.log(`${count} figures, ${bad} with a fault`)
    if (bad) process.exitCode = 1
  }
}
