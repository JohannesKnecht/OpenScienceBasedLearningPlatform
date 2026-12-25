/**
 * Draw every figure in these JSON files as the app does and report each label that a learner could not read:
 * node scripts/check-figures.ts FILE... prints one line per fault and ends with an error if there is one.
 * The files can be banks of small lessons, drafts or replies of the course factory. Without a name it checks all banks.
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
  return found
}

function* figures(value: unknown, path: string): Generator<[string, Parameters<typeof draw>[0]]> {
  if (!value || typeof value !== 'object') return
  const { figure, id } = value as { figure?: { kind?: string }; id?: string }
  const here = id ?? path
  if (figure?.kind) yield [here, figure as Parameters<typeof draw>[0]]
  for (const [key, part] of Object.entries(value))
    if (key !== 'figure') yield* figures(part, Array.isArray(value) ? `${here} ${+key + 1}` : here)
}

if (process.argv[1]?.endsWith('check-figures.ts')) {
  // German names are often longer, so the figures of both languages count.
  const all = ['steps', 'de/steps']
    .map((name) => join(import.meta.dirname, '../../content', name))
    .flatMap((folder) =>
      existsSync(folder) ? readdirSync(folder).map((name) => join(folder, name)) : [],
    )
    .filter((name) => name.endsWith('.json'))
  const given = process.argv.slice(2)
  let count = 0
  let bad = 0
  for (const file of given.length ? given : all)
    for (const [place, figure] of figures(JSON.parse(readFileSync(file, 'utf8')), '')) {
      count++
      let found: string[]
      try {
        found = faults(figure)
      } catch (error) {
        found = [String(error)]
      }
      if (found.length) bad++
      for (const fault of new Set(found)) console.log(`${place}: ${figure.kind}: ${fault}`)
    }
  console.log(`${count} figures, ${bad} with a fault`)
  if (bad) process.exitCode = 1
}
