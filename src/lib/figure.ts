import type { Figure } from '../runtime/model'
import { outline } from './circuitScene.ts'
import { show, textWidth } from './labels.ts'

export { show, textWidth }

export type Tone = 'ink' | 'soft' | 'faint' | 'mark' | 'a' | 'b' | 'c' | 'd' | 'none'
export type Shape =
  | { type: 'path'; d: string; tone: Tone; width?: number; fill?: Tone; dash?: boolean }
  | {
      type: 'box'
      x: number
      y: number
      w: number
      h: number
      r: number
      tone: Tone
      name?: string

      at?: number

      say?: string
    }
  | { type: 'dot'; x: number; y: number; r: number; tone: Tone; name?: string; say?: string }
  | {
      type: 'text'
      x: number
      y: number
      text: string
      size: number
      anchor: 'start' | 'middle' | 'end'
      tone: Tone
      bold?: boolean
      halo?: boolean
    }
export interface Scene {
  width: number
  height: number
  shapes: Shape[]

  axes?: [start: number, end: number][]
}

export interface Setting {
  slider?: number

  on?: boolean[]

  result?: string

  marker?: number[]

  touch?: boolean
}

const WIDTH = 320
const TONES: Tone[] = ['a', 'b', 'c', 'd']

const round = (value: number) => Math.round(value * 100) / 100

function label(
  text: string,
  x: number,
  y: number,
  more: Partial<Extract<Shape, { type: 'text' }>> = {},
): Shape {
  return {
    type: 'text',
    text,
    x: round(x),
    y: round(y),
    size: 13,
    anchor: 'middle',
    tone: 'ink',
    ...more,
  }
}

function line(points: [number, number][], tone: Tone, width = 2, dash = false): Shape {
  const d = points.map(([x, y], i) => (i ? 'L' : 'M') + round(x) + ' ' + round(y)).join('')
  return { type: 'path', d, tone, width, dash }
}

function head([ax, ay]: [number, number], [bx, by]: [number, number], tone: Tone): Shape {
  const angle = Math.atan2(by - ay, bx - ax)
  const wing = (turn: number): [number, number] => [
    bx - 9 * Math.cos(angle + turn),
    by - 9 * Math.sin(angle + turn),
  ]
  return line([wing(0.45), [bx, by], wing(-0.45)], tone)
}

export function ticks(from: number, to: number, count = 6): number[] {
  const rough = (to - from) / count
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 5, 10].map((n) => n * power).find((n) => n >= rough * 0.999)!
  const marks: number[] = []
  for (let i = Math.ceil(from / step - 1e-9); i * step <= to + step * 1e-9; i++)
    marks.push(Number((i * step).toPrecision(12)))
  return marks
}

type Values = Record<string, number>
const FUNCTIONS: Record<string, (x: number) => number> = {
  sqrt: Math.sqrt,
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  exp: Math.exp,
  ln: Math.log,
  abs: Math.abs,
}

