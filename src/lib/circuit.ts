import type { Circuit, Goal, Part, Place, Quantity } from '../runtime/model'

export const USUAL: Record<string, number> = {
  battery: 9,
  swing: 9,
  lamp: 10,
  resistor: 10,
  motor: 10,
  heater: 10,
  buzzer: 10,
  led: 2,
  diode: 0.7,
  fuse: 2,
  capacitor: 0.1,
  coil: 10,
}
export const SOURCES = ['battery', 'swing']

const USERS = ['lamp', 'motor', 'heater', 'buzzer']
export const WORKS = [...USERS, 'led']

export const ONE_WAY = ['led', 'diode']
const OPEN = ['voltmeter', 'gap', 'insulator']

const FREE = ['switch', 'ammeter', 'counter', 'fuse', 'conductor']

const [WIRE, INNER, BARRIER] = [1e-10, 1e-6, 0.5]

const [GLOW, TOO_MUCH] = [0.02, 0.06]

export const [DARK, BRIGHT] = [0.08, 0.8]

export interface Setting {

  closed?: readonly string[]

  slider?: number

  put?: number

  tips?: readonly [string, string]

  broken?: readonly string[]
}

export interface Trail {
  volts: number
  amps: number
  turn: number
}

export type Memory = Record<number, Trail>
export interface Moment {
  memory: Memory

  step: number

  smooth?: boolean
}

export interface Piece {
  part?: number
  from: Place
  to: Place
  amps: number
}
export interface Working {
  pieces: Piece[]

  volts: Map<string, number>

  loose: Set<string>

  parts: { volts: number; amps: number; level: number }[]

  short: boolean
  broken: string[]
}

export interface Full {
  volts: number
  amps: number
}

export const at = (place: Place) => place.join()
const between = (a: number, b: number, c: number) => Math.min(a, c) < b && b < Math.max(a, c)
export const inside = ([x, y]: Place, a: Place, b: Place) =>
  (x === a[0] && x === b[0] && between(a[1], y, b[1])) ||
  (y === a[1] && y === b[1] && between(a[0], x, b[0]))

export function wiresOf({ parts, wires = [], points = [] }: Circuit): [Place, Place][] {
  const ends = [
    ...parts.flatMap(([, , a, b]) => [a, b]),
    ...wires.flat(),
    ...points.map(([p]) => p),
  ]
  const seen = new Set<string>()
  return wires.flatMap((way) =>
    way.slice(1).flatMap((b, i) => {
      const a = way[i]!
      const far = (p: Place) => Math.abs(p[0] - a[0]) + Math.abs(p[1] - a[1])
      const on = ends.filter((place) => inside(place, a, b)).sort((p, q) => far(p) - far(q))
      const stops = [a, ...on, b].filter((place, k, all) => !k || at(place) !== at(all[k - 1]!))
      return stops.slice(1).flatMap((end, k): [Place, Place][] => {
        const [start, name] = [stops[k]!, [at(stops[k]!), at(end)].sort().join(' ')]
        return seen.has(name) ? [] : (seen.add(name), [[start, end]])
      })
    }),
  )
}

const POWERS: Record<string, number> = { M: 1e6, k: 1e3, '': 1, m: 1e-3, µ: 1e-6, n: 1e-9 }

// A number, a prefix and a unit. The lesson check accepts a size only if this expression reads it.
export const QUANTITY = /^(-?\d+(?:\.\d+)?)? ?([Mkmµn]?)([ΩVAFH]|Hz)$/

export function sizeIn(quantity: Quantity) {
  if (typeof quantity === 'number') return { number: quantity, scale: 1 }
  const [, number = '1', power = ''] = QUANTITY.exec(quantity) ?? []
  return { number: Number(number), scale: POWERS[power]! }
}

export function startOf({ parts, slider }: Circuit) {
  if (!slider) return 0
  const [kind = '', , , , quantity] = parts.find(([, name]) => name === slider[0]) ?? []
  return slider[4] ?? sizeIn(quantity ?? USUAL[kind] ?? slider[1]).number
}
export function valueOf(circuit: Circuit, i: number, slider = startOf(circuit)) {
  const [kind, name, , , quantity] = circuit.parts[i]!
  const { number, scale } = sizeIn(quantity ?? USUAL[kind] ?? 0)
  return (name && name === circuit.slider?.[0] ? slider : number) * scale
}

export function pushOf(circuit: Circuit, i: number, slider?: number) {
  const [kind, , , , quantity] = circuit.parts[i]!
  const value = valueOf(circuit, i, slider)
  const swings = String(quantity).endsWith('Hz')
  if (kind === 'battery') return { volts: value, hertz: 0 }
  return swings ? { volts: USUAL.swing!, hertz: value } : { volts: value, hertz: 0.5 }
}

