import type { Circuit, Part, Place } from '../runtime/model'
import {
  at,
  equipped,
  sizeIn,
  startOf,
  USUAL,
  wiresOf,
  work,
  type Setting,
  type Working,
} from './circuit.ts'
import type { Scene, Shape } from './figure.ts'
import { show, textWidth } from './labels.ts'

export const WIDTH = 320

export const SIZE = 12.5
export type Point = [x: number, y: number]

const ROOM: Record<string, Point> = {
  battery: [27, 13],
  swing: [19, 19],
  lamp: [19, 19],
  switch: [22, 13],
  resistor: [23, 10],
  heater: [25, 12],
  motor: [20, 20],
  buzzer: [17, 17],
  led: [17, 17],
  diode: [15, 12],
  fuse: [22, 9],
  capacitor: [12, 18],
  coil: [27, 15],
  ammeter: [28, 15],
  voltmeter: [28, 15],
  counter: [20, 16],
  gap: [20, 13],
}
const UNITS: Record<string, string> = {
  battery: 'V',
  swing: 'V',
  fuse: 'A',
  capacitor: 'F',
  coil: 'H',
}

export const THINGS = ['conductor', 'insulator']
const METERS = ['ammeter', 'voltmeter', 'counter']
const SILENT = ['switch', 'gap', 'led', 'diode', ...METERS, ...THINGS]

const UPRIGHT = ['swing', 'lamp', 'motor', 'buzzer', ...METERS, ...THINGS]

export interface Label {
  text: string
  x: number
  y: number
  anchor: 'start' | 'middle' | 'end'
}
export interface Drawn {
  kind: string
  name: string
  x: number
  y: number

  way: number
  turn: number

  wide: number
  high: number
  gap: number
  labels: Label[]
}
export interface Plan {
  height: number
  place: (place: Place) => Point

  ground: (place: Place) => Point

  floor: Point[]
  parts: Drawn[]
  points: { name: string; x: number; y: number; label: Label }[]

  beside: (place: Place) => Omit<Label, 'text'>

  display?: Point
}

export interface Lift {
  tilt: number
  volts: Map<string, number>
}

const [BACK, UP, HEIGHT] = [36, 44, 96]

export const reading = (value: number) => {
  const short = Number(Math.abs(value).toPrecision(3))
  return show(short < 5e-4 ? 0 : value < 0 ? -short : short)
}

export function sizeOf(circuit: Circuit, i: number, slider = startOf(circuit)) {
  const [kind, name, , , quantity = USUAL[kind] ?? 0] = circuit.parts[i]!
  if (SILENT.includes(kind)) return ''
  const unit = typeof quantity === 'string' ? quantity.replace(/^[-\d.\s]+/, '') : UNITS[kind]
  const number = name && name === circuit.slider?.[0] ? slider : sizeIn(quantity).number
  return `${show(number)} ${unit ?? 'Ω'}`
}

const steep = ([, , a, b]: Part) => a[0] === b[0]
function roomOf([kind, , , , unit]: Part, thing: string, turned: boolean): Point {
  if (THINGS.includes(kind)) return [Math.max(24, textWidth(thing, SIZE) / 2 + 9), 14]
  const [along, across] = ROOM[kind]!

  if (METERS.includes(kind)) return [typeof unit === 'string' ? 34 : along, across]
  return turned ? [across, along] : [along, across]
}
const widest = (lines: string[]) => Math.max(0, ...lines.map((line) => textWidth(line, SIZE)))