export function formula(source: string): (values: Values) => number {
  const tokens =
    source
      .replace(/[−–]/g, '-')
      .replace(/[·×]/g, '*')
      .match(/\d+(?:\.\d+)?|[a-z]+|[-+*/^()]|\S/g) ?? []
  let at = 0
  type Node = (values: Values) => number
  const fail = () => new Error('Cannot read the formula ' + source)

  function sum(): Node {
    let left = product()
    while (tokens[at] === '+' || tokens[at] === '-') {
      const [a, minus, b] = [left, tokens[at++] === '-', product()]
      left = (v) => (minus ? a(v) - b(v) : a(v) + b(v))
    }
    return left
  }
  function product(): Node {
    let left = sign()
    for (;;) {
      const next = tokens[at]
      const explicit = next === '*' || next === '/'
      if (!explicit && !(next && /^[\d(a-z]/.test(next))) return left
      if (explicit) at++
      const [a, b] = [left, explicit ? sign() : power()]
      left = next === '/' ? (v) => a(v) / b(v) : (v) => a(v) * b(v)
    }
  }
  function sign(): Node {
    if (tokens[at] !== '-') return power()
    at++
    const value = sign()
    return (v) => -value(v)
  }
  function power(): Node {
    const base = atom()
    if (tokens[at] !== '^') return base
    at++
    const exponent = sign()
    return (v) => base(v) ** exponent(v)
  }
  function atom(): Node {
    const token = tokens[at++]
    if (token === undefined) throw fail()
    if (token === '(') {
      const inner = sum()
      if (tokens[at++] !== ')') throw fail()
      return inner
    }
    if (/^\d/.test(token)) {
      const value = Number(token)
      return () => value
    }
    const call = FUNCTIONS[token]
    if (call) {
      if (tokens[at] !== '(') throw fail()
      const inner = atom()
      return (v) => call(inner(v))
    }
    if (token === 'pi') return () => Math.PI
    if (token === 'e') return () => Math.E
    if (/^[a-z]$/.test(token)) return (v) => v[token] ?? NaN
    throw fail()
  }

  const result = sum()
  if (at !== tokens.length) throw fail()
  return result
}

function spread(names: [at: number, text: string][]) {
  const placed: { half: number; middle: number; level: number }[] = []
  names.forEach(([at, text], i) => {
    const half = textWidth(text, 12) / 2
    const middle = Math.min(WIDTH - half - 2, Math.max(half + 2, at))
    const meets = (level: number) =>
      placed.some(
        (other) => other.level === level && Math.abs(other.middle - middle) < other.half + half + 4,
      )
    const level = [i % 2, 1 - (i % 2), 2, 3].find((place) => !meets(place)) ?? 3
    placed.push({ half, middle, level })
  })
  return placed
}

function drawLine(figure: Extract<Figure, { kind: 'line' }>, marker?: number[]): Scene {
  const { from, to, unit = '', ranges = [], points = [], mark = [] } = figure
  const [left, right] = [22, WIDTH - 22]
  const x = (value: number) => left + ((value - from) / (to - from)) * (right - left)
  const width = (a: number, b: number) => Math.max(6, x(b) - x(a))

  const outside = ranges.filter(([a, b, name]) => textWidth(name, 12) > width(a, b) - 6)
  const under = spread(outside.map(([a, b, name]) => [x(a) + width(a, b) / 2, name]))
  const over = spread(points.map(([value, name]) => [x(value), name]))
  const base = points.length ? 44 + 15 * Math.max(2, ...over.map(({ level }) => level + 1)) : 20
  const shapes: Shape[] = [
    line(
      [
        [left - 10, base],
        [right + 10, base],
      ],
      'soft',
      1.5,
    ),
  ]
  const step = figure.step
  const marks = step
    ? Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step)
    : ticks(from, to)

  const divisions = figure.divisions ?? 1
  for (const [i, value] of marks.entries()) {
    shapes.push(
      line(
        [
          [x(value), base - 5],
          [x(value), base + 17],
        ],
        'soft',
        1.5,
      ),
      label(show(value), x(value), base + 30, { size: 12, tone: 'soft' }),
    )
    const next = marks[i + 1]
    if (next === undefined) break
    for (let part = 1; part < divisions; part++) {
      const at = x(value + (next - value) * (part / divisions))
      const length = part * 2 === divisions ? 12 : 8
      shapes.push(
        line(
          [
            [at, base],
            [at, base + length],
          ],
          'soft',
          1.5,
        ),
      )
    }
  }
  ranges.forEach(([a, b, name], i) => {
    const w = width(a, b)
    const tone = mark.includes(name) ? 'mark' : TONES[i % TONES.length]!
    shapes.push({ type: 'box', x: round(x(a)), y: base - 13, w: round(w), h: 26, r: 6, tone, name })
    const place = under[outside.findIndex((row) => row[2] === name)]
    const y = place ? base + 47 + 16 * place.level : base + 4
    shapes.push(label(name, place?.middle ?? x(a) + w / 2, y, { size: 12, bold: true }))
  })
  const below = 16 * Math.max(0, ...under.map(({ level }) => level + 1))
  if (unit)
    shapes.push(
      label(unit, WIDTH - 4, base + 47 + below, { size: 12, tone: 'soft', anchor: 'end' }),
    )
  points.forEach(([value, name], i) => {
    const { middle, level } = over[i]!
    const high = 18 + 15 * level
    shapes.push(
      line(
        [
          [x(value), base - high - 8],
          [x(value), base - 8],
        ],
        'mark',
        1.5,
        true,
      ),
      { type: 'dot', x: round(x(value)), y: base, r: 7, tone: 'mark', name },
      label(name, middle, base - high - 13, { size: 12, bold: true, halo: true }),
    )
  })
  if (marker) shapes.push({ type: 'dot', x: round(x(marker[0]!)), y: base, r: 9, tone: 'ink' })
  return {
    width: WIDTH,
    height: base + below + (unit ? 54 : 38),
    shapes,
    axes: [[left, right]],
  }
}

function drawBars(figure: Extract<Figure, { kind: 'bars' }>, touch?: boolean): Scene {
  const { bars, unit = '', mark = [] } = figure
  const names = Math.min(112, Math.max(...bars.map(([name]) => textWidth(name, 13))) + 6)
  const values = bars.map(([, value]) => show(value) + (unit ? ' ' + unit : ''))
  const room = WIDTH - names - Math.max(...values.map((v) => textWidth(v, 13))) - 14
  const top = Math.max(...bars.map(([, value]) => Math.abs(value)), 1e-9)
  const shapes: Shape[] = []
  const step = touch ? 44 : 36
  bars.forEach(([name, value], i) => {
    const y = step / 2 - 12 + i * step
    const w = Math.max(3, (Math.abs(value) / top) * room)
    shapes.push(
      label(name, names - 2, y + 18, { anchor: 'end' }),
      {
        type: 'box',
        x: round(names + 6),
        y,
        w: round(w),
        h: 26,
        r: 6,
        tone: mark.length ? (mark.includes(name) ? 'mark' : 'faint') : TONES[i % TONES.length]!,
        name,
      },
      label(values[i]!, names + w + 12, y + 18, { anchor: 'start', bold: true }),
    )
  })
  return { width: WIDTH, height: bars.length * step + 6, shapes }
}

function halves(text: string) {
  const words = text.split(' ')
  const ways = words.map((_, i) => [words.slice(0, i).join(' '), words.slice(i).join(' ')])
  const wide = (lines: string[]) => Math.max(...lines.map((line) => textWidth(line)))
  return ways.reduce((a, b) => (wide(b) < wide(a) ? b : a)).filter(Boolean)
}

