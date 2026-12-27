import type { Circuit } from '../runtime/model'
import {
  equipped,
  pushOf,
  work,
  type Full,
  type Memory,
  type Setting,
  type Working,
} from './circuit.ts'

const LIVING = ['swing', 'capacitor', 'coil']

export const lives = ({ parts, swap }: Circuit) =>
  [...parts.map(([kind]) => kind), ...(swap?.[1].map(([, kind]) => kind) ?? [])].some((kind) =>
    LIVING.includes(kind),
  )

export interface Shot {

  time: number
  working: Working
  memory: Memory

  rough: number
}

const [STEP, SMALL] = [1 / 60, 1 / 240]

function keep(circuit: Circuit, working: Working, turns: (i: number) => number): Memory {
  return Object.fromEntries(
    circuit.parts.flatMap(([kind], i) => {
      const { volts, amps } = working.parts[i]!
      return LIVING.includes(kind) ? [[i, { volts, amps, turn: turns(i) }]] : []
    }),
  )
}

export function begin(figure: Circuit, setting: Setting, full: Full): Shot {
  const circuit = equipped(figure, setting.put)
  const working = work(figure, setting, full)
  const swings = circuit.parts.some(([kind]) => kind === 'swing')
  const memory = keep(circuit, working, () => 0)
  circuit.parts.forEach(([, name], i) => {
    const charged = figure.charged?.find(([other]) => other === name)
    if (charged) memory[i] = { volts: charged[1], amps: 0, turn: 0 }
    else if (swings && memory[i]) memory[i] = { volts: 0, amps: 0, turn: 0 }
  })
  return follow(figure, setting, full, { time: 0, working, memory, rough: 2 }, 1e-6)
}

function follow(figure: Circuit, setting: Setting, full: Full, shot: Shot, step: number): Shot {
  const circuit = equipped(figure, setting.put)
  const turns = (i: number) => {
    const { hertz } = pushOf(circuit, i, setting.slider)
    return ((shot.memory[i]?.turn ?? 0) + hertz * step) % 1
  }
  const bent = circuit.parts.some(([kind]) => kind === 'led' || kind === 'diode')
  const memory = Object.fromEntries(
    Object.entries(shot.memory).map(([i, trail]) => [i, { ...trail, turn: turns(Number(i)) }]),
  )
  const smooth = !shot.rough && !bent
  const working = work(figure, setting, full, { memory, step, smooth })
  const changed = working.broken.length > (setting.broken?.length ?? 0)
  return {
    time: shot.time + step,
    working,
    memory: keep(circuit, working, turns),
    rough: changed ? 2 : Math.max(0, shot.rough - 1),
  }
}

export function advance(
  figure: Circuit,
  setting: Setting,
  full: Full,
  shot: Shot,
  seconds: number,
): Shot[] {
  const bent = equipped(figure, setting.put).parts.some(([kind]) => ['led', 'diode'].includes(kind))
  const count = Math.max(1, Math.round(seconds / (bent ? SMALL : STEP)))
  const shots = [shot]
  for (let i = 0; i < count; i++)
    shots.push(follow(figure, setting, full, shots[i]!, seconds / count))
  return shots.slice(1)
}