export function plan(figure: Circuit, setting: Setting = {}, lift?: Lift): Plan {
  const { wires = [], points = [], swap, probe } = figure
  const circuit = equipped(figure, setting.put)
  const { parts } = circuit
  const sees = (view: string) => !!figure.show?.some((other) => other === view)
  const places = [
    ...parts.flatMap(([, , a, b]) => [a, b]),
    ...wires.flat(),
    ...points.map(([place]) => place),
  ]
  const [xs, ys] = [places.map(([x]) => x), places.map(([, y]) => y)]
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const [columns, rows] = [Math.max(x1 - x0, 1), Math.max(y1 - y0, 1)]
  const lines = parts.map(([, name], i) =>
    [name, sees('values') ? sizeOf(circuit, i, setting.slider) : ''].filter(Boolean),
  )

  const room = (i: number, turned: boolean): Point => {
    const part = parts[i]!
    const things =
      part[1] && part[1] === swap?.[0] ? swap[1] : [[part[1], part[0], part[4]] as const]
    const all = things.map(([thing, kind, value]) =>
      roomOf([kind, thing, part[2], part[3], value], thing, turned),
    )
    return [Math.max(...all.map(([wide]) => wide)), Math.max(...all.map(([, high]) => high))]
  }

  const margin = sees('levels') ? 34 : 24
  const side = (x: number, named: boolean) =>
    Math.max(
      margin,
      ...parts.flatMap((part, i) => {
        const beside = named ? 12 + widest(lines[i]!) : 8
        return steep(part) && part[2][0] === x ? [room(i, true)[0] + beside] : []
      }),
    )
  const span = (left: number, right: number) => (WIDTH - left - right) / columns
  const [outLeft, outRight] = [side(x0, true), side(x1, true)]
  const [inLeft, inRight] = [side(x0, false), side(x1, false)]
  const ways: Point[] = [
    [outLeft, outRight],
    [outLeft, inRight],
    [inLeft, outRight],
    [inLeft, inRight],
  ]
  const [left, right] = ways.find((way) => span(...way) >= (columns > 1 ? 66 : 104)) ?? ways[3]!
  const across = Math.min(span(left, right), columns > 1 ? 104 : 168)
  const high = rows > 2 ? 66 : rows > 1 ? 76 : 96
  const start = left + (WIDTH - left - right - across * columns) / 2
  const beyond = (y: number) =>
    Math.max(
      24,
      ...parts.flatMap((part, i) =>
        !steep(part) && part[2][1] === y ? [room(i, false)[1] + (lines[i]!.length ? 27 : 10)] : [],
      ),
    )
  const [top, bottom] = [beyond(y1), y1 > y0 ? beyond(y0) : 24]
  const flat = top + (y1 - y0) * high + bottom

  const tilt = lift?.tilt ?? 0
  const all = [...(lift?.volts.values() ?? []), 0]
  const [low, range] = [Math.min(...all), Math.max(...all) - Math.min(...all) || 1]

  const shift = BACK * (y1 - y0)
  const [near, far] = [left, right].map((room) => Math.max(42, room - shift / 2)) as Point
  const free = WIDTH - near - far - shift
  const slope = Math.min(across, free / columns)
  const begin = near + (free - slope * columns) / 2
  const tall = 40 + HEIGHT + UP * (y1 - y0) + 34
  const mix = (a: number, b: number) => a + (b - a) * tilt
  const raised = ([x, y]: Place, share: number): Point => [
    mix(start + (x - x0) * across, begin + (x - x0) * slope + (y - y0) * BACK),
    mix(top + (y1 - y) * high, tall - 34 - (y - y0) * UP - share * HEIGHT),
  ]
  const ground = (place: Place) => raised(place, 0)
  const place = (place: Place) => raised(place, ((lift?.volts.get(at(place)) ?? low) - low) / range)

  const leftwards = (x: number) =>
    x === x0 ? left === outLeft : x === x1 && x1 > x0 && right !== outRight
  const drawn = parts.map((part, i): Drawn => {
    const [kind, name, a, b] = part
    const [p, q] = [place(a), place(b)]
    const [x, y] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]
    const turned = steep(part)
    const [wide, tallness] = room(i, turned)
    const labels: Label[] = []
    if (turned) {
      const outer = leftwards(a[0])
      const anchor = outer ? 'end' : 'start'
      lines[i]!.forEach((text, k, { length }) => {
        const height = y + 4 + (k - (length - 1) / 2) * 16
        labels.push({ text, x: x + (outer ? -1 : 1) * (wide + 9), y: height, anchor })
      })
    } else if (lines[i]!.length) {
      const below = a[1] === y0 && y1 > y0
      const text = lines[i]!.join(' · ')
      labels.push({ text, x, y: below ? y + tallness + 18 : y - tallness - 9, anchor: 'middle' })
    }
    const way = (Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI
    const turn = UPRIGHT.includes(kind) ? 0 : way
    return {
      kind,
      name,
      x,
      y,
      way,
      turn,
      wide,
      high: tallness,
      gap: turned ? tallness : wide,
      labels,
    }
  })
  const beside = (where: Place): Omit<Label, 'text'> => {
    const [x, y] = place(where)
    const [first, last] = [where[0] === x0, where[0] === x1 && x1 > x0]

    const [above, under] = probe ? [18, 28] : [12, 21]
    if (tilt > 0.5 && where[1] > y0) {

      const here = parts.filter(([, , a, b]) => [at(a), at(b)].includes(at(where)))
      const free = !first && !last && here.length > 0 && !here.some(steep)
      return { x, y: y + (free ? under : -above), anchor: 'middle' }
    }
    if ((first || last) && where[1] > y0 && where[1] < y1)
      return leftwards(where[0])
        ? { x: x - above, y: y + 4, anchor: 'end' }
        : { x: x + above, y: y + 4, anchor: 'start' }
    const below = where[1] === y0 && y1 > y0
    return { x, y: y + (below ? under : -above), anchor: 'middle' }
  }
  const height = mix(flat, tall)
  return {
    height: height + (probe ? 56 : 0),
    place,
    ground,
    floor: [
      [x0 - 0.18, y0 - 0.25],
      [x1 + 0.18, y0 - 0.25],
      [x1 + 0.18, y1 + 0.25],
      [x0 - 0.18, y1 + 0.25],
    ].map(([x, y]) => ground([x!, y!])),
    parts: drawn,
    points: points.map(([where, name]) => {
      const [x, y] = place(where)
      return { name, x, y, label: { text: name, ...beside(where) } }
    }),
    beside,
    ...(probe && { display: [WIDTH / 2, height + 22] }),
  }
}