function drawCells(figure: Extract<Figure, { kind: 'cells' }>): Scene {
  const { rows, below, mark = [] } = figure
  const longest = Math.max(...rows.map(([, cells]) => cells.length))
  const names = Math.max(...rows.map(([name]) => (name ? textWidth(name, 12) + 8 : 0)))
  const widthOf = (texts: string[], size: number) =>
    Math.max(1, ...texts.map((text) => textWidth(text, size)))
  const texts = rows.flatMap(([, cells]) => cells)
  const plan = (split: (text: string) => string[], parts: number) => {
    const columns = Math.ceil(longest / parts)
    const inside = widthOf(texts.flatMap(split), 14)
    const widest = Math.max(inside, widthOf(below ?? [], 11))

    const above = names > 70 || names + columns * (widest + 12) > WIDTH - 4
    const start = above ? 2 : names + 2
    const w = Math.min(Math.max(34, widest + 14), (WIDTH - 2 - start) / columns)
    const size = Math.max(9, Math.min(14, (14 * (w - 5)) / inside))
    return { split, columns, above, start, w, size }
  }

  const whole = (text: string) => [text]
  const plans = [plan(whole, 1), plan(halves, 1)]
  if (rows.length < 2) plans.push(plan(whole, 2), plan(halves, 2))
  const fits = plans.find((p) => p.size >= 11) ?? plans[plans.length - 1]!
  const { split, columns, above, start, w, size } = fits
  const high = texts.some((text) => split(text).length > 1) ? 44 : 36
  const width = Math.min(
    WIDTH,
    round(Math.max(start + columns * w + 2, ...rows.map(([name]) => textWidth(name, 12) + 4))),
  )
  const shapes: Shape[] = []
  let y = 2
  for (let from = 0; from < longest; from += columns) {
    for (const [title, all] of rows) {
      const cells = all.slice(from, from + columns)

      const name = from ? '' : title

      const frame = (x: number, h: number): Shape => ({
        type: 'box',
        x: round(x),
        y,
        w: round(textWidth(name, 12) + 6),
        h,
        r: 5,
        tone: mark.includes(name) ? 'mark' : 'none',
        name,
      })
      if (above && name) {
        shapes.push(
          frame(start, 18),
          label(name, start + 3, y + 13, { size: 12, tone: 'soft', anchor: 'start' }),
        )
        y += 21
      } else if (name) {
        shapes.push(
          frame(names - textWidth(name, 12) - 7, high),
          label(name, names - 4, y + high / 2 + 5, { size: 12, tone: 'soft', anchor: 'end' }),
        )
      }
      cells.forEach((cell, i) => {
        const lines = split(cell)
        const top = y + high / 2 + 5 - (lines.length - 1) * 8
        shapes.push(
          {
            type: 'box',
            x: round(start + i * w + 1),
            y,
            w: round(w - 2),
            h: high,
            r: 7,
            tone: mark.includes(cell) && cell ? 'mark' : cell ? 'a' : 'faint',
            name: cell || undefined,
          },
          ...lines.map((text, k) =>
            label(text, start + (i + 0.5) * w, top + k * 16, { size, bold: true }),
          ),
        )
      })
      y += high + 6
    }
    if (!below) continue
    below.slice(from, from + columns).forEach((text, i) => {
      if (!text) return
      const size = Math.min(12, (12 * (w * 1.6)) / Math.max(w * 1.6, textWidth(text, 12)))
      const half = textWidth(text, size) / 2
      const middle = start + (i + 0.5) * w
      shapes.push(
        label('↑', middle, y + 8, { size: 13, tone: 'soft' }),
        label(text, Math.min(width - half, Math.max(half, middle)), y + 22, { size, tone: 'soft' }),
      )
    })
    y += 28
  }
  return { width, height: y, shapes }
}

function drawGrid(figure: Extract<Figure, { kind: 'grid' }>, on?: boolean[]): Scene {
  const { rows, columns, fill = [] } = figure

  const size = Math.min(on ? 44 : 34, (WIDTH - 4) / columns)
  const colors = fill.flatMap(([name, count], i) =>
    Array.from({ length: count }, () => [name, TONES[i % TONES.length]!] as const),
  )
  const shapes: Shape[] = []
  for (let i = 0; i < rows * columns; i++) {
    const [name, tone] = colors[i] ?? [undefined, (on?.[i] ? 'c' : 'faint') as Tone]
    shapes.push({
      type: 'box',
      x: round(2 + (i % columns) * size + 1),
      y: round(2 + Math.floor(i / columns) * size + 1),
      w: round(size - 2),
      h: round(size - 2),
      r: 4,
      tone,
      name,
      at: i,
    })
  }
  let [x, y] = [2, rows * size + 20]
  fill.forEach(([name], i) => {
    const w = textWidth(name, 13) + 28
    if (x > 2 && x + w > WIDTH) [x, y] = [2, y + 22]
    shapes.push(
      { type: 'box', x, y: y - 11, w: 13, h: 13, r: 3, tone: TONES[i % TONES.length]! },
      label(name, x + 18, y, { anchor: 'start' }),
    )
    x += w
  })
  const width = fill.length ? WIDTH : columns * size + 4
  return { width: round(width), height: round(fill.length ? y + 8 : rows * size + 4), shapes }
}

function layers(nodes: string[], edges: [string, string][], arrows: boolean) {
  const level = new Map<string, number>()
  if (arrows) {

    for (const node of nodes) level.set(node, 0)
    for (let round = 0; ; round++) {
      let moved = false
      for (const [a, b] of edges)
        if (level.get(b)! < level.get(a)! + 1) {
          level.set(b, level.get(a)! + 1)
          moved = true
        }
      if (!moved) return level
      if (round > nodes.length) return undefined
    }
  }
  if (edges.length !== nodes.length - 1) return undefined
  level.set(nodes[0]!, 0)
  for (let round = 0; round < nodes.length; round++)
    for (const [a, b] of edges) {
      if (level.has(a) && !level.has(b)) level.set(b, level.get(a)! + 1)
      if (level.has(b) && !level.has(a)) level.set(a, level.get(b)! + 1)
    }
  return level.size === nodes.length ? level : undefined
}