export function equipped(circuit: Circuit, put = 0): Circuit {
  const [place, things] = circuit.swap ?? []
  const [, kind, value] = things?.[put] ?? []
  if (!kind) return circuit
  const change = (part: Part): Part =>
    part[1] === place ? [kind, part[1], part[2], part[3], value] : part
  return { ...circuit, parts: circuit.parts.map(change) }
}

interface Way {
  from: number
  to: number
  ohms: number

  push: number
  open: boolean
}

function balance(count: number, ways: Way[]) {
  const size = count + ways.length
  const rows = Array.from({ length: size }, () => new Float64Array(size + 1))
  const group = Array.from({ length: count }, (_, i) => i)
  const root = (i: number): number => (group[i] === i ? i : (group[i] = root(group[i]!)))
  ways.forEach(({ from, to, ohms, push, open }, k) => {
    const row = rows[count + k]!
    rows[from]![count + k]! += 1
    rows[to]![count + k]! -= 1
    if (open) {
      row[count + k] = 1
      return
    }
    row[from]! += 1
    row[to]! -= 1
    row[count + k] = -ohms
    row[size] = -push

    const [a, b] = [root(from), root(to)].sort((x, y) => x - y)
    group[b!] = a!
  })

  for (let i = 0; i < count; i++)
    if (root(i) === i) {
      rows[i]!.fill(0)
      rows[i]![i] = 1
    }
  for (let i = 0; i < size; i++) {
    let best = i
    for (let k = i + 1; k < size; k++)
      if (Math.abs(rows[k]![i]!) > Math.abs(rows[best]![i]!)) best = k
    ;[rows[i], rows[best]] = [rows[best]!, rows[i]!]
    const row = rows[i]!
    for (let k = 0; k < size; k++) {
      const share = k === i ? 0 : rows[k]![i]! / row[i]!
      if (share) for (let c = i; c <= size; c++) rows[k]![c]! -= share * row[c]!
    }
  }
  const result = rows.map((row, i) => row[size]! / row[i]!)
  return {
    volts: result.slice(0, count),
    amps: result.slice(count),
    group: group.map((_, i) => root(i)),
  }
}

function solve(circuit: Circuit, setting: Setting, moment?: Moment) {
  const { parts } = circuit
  const { closed = circuit.closed ?? [], slider, broken = [] } = setting
  const wires = wiresOf(circuit)

  const first = parts.find(([kind]) => SOURCES.includes(kind))
  const places = new Map<string, number>()
  const number = (place: Place) => {
    if (!places.has(at(place))) places.set(at(place), places.size)
    return places.get(at(place))!
  }
  if (first) number(first[2])
  const ways = parts.map(([kind, name, a, b], i): Way => {
    const value = valueOf(circuit, i, slider)
    const way = {
      from: number(a),
      to: number(b),
      ohms: Math.max(value, WIRE),
      push: 0,
      open: false,
    }
    if (OPEN.includes(kind) || broken.includes(name)) return { ...way, open: true }
    if (kind === 'switch') return { ...way, ohms: WIRE, open: !closed.includes(name) }
    if (FREE.includes(kind)) return { ...way, ohms: WIRE }
    if (ONE_WAY.includes(kind)) return { ...way, ohms: BARRIER, push: -value }
    const { volts, amps, turn } = moment?.memory[i] ?? { volts: 0, amps: 0, turn: 0.25 }
    if (SOURCES.includes(kind)) {
      const push = pushOf(circuit, i, slider).volts
      const swing = kind === 'swing' ? Math.sin(2 * Math.PI * turn) : 1
      return { ...way, ohms: INNER, push: push * swing }
    }

    const { step = 0, smooth } = moment ?? {}
    if (kind === 'capacitor') {
      const ohms = step / value / (smooth ? 2 : 1)
      return moment
        ? { ...way, ohms, push: -volts - (smooth ? ohms * amps : 0) }
        : { ...way, open: true }
    }
    if (kind === 'coil') {
      const ohms = (value / step) * (smooth ? 2 : 1)
      return moment
        ? { ...way, ohms, push: ohms * amps + (smooth ? volts : 0) }
        : { ...way, ohms: WIRE }
    }
    return way
  })
  const link = ([a, b]: [Place, Place]): Way => {
    return { from: number(a), to: number(b), ohms: WIRE, push: 0, open: false }
  }
  ways.push(...wires.map(link))
  let state = balance(places.size, ways)
  const across = (i: number) => {
    const { from, to } = ways[i]!
    return state.group[from] === state.group[to] ? state.volts[from]! - state.volts[to]! : 0
  }
  const gone = new Set<number>()
  const breaks = (i: number) => {
    const limit = parts[i]![0] === 'fuse' ? valueOf(circuit, i, slider) : TOO_MUCH
    return ['fuse', 'led'].includes(parts[i]![0]) && Math.abs(state.amps[i]!) > limit
  }

  for (let turn = 0; turn < 60; turn++) {
    const turning = parts.findIndex(([kind, name], i) => {
      if (!ONE_WAY.includes(kind) || gone.has(i) || broken.includes(name)) return false
      return ways[i]!.open ? across(i) > -ways[i]!.push + 1e-9 : state.amps[i]! < -1e-12
    })
    const next = turning < 0 ? parts.findIndex((_, i) => !gone.has(i) && breaks(i)) : turning
    if (next < 0) break
    if (turning < 0) gone.add(next)
    ways[next]!.open = !ways[next]!.open
    state = balance(places.size, ways)
  }
  return { ...state, places, wires, across, broken: [...gone].map((i) => parts[i]![1]) }
}

