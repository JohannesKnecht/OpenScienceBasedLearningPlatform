import { kindsOf, type Kind } from '../runtime/kinds.ts'
import type { Figure, Question } from '../runtime/model'
import { acceptsAnswer } from './answers.ts'
import { made, moves, startOf, wayTo, type Setting } from './circuit.ts'
import { formula, show } from './figure.ts'

export const kindOf = (question: Question): Kind | undefined => kindsOf(question)[0]

export const surprises = ({ figure }: { figure?: Figure }) =>
  !!figure && (!!figure.after || (figure.kind === 'circuit' && !!figure.secret))

type Drawn<K> = Extract<Figure, { kind: K }>
const each = <T>(value: T | T[]): T[] => (Array.isArray(value) ? value : [value])
const squeezed = (text: string) => text.replace(/[\s`$]/g, '')
const same = (a: number, b: number, room = 0) => Math.abs(a - b) <= room + 1e-9

export function firstLines(way = '', count = 1) {
  const [plain = ''] = way.split(/^(?:```|\|)/m)
  const lines = plain.split('\n').filter((line) => line.trim())
  return (plain === way ? lines.slice(0, -1) : lines).slice(0, count).join('\n')
}

export function replyTo(question: Question, given: string) {
  const typed = !!(question.answers ?? question.fill)
  return question.replies?.find(([mistake]) =>
    typed
      ? acceptsAnswer({ answers: [mistake], literal: question.literal }, given)
      : squeezed(mistake) === squeezed(given),
  )?.[1]
}

export function keyboard(answers: string[]) {
  const signs = /^[+−-]|\d ?[-−/^=:%]|[<>=]/
  if (answers.some((answer) => signs.test(answer))) return 'text'
  if (answers.some((answer) => /^\d+[.,]\d+$/.test(answer))) return 'decimal'
  return answers.some((answer) => /^\d+$/.test(answer)) ? 'numeric' : 'text'
}

export const itemsOf = (question: Question) => [
  ...(question.build ?? question.order ?? []),
  ...(question.spare ?? []).map(([item]) => item),
]

export function fitting(question: Question, placed: string[]) {
  const alternatives = question.as === 'row' ? [] : (question.also ?? [])
  const ways = [question.build ?? question.order ?? [], ...alternatives]
  const fits = ways.map((way) => {
    const at = placed.findIndex((item, i) => item !== way[i])
    return at < 0 ? placed.length : at
  })
  const done = ways.some((way, i) => way.length === placed.length && fits[i] === way.length)
  return { fits: Math.max(...fits), done }
}

export const boxesOf = (question: Question) =>
  (question.fill?.rows ?? []).flat().filter((cell): cell is string[] => Array.isArray(cell))

export function switched(figure: Figure, on: boolean[]) {
  if (figure.kind !== 'switches') return on.filter(Boolean).length
  const values = figure.boxes.map(([, value], i) => (on[i] ? value : 0))
  if (!figure.rule) return values.reduce((sum, value) => sum + value, 0)
  const names = values.map((value, i) => [String.fromCharCode(97 + i), value] as const)
  return formula(figure.rule)(Object.fromEntries(names))
}
export const reached = (question: Question, on: boolean[]) =>
  same(switched(question.figure!, on), question.switch!)

export function result(figure: Figure, on: boolean[]) {
  const value = switched(figure, on)
  const { levels, unit } = figure as Partial<Drawn<'switches'>>
  return levels?.[value] ?? show(value) + (unit ? ' ' + unit : '')
}

export function allOff(figure: Figure): boolean[] {
  const { rows, columns } = figure as Drawn<'grid'>
  const count = figure.kind === 'switches' ? figure.boxes.length : rows * columns
  return Array.from({ length: count }, () => false)
}

export function rightState(question: Question): boolean[] {
  const off = allOff(question.figure!)
  if (question.figure!.kind === 'grid') return off.map((_, i) => i < question.switch!)
  for (let state = 0; state < 2 ** off.length; state++) {
    const on = off.map((_, i) => !!(state & (1 << i)))
    if (reached(question, on)) return on
  }
  return off
}

export function axesOf(question: Question) {
  const figure = question.figure as Drawn<'line'> | Drawn<'plot'>
  const steps = each(question.place!.snap)
  const axis = (name: string, from: number, to: number, i: number) => {
    return { name, from, to, step: steps[i] ?? steps[0]! }
  }
  if (figure.kind === 'line') return [axis(figure.unit ?? '', figure.from, figure.to, 0)]
  return [figure.x, figure.y].map(([name, from, to], i) => axis(name, from, to, i))
}

export const snapped = (question: Question, at: number[]) =>
  axesOf(question).map(({ from, to, step }, i) => {
    const last = Math.floor((to - from) / step + 1e-9)
    const steps = Math.min(last, Math.max(0, Math.round((at[i]! - from) / step)))
    return Number((from + steps * step).toFixed(9))
  })

export function astray(question: Question, at: number[]) {
  const near = each(question.place!.near ?? 0)
  return each(question.place!.at).map((goal, i) =>
    same(at[i]!, goal, near[i] ?? near[0]!) ? 0 : Math.sign(at[i]! - goal),
  )
}

export function fits(question: Question, setting: Setting) {
  const { figure, make = {} } = question
  if (figure?.kind === 'circuit') return made(figure, make, setting)
  const [low, high] = each(Object.values(make)[0] as number | [number, number])
  const value = setting.slider ?? NaN
  return value >= low! - 1e-9 && value <= (high ?? low)! + 1e-9
}

export function solution({ figure, make = {} }: Question): Setting {
  if (figure?.kind === 'circuit') return wayTo(figure, make) ?? {}
  const [low, high] = each(Object.values(make)[0] as number | [number, number])
  const [, from = 0, , step = 1] = (figure as Drawn<'plot'>).slider ?? []
  const middle = (low! + (high ?? low)!) / 2
  return { slider: Number((from + Math.round((middle - from) / step) * step).toFixed(9)) }
}

export const patience = (question: Question) =>
  2 * (question.figure?.kind === 'circuit' ? moves(question.figure, solution(question)) : 1) + 3

const sliderAt = ({ figure }: Question) => {
  if (figure?.kind === 'circuit') return startOf(figure)
  const [, from = 0, , , start = from] = (figure?.kind === 'plot' && figure.slider) || []
  return start
}

// A key moves a slider by one step only. So steps in the same direction count as one attempt.
export function attempts(question: Question, { slider }: Setting = {}) {
  let [count, value, way] = [0, slider ?? sliderAt(question), 0]
  return ({ slider = value }: Setting) => {
    const turn = Math.sign(slider - value)
    if (!turn || turn !== way) count++
    ;[value, way] = [slider, turn]
    return count
  }
}