function border(
  [x, y]: [number, number],
  w: number,
  h: number,
  [tx, ty]: [number, number],
): [number, number] {
  const [dx, dy] = [tx - x, ty - y]
  const share = Math.min(w / 2 / Math.abs(dx || 1e-9), h / 2 / Math.abs(dy || 1e-9))
  return [x + dx * share, y + dy * share]
}

function drawGraph(figure: Extract<Figure, { kind: 'graph' }>): Scene {
  const { edges, arrows = false, mark = [] } = figure
  const nodes = [...new Set([...edges.flatMap(([a, b]) => [a, b]), ...(figure.nodes ?? [])])]
  const pairs = edges.map(([a, b]) => [a, b] as [string, string])
  const wide = (name: string) => Math.max(34, textWidth(name, 13) + 18)
  const [high, place] = [32, new Map<string, [number, number]>()]
  const level = layers(nodes, pairs, arrows)
  let height = 0
  if (level) {
    const rows: string[][] = []
    for (const node of nodes) (rows[level.get(node)!] ??= []).push(node)
    const filled = rows.filter((row) => row?.length)
    const chain = filled.every((row) => row.length === 1)
    const labels = Math.max(0, ...edges.map(([, , text]) => (text ? textWidth(text, 12) + 14 : 0)))
    const across =
      nodes.reduce((sum, node) => sum + wide(node), 0) + (nodes.length - 1) * Math.max(26, labels)
    if (chain && across <= WIDTH) {
      const gap = nodes.length > 1 ? (WIDTH - across) / 2 : 0
      let x = nodes.length > 1 ? gap : (WIDTH - across) / 2
      for (const [node] of filled) {
        place.set(node!, [x + wide(node!) / 2, 22])
        x += wide(node!) + Math.max(26, labels)
      }
      height = 44
    } else {
      const step = edges.some(([, , text]) => text) ? 72 : 60
      filled.forEach((row, i) => {

        const weight = (node: string) => {
          const above = pairs
            .flatMap(([a, b]) => (b === node ? [a] : !arrows && a === node ? [b] : []))
            .flatMap((other) => place.get(other)?.[0] ?? [])
          return above.length ? above.reduce((a, b) => a + b, 0) / above.length : WIDTH / 2
        }
        if (i) row.sort((a, b) => weight(a) - weight(b))
        const total = row.reduce((sum, node) => sum + wide(node), 0)
        const gap = Math.max(4, (WIDTH - total) / (row.length + 1))
        let x = (WIDTH - total - gap * (row.length - 1)) / 2
        for (const node of row) {
          place.set(node, [x + wide(node) / 2, 18 + i * step])
          x += wide(node) + gap
        }
      })
      height = 36 + (filled.length - 1) * step
    }
  } else {
    const radius = Math.min(118, 46 + nodes.length * 12)
    nodes.forEach((node, i) => {
      const angle = (2 * Math.PI * i) / nodes.length - Math.PI / 2
      const reach = WIDTH / 2 - wide(node) / 2 - 2
      place.set(node, [
        WIDTH / 2 + Math.min(reach, radius * 1.1) * Math.cos(angle),
        18 + radius + radius * Math.sin(angle),
      ])
    })
    height = 36 + 2 * radius
  }

  const route = (a: string, b: string, bend: number) => {
    const [from, to] = [place.get(a)!, place.get(b)!]
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1
    const middle: Point = [
      (from[0] + to[0]) / 2 - ((to[1] - from[1]) / long) * bend,
      (from[1] + to[1]) / 2 + ((to[0] - from[0]) / long) * bend,
    ]
    const start = border(from, wide(a), high, bend ? middle : to)
    const end = border(to, wide(b), high, bend ? middle : from)
    const via: Point = bend ? middle : [(start[0] + end[0]) / 2, (start[1] + end[1]) / 2]
    const on = (t: number, i: 0 | 1) =>
      (1 - t) ** 2 * start[i] + 2 * t * (1 - t) * via[i] + t ** 2 * end[i]
    const points = Array.from({ length: 21 }, (_, i): Point => [on(i / 20, 0), on(i / 20, 1)])
    return { from, to, start, via, end, on, points }
  }

  const bends: number[] = []
  const curved: Point[] = []
  for (const [a, b] of pairs) {
    const both = arrows && pairs.some(([x, y]) => x === b && y === a)
    const boxes = nodes.flatMap((node) => {
      const [x, y] = place.get(node)!
      return node === a || node === b ? [] : [{ x, y, w: wide(node) / 2 + 4, h: high / 2 + 4 }]
    })
    const cost = (bend: number) =>
      route(a, b, bend).points.reduce(
        (sum, [px, py], i) => {
          const hit = boxes.some(({ x, y, w, h }) => Math.abs(px - x) < w && Math.abs(py - y) < h)
          const out = px < 4 || px > WIDTH - 4

          const inner = bend && i > 3 && i < 17
          const near = inner && curved.some(([x, y]) => Math.hypot(px - x, py - y) < 14)
          return sum + (hit ? 9 : 0) + (out ? 9 : 0) + (near ? 1 : 0)
        },
        Math.abs(bend) / 1000,
      )
    const ways = both ? [16, 52, 70, 90] : [0, 52, -52, 70, -70, 90, -90, 120, -120]
    const bend = ways.reduce((best, way) => (cost(way) < cost(best) ? way : best))
    bends.push(bend)
    if (bend) curved.push(...route(a, b, bend).points)
  }
  const reach = pairs.flatMap(([a, b], i) => (bends[i] ? route(a, b, bends[i]!).points : []))
  const top = Math.min(0, ...reach.map(([, y]) => y - 22))
  for (const spot of place.values()) spot[1] -= top
  height = Math.max(height, ...reach.map(([, y]) => y + 22)) - top

  const lines: Shape[] = []
  const names: { text: string; spots: Spot[]; edge: number }[] = []
  const ways: Point[][] = []
  edges.forEach(([a, b, text], i) => {
    const bend = bends[i]!
    const { from, to, start, via, end, on, points } = route(a, b, bend)
    if (bend) {
      const d = `M${round(start[0])} ${round(start[1])}Q${round(via[0])} ${round(via[1])} ${round(end[0])} ${round(end[1])}`
      lines.push({ type: 'path', d, tone: 'soft', width: 1.8 })
    } else lines.push(line([start, end], 'soft', 1.8))
    if (arrows) lines.push(head(bend ? via : start, end, 'soft'))
    ways.push(points)
    if (text) {
      const flat = Math.abs(end[1] - start[1]) < 12
      const half = textWidth(text, 12) / 2 + 5

      const out = bend && !flat ? half * Math.sign(on(0.5, 0) - (from[0] + to[0]) / 2) : 0
      const down = flat ? (bend ? (on(0.5, 1) > from[1] ? 12 : -11) : -10) : 0

      const spots = [0.5, 0.4, 0.6, 0.3, 0.7, 0.22, 0.78].map((t) => ({
        x: on(t, 0) + out,
        y: on(t, 1) + down,
      }))
      const beside = [0.5, 0.35, 0.65].flatMap((t) =>
        flat || bend ? [] : [-half, half].map((x) => ({ x: on(t, 0) + x, y: on(t, 1) })),
      )
      names.push({ text, spots: [...spots, ...beside], edge: i })
    }
  })
  const taken = nodes.map((node): [Spot, Spot] => {
    const [x, y] = place.get(node)!
    return [
      { x, y },
      { x: wide(node) / 2, y: high / 2 },
    ]
  })
  const texts = names.map(({ text, spots, edge }) => {
    const { x, y } = settle(text, spots, ways.filter((_, i) => i !== edge).flat(), taken)
    return label(text, x, y + 4, { size: 12, bold: true, halo: true })
  })
  const boxes = nodes.flatMap((node): Shape[] => {
    const [x, y] = place.get(node)!
    const w = wide(node)
    return [
      {
        type: 'box',
        x: round(x - w / 2),
        y: round(y - high / 2),
        w: round(w),
        h: high,
        r: 10,
        tone: mark.includes(node) ? 'mark' : 'a',
        name: node,
      },
      label(node, x, y + 5, { bold: true }),
    ]
  })
  return { width: WIDTH, height: round(height), shapes: [...lines, ...boxes, ...texts] }
}

