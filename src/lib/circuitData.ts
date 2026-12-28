import { z } from 'zod'
import type { Figure, Goal, Place, Quantity } from '../runtime/model'
import {
  at, inside, made, ONE_WAY, QUANTITY, SOURCES, startOf, USUAL, wayTo, wiresOf,
} from './circuit.ts'
import { lives } from './circuitClock.ts'

type Drawn = Extract<Figure, { kind: 'circuit' }>
type Piece = readonly [Place, Place]

const list = <T extends z.ZodType>(item: T, max: number, min = 1) => z.array(item).min(min).max(max)
const unique = (values: readonly string[]) => new Set(values).size === values.length
// Names stand on one line in a picture that is as narrow as a phone.
const name = z.string().max(24).regex(/^\S(?:.*\S)?$/)
const owner = z.union([z.literal(''), name])
const amount = z.number().min(-100_000).max(100_000)
const coordinate = z.int().min(-9).max(9)
const place = z.tuple([coordinate, coordinate])
const size = z.union([z.number().min(0).max(100_000), z.string().max(16).regex(QUANTITY)])
const kind = z.enum([
  'battery', 'swing', 'lamp', 'motor', 'heater', 'buzzer', 'led', 'diode', 'resistor', 'capacitor',
  'coil', 'fuse', 'switch', 'ammeter', 'voltmeter', 'counter', 'gap', 'conductor', 'insulator',
])
const quantity = z.enum(['volts', 'amps'])

export const circuitShape = {
  kind: z.literal('circuit'), mark: list(name, 24).optional(),
  parts: list(z.union([
    z.tuple([kind, owner, place, place]), z.tuple([kind, owner, place, place, size]),
  ]), 12),
  wires: list(list(place, 20, 2), 20, 0).optional(),
  closed: list(name, 5, 0).optional(),
  points: list(z.tuple([place, name]), 12, 0).optional(),
  slider: z.union([
    z.tuple([name, amount, amount, amount]), z.tuple([name, amount, amount, amount, amount]),
  ]).optional(),
  swap: z.tuple([
    name, list(z.union([z.tuple([name, kind]), z.tuple([name, kind, size])]), 5, 2),
  ]).optional(),
  probe: z.tuple([name, name, name]).optional(),
  charged: list(z.tuple([name, amount]), 4, 0).optional(),
  trace: list(z.union([z.tuple([name, quantity]), z.tuple([name, quantity, name])]), 2, 0).optional(),
  span: z.number().min(2).max(60).optional(),
  show: list(z.enum(['values', 'volts', 'heights', 'levels', 'signs', 'still']), 6, 0).optional(),
  secret: z.boolean().optional(),
}
export const goal = z.record(name, z.union([name, amount, z.tuple([amount, amount])]))

const UNITS: Record<string, string> = {
  battery: 'V', swing: 'V', led: 'V', diode: 'V', fuse: 'A', capacitor: 'F', coil: 'H',
  ammeter: 'A', voltmeter: 'V',
}
const METERS = ['ammeter', 'voltmeter']
const WORDS = ['on', 'off', 'bright', 'dim', 'broken']

// The solver takes an unknown size for 1, so each size needs the unit of its part.
// A meter has no size of its own. It can only name the unit of its display, such as mA.
function sized(kind: string, value?: Quantity) {
  if (value === undefined) return true
  const [, number, , unit] = typeof value === 'string' ? (QUANTITY.exec(value) ?? []) : []
  if (METERS.includes(kind)) return unit === UNITS[kind] && number === undefined
  if (!Object.hasOwn(USUAL, kind)) return false
  if (typeof value === 'string' && unit !== (UNITS[kind] ?? 'Ω') &&
      !(kind === 'swing' && unit === 'Hz')) return false
  const amount = Number(number ?? value)
  return amount <= 100_000 && (amount >= 1e-6 || (kind === 'resistor' && amount === 0))
}

function covers([a, b]: Piece, [c, d]: Piece) {
  const [line, along] = a[0] === b[0] ? [0, 1] as const : [1, 0] as const
  return c[line] === d[line] && a[line] === c[line] &&
    Math.max(Math.min(a[along], b[along]), Math.min(c[along], d[along])) <
      Math.min(Math.max(a[along], b[along]), Math.max(c[along], d[along]))
}
function crosses([a, b]: Piece, [c, d]: Piece) {
  const middle: Place = a[0] === b[0] ? [a[0], c[1]] : [c[0], a[1]]
  return inside(middle, a, b) && inside(middle, c, d)
}

// Every part and wire is straight and lies on a grid that a phone can show.
// Nothing covers anything else, and pieces are only connected where one of them ends.
function laid({ parts, wires = [], points = [] }: Drawn) {
  const lines = wires.flatMap((way) => way.slice(1).map((b, i): Piece => [way[i]!, b]))
  const pieces: Piece[] = [...parts.map(([, , a, b]): Piece => [a, b]), ...lines]
  const ends = pieces.flat()
  if (parts.length > 12 || wires.flat().length > 40) return false
  const extent = (axis: 0 | 1) =>
    Math.max(...ends.map((end) => end[axis])) - Math.min(...ends.map((end) => end[axis]))
  return extent(0) <= 4 && extent(1) <= 3 &&
    pieces.every(([a, b]) => (a[0] === b[0]) !== (a[1] === b[1])) &&
    pieces.every((one, i) => pieces.slice(i + 1).every((other) =>
      !crosses(one, other) && !(i < parts.length && covers(one, other)))) &&
    parts.every(([, , a, b]) => !ends.some((end) => inside(end, a, b))) &&
    points.every(([where]) => ends.some((end) => at(end) === at(where)) ||
      lines.some(([a, b]) => inside(where, a, b)))
}