export function measure(circuit: Circuit & { after?: object }): Full {
  const later: Circuit = { ...circuit, ...circuit.after }
  const all = [circuit, ...(circuit.after ? [later] : [])].flatMap((state) =>
    (state.swap?.[1] ?? [0]).map((_, put) => equipped(state, put)),
  )
  const volts = all.flatMap((state) => {
    const { parts, slider = [], closed } = state
    const source = parts.some(([kind, name]) => SOURCES.includes(kind) && name === slider[0])
    const most = source ? Math.max(slider[1]!, slider[2]!) : undefined
    const bare = {
      ...state,
      parts: parts.map(([kind, ...rest]): Part => [WORKS.includes(kind) ? 'gap' : kind, ...rest]),
    }
    const switches = parts.flatMap(([kind, name]) => (kind === 'switch' ? [name] : []))
    const heights = [closed ?? [], switches].map((closed) => {
      const { volts, group } = solve(bare, { closed, slider: most })
      const inGroup = (i: number) => volts.filter((_, k) => group[k] === group[i])
      return Math.max(...volts.map((value, i) => value - Math.min(...inGroup(i))))
    })
    const own = parts.flatMap(([kind], i) =>
      SOURCES.includes(kind) ? [Math.abs(pushOf(state, i, most).volts)] : [],
    )
    return [...heights, ...own]
  })
  const ohms = (kinds: string[]) =>
    all.flatMap((state) =>
      state.parts.flatMap(([kind], i) => (kinds.includes(kind) ? [valueOf(state, i)] : [])),
    )
  const [users, others] = [ohms(USERS), ohms(['resistor'])]
  const highest = Math.max(...volts, 0) || 1
  const least = Math.min(...(users.length ? users : others.length ? others : [USUAL.lamp!]))
  return { volts: highest, amps: highest / Math.max(least, 1e-3) }
}

export function work(
  figure: Circuit,
  setting: Setting = {},
  full = measure(figure),
  moment?: Moment,
): Working {
  const circuit = equipped(figure, setting.put)
  const { parts } = circuit
  const { volts, amps, group, places, wires, across, broken } = solve(circuit, setting, moment)
  const ways = [...parts.map(([, , a, b]) => [a, b] as const), ...wires]
  const pushed = parts.flatMap(([kind, , a]) =>
    SOURCES.includes(kind) || (moment && ['capacitor', 'coil'].includes(kind))
      ? [group[places.get(at(a))!]]
      : [],
  )
  return {
    pieces: ways.map(([from, to], i) => ({
      ...(i < parts.length && { part: i }),
      from,
      to,
      amps: amps[i]!,
    })),
    volts: new Map([...places].map(([place, i]) => [place, volts[i]!])),
    loose: new Set([...places].flatMap(([place, i]) => (pushed.includes(group[i]) ? [] : [place]))),
    parts: parts.map(([kind], i) => {
      const [drop, flow] = [across(i), amps[i]!]
      const power = kind === 'led' ? flow / GLOW : (drop * flow) / (full.volts * full.amps)
      const level = WORKS.includes(kind) ? Math.sqrt(Math.max(power, 0)) : 0
      return { volts: drop, amps: flow, level }
    }),
    short: parts.some(([kind], i) => SOURCES.includes(kind) && Math.abs(amps[i]!) > 1e4),
    broken: [...new Set([...(setting.broken ?? []), ...broken])],
  }
}

export const [RATE, COUNTING] = [2.4, 5]

export const counted = (working: Working, i: number, full: Full) =>
  Math.round((RATE * COUNTING * Math.abs(working.parts[i]!.amps)) / full.amps)