function drawTime(figure: Extract<Figure, { kind: 'time' }>): Scene {
  const { rows, from = 0, to, unit = '', mark = [] } = figure
  const names = Math.min(104, Math.max(...rows.map(([name]) => textWidth(name, 12))) + 8)
  const [left, right] = [names + 6, WIDTH - 12]
  const x = (value: number) => left + ((value - from) / (to - from)) * (right - left)
  const bottom = rows.length * 34 + 4
  const marks = ticks(from, to, 7)
  const shapes: Shape[] = marks.map((value) =>
    line(
      [
        [x(value), 2],
        [x(value), bottom],
      ],
      'faint',
      1,
    ),
  )
  rows.forEach(([name, spans], i) => {
    const y = 6 + i * 34
    const w = textWidth(name, 12)

    shapes.push(
      { type: 'box', x: round(names - w - 3), y, w: round(w + 6), h: 24, r: 5, tone: 'none', name },
      label(name, names, y + 17, { size: 12, anchor: 'end' }),
    )
    for (const [a, b] of spans)
      shapes.push({
        type: 'box',
        x: round(x(a)),
        y,
        w: round(Math.max(3, x(b) - x(a))),
        h: 24,
        r: 5,
        tone: mark.includes(name) ? 'mark' : TONES[i % TONES.length]!,
        name,
      })
  })
  shapes.push(
    line(
      [
        [left, bottom],
        [right, bottom],
      ],
      'soft',
      1.5,
    ),
    ...marks.map((value) => label(show(value), x(value), bottom + 16, { size: 12, tone: 'soft' })),
  )
  if (unit)
    shapes.push(label(unit, WIDTH - 2, bottom + 32, { size: 12, tone: 'soft', anchor: 'end' }))
  return { width: WIDTH, height: bottom + (unit ? 38 : 22), shapes }
}