/** Whether a number of steps comes out even, apart from rounding. */
export const whole = (value: number) => Math.abs(value - Math.round(value)) < 1e-6
function slides(f: Drawn) {
  const [part, from, to, step] = f.slider!
  const [kind = ''] = f.parts.find(([, name]) => name === part) ?? []
  const [steps, start] = [(to - from) / step, (startOf(f) - from) / step]
  return Object.hasOwn(USUAL, kind) && step > 0 && whole(steps) && whole(start) &&
    Math.round(steps) >= 2 && Math.round(steps) <= 100 &&
    Math.round(start) >= 0 && Math.round(start) <= Math.round(steps) &&
    (from > 0 || (from === 0 && kind === 'resistor'))
}

const kindsIn = ({ parts, swap }: Drawn) =>
  [...parts.map(([kind]) => kind), ...(swap?.[1].map(([, kind]) => kind) ?? [])]

/** Whether the solver, the stage and the clock can work with a circuit. */
export function validCircuit(f: Drawn): boolean {
  const { parts, points = [], closed = [], slider, swap, probe, mark = [] } = f
  const { charged = [], trace = [], span = 10 } = f
  const kinds = new Map(parts.map(([kind, name]) => [name, kind]))
  const spots = points.map(([, name]) => name)
  const names = [...parts.flatMap(([, name]) => name || []), ...spots]
  if (!laid(f) || !unique([...names, ...(probe?.slice(0, 1) ?? [])])) return false
  if (!parts.every(([kind, name, , , value]) =>
    sized(kind, value) && (name || SOURCES.includes(kind) || METERS.includes(kind)))) return false
  if (parts.filter(([kind]) => kind === 'switch').length > 5 || !unique(closed) ||
      !closed.every((name) => kinds.get(name) === 'switch')) return false
  // One slider, one row of things or one meter fits below the picture.
  if ([slider, swap, probe].filter(Boolean).length > 1 || (slider && !slides(f))) return false
  if (swap && !(kinds.has(swap[0]) && unique(swap[1].map(([thing]) => thing)) &&
      swap[1].every(([, kind, value]) => !SOURCES.includes(kind) && sized(kind, value)))) return false
  if (probe && !probe.slice(1).every((tip) => spots.includes(tip))) return false
  // A strip keeps every moment that it shows. A circuit with diodes needs four times as many.
  const moments = span * (kindsIn(f).some((kind) => ONE_WAY.includes(kind)) ? 240 : 60)
  if (lives(f) ? moments > 3600 : trace.length > 0) return false
  return charged.every(([name]) => kinds.get(name) === 'capacitor') &&
    unique(charged.map(([name]) => name)) && trace.every(([name]) => kinds.has(name)) &&
    mark.every((name) => names.includes(name))
}

/** The setting that the learner has chosen has to make sense in the picture after the answer too. */
export function keepsControls(now: Figure, later: Figure): boolean {
  const range = (f: Figure) =>
    JSON.stringify((f.kind === 'circuit' || f.kind === 'plot') && f.slider?.slice(0, 4))
  if ('slider' in now && range(now) !== range(later)) return false
  if (now.kind !== 'circuit' || later.kind !== 'circuit') return true
  const has = (name: string) => !!later.points?.some(([, other]) => other === name)
  return (!now.probe || (now.points ?? []).every(([, name]) => has(name))) &&
    (!now.swap || later.swap![1].length >= now.swap[1].length)
}

// A hint visits the states one by one. To solve one costs more with more places, parts and wires,
// and the solver starts again when a diode turns or a fuse breaks. Moving a tip costs little.
export function effort(f: Drawn): number {
  const { parts, wires = [], points = [], slider, swap, probe } = f
  const switches = parts.filter(([kind]) => kind === 'switch').length
  const steps = slider ? Math.round((slider[2] - slider[1]) / slider[3]) + 1 : 1
  const states = 2 ** switches * steps * (swap?.[1].length ?? 1)
  const places = new Set([...parts.flatMap(([, , a, b]) => [a, b]), ...wires.flat()].map(at)).size
  const turning = [...ONE_WAY, 'fuse']
  const turns = parts.filter(([kind]) => turning.includes(kind)).length +
    Number(!!swap?.[1].some(([, kind]) => turning.includes(kind)))
  const one = (places + parts.length + wiresOf(f).length) * (1 + turns)
  return states * (one + (probe ? points.length ** 2 : 1))
}
export const MOST_EFFORT = 2500

/** Whether a goal only names things that are there and that show such a state or number. */
export function validGoal(f: Drawn, goal: Goal): boolean {
  const { parts, slider, swap, probe } = f
  const kinds = (name: string) => name === swap?.[0]
    ? swap[1].map(([, kind]) => kind)
    : parts.flatMap(([kind, other]) => (other === name ? [kind] : []))
  const goals = Object.entries(goal)
  if (f.secret || goals.length > 4 || effort(f) > MOST_EFFORT) return false
  // While time runs a lamp goes on and off by itself. There only the slider can have a goal.
  if (lives(f) && goals.some(([name]) => name !== slider?.[0])) return false
  return goals.every(([name, wanted]) => typeof wanted === 'string'
    // A lamp can also have to be as bright as another one.
    ? kinds(name).length > 0 && (WORDS.includes(wanted) || kinds(wanted).length > 0)
    : name === slider?.[0] || name === probe?.[0] ||
      kinds(name).some((kind) => kind === 'counter' || METERS.includes(kind)))
}

/** Whether a goal does not hold yet and some state fulfils it. */
export const reachable = (f: Drawn, goal: Goal) => !made(f, goal) && !!wayTo(f, goal)