export const works = (working: Working, i: number) => working.parts[i]!.level >= DARK

const digits = (value: number) => Number(value.toPrecision(3))

export function shows(circuit: Circuit, working: Working, i: number) {
  const [kind, , , , unit = 1] = circuit.parts[i]!
  const { amps, volts } = working.parts[i]!
  const { scale } = sizeIn(typeof unit === 'number' ? 1 : unit)
  return digits((kind === 'ammeter' ? amps : volts) / scale)
}

export function probed(circuit: Circuit, working: Working, tips?: Setting['tips']) {
  const [, red, black] = circuit.probe!
  const [high, low] = (tips ?? [red, black]).map((name) => {
    const [place] = circuit.points!.find(([, other]) => other === name)!
    return working.loose.has(at(place)) ? undefined : working.volts.get(at(place))
  })
  return high === undefined || low === undefined ? 0 : digits(high - low)
}

export function made(
  figure: Circuit,
  goal: Goal,
  setting: Setting = {},
  full = measure(figure),
  working = work(figure, setting, full),
) {
  const circuit = equipped(figure, setting.put)
  const find = (name: string) => circuit.parts.findIndex(([, other]) => other === name)
  return Object.entries(goal).every(([name, wanted]) => {
    const i = find(name)
    if (typeof wanted !== 'string') {
      const kind = circuit.parts[i]?.[0] ?? ''
      const value =
        name === circuit.probe?.[0]
          ? probed(circuit, working, setting.tips)
          : kind.endsWith('meter')
            ? shows(circuit, working, i)
            : kind === 'counter'
              ? counted(working, i, full)
              : (setting.slider ?? startOf(circuit))
      const [low, high] = Array.isArray(wanted) ? wanted : [wanted, wanted]
      return value >= low - 1e-9 && value <= high + 1e-9
    }
    const { level } = working.parts[i]!
    const on = works(working, i) && !working.broken.includes(name)
    if (wanted === 'broken') return working.broken.includes(name)
    if (wanted === 'on' || wanted === 'off') return on === (wanted === 'on')
    if (wanted === 'bright') return on && level >= BRIGHT
    if (wanted === 'dim') return on && level < BRIGHT
    return on && Math.abs(level - working.parts[find(wanted)]!.level) < 0.02
  })
}

export function moves(circuit: Circuit, { closed, put, tips, slider }: Setting) {
  const { parts, closed: before = [], probe: [, ...points] = [''] } = circuit
  const turned = parts.filter(
    ([kind, name]) => kind === 'switch' && closed?.includes(name) !== before.includes(name),
  )
  const moved = points.filter((point, i) => tips && point !== tips[i])
  const slid = slider !== undefined && slider !== startOf(circuit)
  return (closed ? turned.length : 0) + moved.length + Number(slid) + Number(!!put)
}

export function settings(circuit: Circuit): Setting[] {
  const { parts, points = [], slider, swap, probe } = circuit
  const [, from = 0, to = 0, step = 1] = slider ?? []
  const [start, count] = [startOf(circuit), Math.round((to - from) / step)]
  const values = Array.from({ length: count + 1 }, (_, i) => Number((from + i * step).toFixed(9)))
  const names = parts.flatMap(([kind, name]) => (kind === 'switch' ? [name] : []))
  const turned = Array.from({ length: 2 ** names.length }, (_, state) =>
    names.filter((_, i) => state & (1 << i)),
  )
  const spots = probe ? points.map(([, name]) => name) : ['']
  const pairs = spots.flatMap((a) => spots.map((b): [string, string] => [a, b]))
  const all = turned.flatMap((closed) =>
    (swap?.[1] ?? [0]).flatMap((_, put) =>
      pairs.flatMap((tips) =>
        (slider ? values : [start]).map((slider) => ({ closed, put, tips, slider })),
      ),
    ),
  )
  const far = (setting: (typeof all)[number]) =>
    moves(circuit, setting) + Math.abs(setting.slider - start) / (1e3 * (Math.abs(to - from) || 1))
  return all
    .map((setting) => ({ setting, far: far(setting) }))
    .sort((a, b) => a.far - b.far)
    .map(({ setting }) => setting)
}

export function wayTo(circuit: Circuit, goal: Goal) {
  const full = measure(circuit)
  const known = new Map<string, Working>()
  // The tips of a meter change nothing in the circuit, so one result serves all their places.
  const result = (setting: Setting) => {
    const state = JSON.stringify([setting.closed, setting.put, setting.slider])
    const working = known.get(state) ?? work(circuit, setting, full)
    known.set(state, working)
    return working
  }
  return settings(circuit).find((one) => made(circuit, goal, one, full, result(one)))
}