function drawWave(figure: Extract<Figure, { kind: 'wave' }>): Scene {
  const { rows, levels, from = 0, to, unit = '', points = [], slope = false, mark = [] } = figure
  const seen = (row: (typeof rows)[number]) =>
    [...new Set(row[1].map(([, value]) => value))].sort((a, b) => a - b)
  const all = [...new Set(rows.flatMap(seen))].sort((a, b) => a - b)
  const text = (value: number) => levels?.[value] ?? show(value)
  const sides = all.length <= 5 ? all.map((value) => textWidth(text(value), 11)) : [0]
  const [left, right] = [Math.min(96, Math.max(...sides)) + 14, WIDTH - 12]
  const x = (value: number) => left + ((value - from) / (to - from)) * (right - left)
  const [low, high] = [Math.min(...all), Math.max(...all, Math.min(...all) + 1)]
  const [first, step, tall] = [points.length ? 26 : 4, 74, 40]
  const bottom = first + rows.length * step
  const marks = ticks(from, to, 7)
  const shapes: Shape[] = marks.map((value) =>
    line(
      [
        [x(value), first],
        [x(value), bottom],
      ],
      'faint',
      1,
    ),
  )
  const texts: Shape[] = []
  rows.forEach(([name, changes], i) => {
    const top = first + i * step + 22
    const y = (value: number) => top + tall - ((value - low) / (high - low)) * tall
    const tone = TONES[i % TONES.length]!
    shapes.push({
      type: 'box',
      x: round(left - 4),
      y: top - 8,
      w: round(right - left + 8),
      h: tall + 16,
      r: 7,
      tone: mark.includes(name) ? 'mark' : 'none',
      name: name || undefined,
    })
    const path: [number, number][] = []
    changes.forEach(([time, value], k) => {
      if (k && !slope) path.push([x(time), y(changes[k - 1]![1])])
      path.push([x(time), y(value)])
    })
    path.push([x(to), y(changes[changes.length - 1]![1])])
    shapes.push(line(path, tone, 2.8))
    texts.push(label(name, left, top - 11, { size: 12, bold: true, anchor: 'start', halo: true }))
    if (all.length <= 5)
      for (const value of seen(rows[i]!))
        texts.push(
          label(text(value), left - 9, y(value) + 4, { size: 11, tone: 'soft', anchor: 'end' }),
        )
  })
  shapes.push(
    line(
      [
        [left, bottom],
        [right, bottom],
      ],
      'soft',
      1.5,
    ),
    ...marks.map((value) => label(show(value), x(value), bottom + 16, { size: 12, tone: 'soft' })),
  )
  if (unit)
    shapes.push(label(unit, WIDTH - 2, bottom + 32, { size: 12, tone: 'soft', anchor: 'end' }))
  for (const [time, name] of points) {
    const half = textWidth(name, 12) / 2
    texts.push(
      line(
        [
          [x(time), 18],
          [x(time), bottom],
        ],
        'mark',
        1.5,
        true,
      ),
      { type: 'dot', x: round(x(time)), y: bottom, r: 7, tone: 'mark', name },
      label(name, Math.min(WIDTH - half - 2, Math.max(half + 2, x(time))), 13, {
        size: 12,
        bold: true,
      }),
    )
  }
  return { width: WIDTH, height: bottom + (unit ? 38 : 22), shapes: [...shapes, ...texts] }
}

function drawPlot(figure: Extract<Figure, { kind: 'plot' }>, { slider, marker }: Setting): Scene {
  const { x: across, y: up, curves = [], points = [] } = figure
  const [xName, x0, x1] = across
  const [yName, y0, y1] = up
  const yMarks = ticks(y0, y1, 5)
  const left = Math.max(...yMarks.map((value) => textWidth(show(value), 11))) + 10
  const [right, top, bottom] = [WIDTH - 12, 22, 190]
  const x = (value: number) => left + ((value - x0) / (x1 - x0)) * (right - left)
  const y = (value: number) => bottom - ((value - y0) / (y1 - y0)) * (bottom - top)
  const shapes: Shape[] = []
  for (const value of yMarks)
    shapes.push(
      line(
        [
          [left, y(value)],
          [right, y(value)],
        ],
        value === 0 ? 'soft' : 'faint',
        value === 0 ? 1.5 : 1,
      ),
      label(show(value), left - 5, y(value) + 4, { size: 11, tone: 'soft', anchor: 'end' }),
    )
  for (const value of ticks(x0, x1, 6))
    shapes.push(
      line(
        [
          [x(value), top],
          [x(value), bottom],
        ],
        value === 0 ? 'soft' : 'faint',
        value === 0 ? 1.5 : 1,
      ),
      label(show(value), x(value), bottom + 15, { size: 11, tone: 'soft' }),
    )
  shapes.push(
    label(yName, 2, 12, { size: 12, tone: 'soft', anchor: 'start' }),
    label(xName, WIDTH - 2, bottom + 30, { size: 12, tone: 'soft', anchor: 'end' }),
  )
  const values: Values = figure.slider ? { [figure.slider[0]]: slider ?? figure.slider[1] } : {}
  const tone = (i: number) => TONES[i % TONES.length]!
  curves.forEach(([source], i) => {
    const f = formula(source)
    let part: [number, number][] = []
    const flush = () => {
      if (part.length > 1) shapes.push(line(part, tone(i), 2.6))
      part = []
    }
    for (let k = 0; k <= 160; k++) {
      const at = x0 + ((x1 - x0) * k) / 160
      const value = f({ ...values, x: at })
      if (Number.isFinite(value) && value >= y0 - 1e-9 && value <= y1 + 1e-9)
        part.push([x(at), y(value)])
      else flush()
    }
    flush()
  })
  for (const [px, py, name] of points) {
    const half = textWidth(name, 12) / 2
    shapes.push(
      {
        type: 'dot',
        x: round(x(px)),
        y: round(y(py)),
        r: 6,
        tone: 'mark',
        name: name || undefined,
      },
      label(
        name,
        Math.min(WIDTH - half - 2, Math.max(left + half, x(px))),
        y(py) < top + 22 ? y(py) + 21 : y(py) - 11,
        { size: 12, bold: true, halo: true },
      ),
    )
  }
  let [lx, ly] = [left, bottom + 48]
  const named = curves.map(([, name], i) => [name, i] as const).filter(([name]) => name)
  for (const [name, i] of named) {
    const w = textWidth(name, 12) + 34
    if (lx > left && lx + w > WIDTH) [lx, ly] = [left, ly + 19]
    shapes.push(
      line(
        [
          [lx, ly - 4],
          [lx + 16, ly - 4],
        ],
        tone(i),
        2.6,
      ),
      label(name, lx + 21, ly, { size: 12, anchor: 'start' }),
    )
    lx += w
  }
  if (marker)
    shapes.push({
      type: 'dot',
      x: round(x(marker[0]!)),
      y: round(y(marker[1]!)),
      r: 8,
      tone: 'ink',
    })
  return {
    width: WIDTH,
    height: named.length ? ly + 8 : bottom + 36,
    shapes,
    axes: [
      [left, right],
      [bottom, top],
    ],
  }
}