export function levels(circuit: Circuit, { volts, loose }: Working, { beside }: Plan) {
  const { parts, points = [] } = circuit
  const places = new Map(parts.flatMap(([, , a, b]) => [a, b]).map((place) => [at(place), place]))
  const group = new Map<string, string>()
  const root = (name: string): string => {
    const up = group.get(name) ?? name
    return up === name ? name : root(up)
  }
  for (const [a, b] of wiresOf(circuit)) {
    for (const place of [a, b]) places.set(at(place), place)
    group.set(root(at(a)), root(at(b)))
  }
  const names = new Map(points.map(([place, name]) => [at(place), name]))
  const xs = [...places.values()].map(([x]) => x)
  const middle = (Math.min(...xs) + Math.max(...xs)) / 2
  const groups = new Map<string, Place[]>()
  for (const [name, place] of places)
    if (!loose.has(name)) groups.set(root(name), [...(groups.get(root(name)) ?? []), place])
  const numbers = new Map<string, string>()
  const labels: Label[] = []
  for (const all of groups.values()) {
    const text = `${reading(volts.get(at(all[0]!))!)} V`
    const named = all.filter((place) => names.has(at(place)))
    for (const place of named) numbers.set(names.get(at(place))!, text)

    const far = ([x, y]: Place) => Math.abs(x - middle) * 4 + y / 100
    const [outer] = all.sort((a, b) => far(b) - far(a))
    if (!named.length) labels.push({ text, ...beside(outer!) })
  }
  return { labels, numbers }
}

export interface Track {
  places: Place[]

  pieces: { piece: number; forward: boolean }[]
  ring: boolean

  dots: number
}