type Point = [x: number, y: number]
type Spot = { x: number; y: number }

function settle(text: string, spots: Spot[], ink: Point[], taken: Spot[][]): Spot {
  const [w, h] = [textWidth(text, 12) / 2 + 2, 8]
  let best = spots[0]!
  let least = Infinity
  for (const spot of spots) {
    const x = Math.min(WIDTH - w, Math.max(w, spot.x))
    let cost = Math.abs(x - spot.x) / 8
    for (const [px, py] of ink) if (Math.abs(px - x) < w && Math.abs(py - spot.y) < h) cost += 1
    for (const [a, b] of taken as [Spot, Spot][])
      if (Math.abs(a.x - x) < w + b.x && Math.abs(a.y - spot.y) < h + b.y) cost += 40
    if (cost < least) [best, least] = [{ x, y: spot.y }, cost]
  }
  taken.push([best, { x: w, y: h }])
  return best
}

function drawPlane(figure: Extract<Figure, { kind: 'draw' }>): Scene {
  const { points, lines = [], arrows = [], circles = [], angles = [], mark = [] } = figure
  const entries = Object.entries(points)
  const xs = [
    ...entries.map(([, p]) => p[0]),
    ...circles.flatMap(([c, r]) => [points[c]![0] - r, points[c]![0] + r]),
  ]
  const ys = [
    ...entries.map(([, p]) => p[1]),
    ...circles.flatMap(([c, r]) => [points[c]![1] - r, points[c]![1] + r]),
  ]
  const [minX, maxX, minY, maxY] = [
    Math.min(...xs),
    Math.max(...xs),
    Math.min(...ys),
    Math.max(...ys),
  ]
  const scale = Math.min(252 / Math.max(maxX - minX, 1e-9), 190 / Math.max(maxY - minY, 1e-9), 90)
  const offset = (WIDTH - (maxX - minX) * scale) / 2
  const at = (name: string): Point => {
    const [x, y] = points[name]!
    return [offset + (x - minX) * scale, 24 + (maxY - y) * scale]
  }
  const center: Point = [WIDTH / 2, 24 + ((maxY - minY) * scale) / 2]
  const shapes: Shape[] = []
  const ink: Point[] = []
  const trace = (a: Point, b: Point) => {
    const count = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 5) || 1
    for (let i = 0; i <= count; i++)
      ink.push([a[0] + ((b[0] - a[0]) * i) / count, a[1] + ((b[1] - a[1]) * i) / count])
  }
  for (const [c, r] of circles) {
    const [x, y] = at(c)
    const q = round(r * scale)
    const d = `M${round(x - q)} ${round(y)}a${q} ${q} 0 1 0 ${2 * q} 0a${q} ${q} 0 1 0 ${-2 * q} 0`
    shapes.push({ type: 'path', d, tone: 'a', width: 2 })
    for (let i = 0; i < 48; i++)
      ink.push([x + q * Math.cos((i * Math.PI) / 24), y + q * Math.sin((i * Math.PI) / 24)])
  }
  for (const [a, b] of lines) {
    shapes.push(line([at(a), at(b)], 'ink', 2))
    trace(at(a), at(b))
  }
  for (const [a, b] of arrows) {
    shapes.push(line([at(a), at(b)], 'b', 2.6), head(at(a), at(b), 'b'))
    trace(at(a), at(b))
  }
  const texts: Shape[] = []
  const taken: Spot[][] = []
  const write = (text: string, spots: Spot[], more: Partial<Extract<Shape, { type: 'text' }>>) => {
    const { x, y } = settle(text, spots, ink, taken)
    texts.push(label(text, x, y + 4, { size: 12, halo: true, ...more }))
  }

  const visible = entries.filter(([name]) => !name.startsWith('_'))
  for (const [name] of visible) {
    const [x, y] = at(name)
    const tone = mark.includes(name) ? 'mark' : 'ink'
    shapes.push({ type: 'dot', x: round(x), y: round(y), r: 4.5, tone, name })
    ink.push([x, y], [x, y])
  }
  for (const [a, vertex, b, text] of angles) {
    const [v, p, q] = [at(vertex), at(a), at(b)]
    const angle = (to: Point) => Math.atan2(to[1] - v[1], to[0] - v[0])
    const start = angle(p)
    let turn = angle(q) - start
    while (turn > Math.PI) turn -= 2 * Math.PI
    while (turn < -Math.PI) turn += 2 * Math.PI
    const r = 22
    const spot = (t: number, d = r): Point => [v[0] + d * Math.cos(t), v[1] + d * Math.sin(t)]
    const [s, e] = [spot(start), spot(start + turn)]
    const d = `M${round(s[0])} ${round(s[1])}A${r} ${r} 0 0 ${turn > 0 ? 1 : 0} ${round(e[0])} ${round(e[1])}`
    shapes.push({ type: 'path', d, tone: 'c', width: 2 })
    const half = textWidth(text, 12) / 2
    const spots = [10, 18, 28].flatMap((far) =>
      [0.5, 0.3, 0.7].map((part) => {
        const [x, y] = spot(start + turn * part, r + far + half * 0.8)
        return { x, y }
      }),
    )
    write(text, spots, { bold: true })
  }
  for (const [name] of visible) {
    const [x, y] = at(name)
    const half = textWidth(name, 12) / 2
    const out = Math.atan2(y - center[1], x - center[0])
    const spots = [0, 1, -1, 2, -2, 3, -3, 4].map((turn) => {
      const way = out + (turn * Math.PI) / 4
      return { x: x + Math.cos(way) * (11 + half), y: y + Math.sin(way) * 15 }
    })
    write(name, spots, { tone: 'soft' })
  }
  for (const [a, b, text] of [...lines, ...arrows]) {
    if (!text) continue
    const [p, q] = [at(a), at(b)]
    const long = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1
    const [nx, ny] = [-(q[1] - p[1]) / long, (q[0] - p[0]) / long]
    const reach = 10 + (Math.abs(nx) * textWidth(text, 12)) / 2
    const spots = [0.5, 0.3, 0.7, 0.15, 0.85].flatMap((part) => {
      const [x, y] = [p[0] + (q[0] - p[0]) * part, p[1] + (q[1] - p[1]) * part]

      const side = nx * (x - center[0]) + ny * (y - center[1]) < 0 ? -1 : 1
      return [side, -side].map((s) => ({ x: x + nx * reach * s, y: y + ny * reach * s }))
    })
    write(text, spots, { bold: true })
  }
  const low = Math.max(...texts.map((text) => ('text' in text ? text.y : 0)), 0)
  const height = Math.max((maxY - minY) * scale + 48, low + 8)
  return { width: WIDTH, height: round(height), shapes: [...shapes, ...texts] }
}

function drawLines(figure: Extract<Figure, { kind: 'lines' }>, touch?: boolean): Scene {
  const { lines, mark = [] } = figure
  const shapes: Shape[] = []
  let y = 2
  lines.forEach((text, i) => {
    const name = String(i + 1)
    const indent = text.length - text.trimStart().length
    const x = 28 + Math.min(indent, 12) * 5

    const parts: string[] = []
    for (const word of text.trim().split(/ +/)) {
      const last = parts.length - 1
      const longer = parts.length ? parts[last] + ' ' + word : ''
      if (longer && textWidth(longer, 13) <= WIDTH - x - 8) parts[last] = longer
      else parts.push(word)
    }
    const edge = touch ? 12 : 7
    const h = 2 * edge + parts.length * 17
    const tone = mark.includes(name) ? 'mark' : 'faint'
    shapes.push(
      { type: 'box', x: 2, y, w: WIDTH - 4, h, r: 7, tone, name, say: text.trim() },
      label(name, 14, y + edge + 13, { size: 11, tone: 'soft' }),
      ...parts.map((part, k) => label(part, x, y + edge + 13 + k * 17, { anchor: 'start' })),
    )
    y += h + 4
  })
  return { width: WIDTH, height: y, shapes }
}

function drawSwitches(
  figure: Extract<Figure, { kind: 'switches' }>,
  { on, result = '?' }: Setting,
): Scene {
  const { boxes, total = '', mark = [] } = figure
  const widest = Math.max(52, ...boxes.map(([name]) => textWidth(name, 13) + 16))
  const most = Math.max(1, Math.min(4, Math.floor(WIDTH / (widest + 6))))
  const across = Math.ceil(boxes.length / Math.ceil(boxes.length / most))
  const w = Math.min(96, WIDTH / across - 6)
  const shapes: Shape[] = []
  boxes.forEach(([name], i) => {
    const row = Math.floor(i / across)
    const count = Math.min(across, boxes.length - row * across)
    const x = (WIDTH - count * (w + 6)) / 2 + (i % across) * (w + 6) + 3
    const y = 2 + row * 66
    const active = on?.[i] ?? mark.includes(name)
    const middle = x + w / 2
    shapes.push(
      {
        type: 'box',
        x: round(x),
        y,
        w: round(w),
        h: 60,
        r: 10,
        tone: active ? 'c' : 'faint',
        name,
        at: i,
      },
      label(name, middle, y + 22, { bold: true }),
      {
        type: 'box',
        x: round(middle - 17),
        y: y + 33,
        w: 34,
        h: 18,
        r: 9,
        tone: active ? 'mark' : 'none',
      },
      {
        type: 'dot',
        x: round(middle + (active ? 8 : -8)),
        y: y + 42,
        r: 7,
        tone: active ? 'ink' : 'd',
      },
    )
  })
  const bottom = Math.ceil(boxes.length / across) * 66 + 24
  shapes.push(
    label((total ? total + ': ' : '= ') + result, WIDTH / 2, bottom, { size: 15, bold: true }),
  )
  return { width: WIDTH, height: bottom + 8, shapes }
}

export const partsOf = (figure: Figure) => [
  ...new Set(draw(figure).shapes.flatMap((shape) => ('name' in shape && shape.name) || [])),
]

export function draw(figure: Figure, set: Setting = {}): Scene {
  switch (figure.kind) {
    case 'line':
      return drawLine(figure, set.marker)
    case 'bars':
      return drawBars(figure, set.touch)
    case 'cells':
      return drawCells(figure)
    case 'grid':
      return drawGrid(figure, set.on)
    case 'graph':
      return drawGraph(figure)
    case 'time':
      return drawTime(figure)
    case 'wave':
      return drawWave(figure)
    case 'plot':
      return drawPlot(figure, set)
    case 'draw':
      return drawPlane(figure)
    case 'lines':
      return drawLines(figure, set.touch)
    case 'switches':
      return drawSwitches(figure, set)
    case 'circuit':
      return outline(figure)
  }
}