export function tracks(circuit: Circuit, place: Plan['place']): Track[] {
  const all = [...circuit.parts.map(([, , a, b]) => [a, b] as const), ...wiresOf(circuit)]
  const touching = new Map<string, number[]>()
  all.forEach((ends, i) =>
    ends.forEach((end) => touching.set(at(end), [...(touching.get(at(end)) ?? []), i])),
  )
  const left = new Set(all.keys())
  const found: Track[] = []
  const follow = (first: number, start: 0 | 1) => {
    const track: Track = { places: [all[first]![start]], pieces: [], ring: false, dots: 0 }
    for (let piece: number | undefined = first; piece !== undefined;) {
      const [a, b] = all[piece]!
      const forward = at(a) === at(track.places[track.places.length - 1]!)
      track.places.push(forward ? b : a)
      track.pieces.push({ piece, forward })
      left.delete(piece)
      const here = touching.get(at(track.places[track.places.length - 1]!))!
      piece = here.length === 2 ? here.find((next) => left.has(next)) : undefined
    }
    track.ring = at(track.places[0]!) === at(track.places[track.places.length - 1]!)
    const points = track.places.map(place)
    track.dots = Math.max(1, Math.round(lengths(points).total / 17))
    found.push(track)
  }

  for (const i of all.keys())
    for (const start of [0, 1] as const)
      if (left.has(i) && touching.get(at(all[i]![start]))!.length !== 2) follow(i, start)
  for (const i of all.keys()) if (left.has(i)) follow(i, 0)
  return found
}
function lengths(points: Point[]) {
  const parts = points.slice(1).map(([x, y], i) => Math.hypot(x - points[i]![0], y - points[i]![1]))
  return { parts, total: parts.reduce((sum, part) => sum + part, 0) }
}
export interface Dot {
  x: number
  y: number

  way: number

  piece: number
  off: number
}

export function spread(track: Track, place: Plan['place'], phase: number): Dot[] {
  const points = track.places.map(place)
  const { parts, total } = lengths(points)
  return Array.from({ length: track.dots }, (_, k) => {
    let along = ((k + phase) / track.dots) * total
    let i = 0
    while (i < parts.length - 1 && along > parts[i]!) along -= parts[i++]!
    const [[x, y], [u, v], long] = [points[i]!, points[i + 1]!, parts[i]! || 1]
    return {
      x: x + ((u - x) * along) / long,
      y: y + ((v - y) * along) / long,
      way: (Math.atan2(v - y, u - x) * 180) / Math.PI,
      piece: track.pieces[i]!.piece,
      off: Math.abs(along - long / 2),
    }
  })
}

export function outline(figure: Circuit, setting: Setting = {}, upright = false): Scene {
  const working = work(figure, setting)
  const circuit = equipped(figure, setting.put)
  const scene = plan(figure, setting, upright ? { tilt: 1, volts: working.volts } : undefined)
  const { labels, numbers } = circuit.show?.includes('levels')
    ? levels(circuit, working, scene)
    : { labels: [], numbers: new Map<string, string>() }
  const text = ({ text, x, y, anchor }: Label): Shape => {
    return { type: 'text', text, x, y, anchor, size: SIZE, tone: 'ink' }
  }
  const ways = [...wiresOf(circuit), ...circuit.parts.map(([, , a, b]) => [a, b] as const)]
  const shapes: Shape[] = ways.map(([a, b]) => ({
    type: 'path',
    d: `M${scene.place(a).join(' ')}L${scene.place(b).join(' ')}`,
    tone: 'soft',
    width: 4,
  }))
  for (const { x, y, wide, high, name, labels } of scene.parts)
    shapes.push(
      { type: 'box', x: x - wide, y: y - high, w: 2 * wide, h: 2 * high, r: 8, tone: 'a', name },
      ...labels.map(text),
    )
  for (const { x, y, name, label } of scene.points) {
    const number = numbers.has(name) ? ` ${numbers.get(name)}` : ''
    shapes.push(
      { type: 'dot', x, y, r: 6.5, tone: 'mark', name },
      text({ ...label, text: name + number }),
    )
  }
  return { width: WIDTH, height: scene.height, shapes: [...shapes, ...labels.map(text)] }
}

export function outlines(figure: Circuit): Scene[] {
  const all = figure.parts.flatMap(([kind, name]) => (kind === 'switch' ? [name] : []))
  const { closed = [], show = [] } = figure
  return [closed, all].flatMap((closed) =>
    (show.includes('heights') ? [false, true] : [false]).map((upright) =>
      outline(figure, { closed }, upright),
    ),
  )
}
