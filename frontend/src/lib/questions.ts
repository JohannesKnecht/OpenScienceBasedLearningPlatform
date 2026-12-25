/**
 * Judge what a learner did with a question and say what helps next. `python/osblp/questions.py` checks every question by the
 * same rules before it reaches this app.
 */
import type { Figure, Question } from '../content/model'
import { acceptsAnswer } from './answers'
import { formula, show } from './figure'

const KINDS = [
  'choices',
  'answers',
  'order',
  'pairs',
  'tap',
  'build',
  'fill',
  'place',
  'switch',
] as const
export type Kind = (typeof KINDS)[number]
export const kindOf = (question: Question): Kind | undefined =>
  KINDS.find((kind) => question[kind] !== undefined)

type Drawn<K> = Extract<Figure, { kind: K }>
const each = <T>(value: T | T[]): T[] => (Array.isArray(value) ? value : [value])
const squeezed = (text: string) => text.replace(/[\s`$]/g, '')
const same = (a: number, b: number, room = 0) => Math.abs(a - b) <= room + 1e-9

/**
 * The first lines of the way to the answer. They help after a miss, one more line each time. The last line holds the answer,
 * so nobody sees it as help. An older text without lines gives nothing.
 */
export function firstLines(way = '', count = 1) {
  const [plain = ''] = way.split(/^(?:```|\|)/m)
  const lines = plain.split('\n').filter((line) => line.trim())
  return (plain === way ? lines.slice(0, -1) : lines).slice(0, count).join('\n')
}

/** What the question says to this mistake, if its author expected it. */
export function replyTo(question: Question, given: string) {
  const typed = !!(question.answers ?? question.fill)
  return question.replies?.find(([mistake]) =>
    typed ? acceptsAnswer({ answers: [mistake] }, given) : squeezed(mistake) === squeezed(given),
  )?.[1]
}

/** Which keyboard a phone opens. Digits are enough if one of the answers is a plain number and none needs a sign. */
export function keyboard(answers: string[]) {
  const signs = /^[+−-]|\d ?[-−/^=:%]|[<>=]/
  if (answers.some((answer) => signs.test(answer))) return 'text'
  if (answers.some((answer) => /^\d+[.,]\d+$/.test(answer))) return 'decimal'
  return answers.some((answer) => /^\d+$/.test(answer)) ? 'numeric' : 'text'
}

/** Whether the answer of a card can be typed without a doubt about its form: a number, a sign or one word. */
export function canType(answer: string) {
  const plain = answer
    .trim()
    .replace(/^\$|\$$/g, '')
    .replace(/\.$/, '')
    .trim()
  return /^(?:[+−-]?\d+(?:[.,/]\d+)?|\p{L}{2,24}|[^\s\\]{1,2})$/u.test(plain) && plain
}

/** The items to sort or the tiles of a line. Those that do not belong come last. */
export const itemsOf = (question: Question) => [
  ...(question.build ?? question.order ?? []),
  ...(question.spare ?? []).map(([item]) => item),
]

/** How many items fit from the start, and whether the line is finished. Several orders can be right. */
export function fitting(question: Question, placed: string[]) {
  const ways = [question.build ?? question.order ?? [], ...(question.also ?? [])]
  const fits = ways.map((way) => {
    const at = placed.findIndex((item, i) => item !== way[i])
    return at < 0 ? placed.length : at
  })
  const done = ways.some((way, i) => way.length === placed.length && fits[i] === way.length)
  return { fits: Math.max(...fits), done }
}

/** A tile of a formula as TeX, such as `(4 + 2)`, `x^2` or `2,5`. */
export function tex(tile: string) {
  const source = tile
    .replace(/[\\{}$%#&]/g, '\\$&')
    .replace(/\*/g, '×')
    .replace(/(\d),(?=\d)/g, '$1{,}')
    .replace(/\^\(([^()]+)\)/g, '^{$1}')
    .replace(/\^(-?\w+)/g, '^{$1}')
    .replace(/sqrt\(([^()]+)\)/g, '\\sqrt{$1}')
  return '$' + source + '$'
}

/** The right answers of the empty boxes of a table, row by row. */
export const boxesOf = (question: Question) =>
  (question.fill?.rows ?? []).flat().filter((cell): cell is string[] => Array.isArray(cell))

/** The result while these boxes are on. A square of a grid counts one. */
export function switched(figure: Figure, on: boolean[]) {
  if (figure.kind !== 'switches') return on.filter(Boolean).length
  const values = figure.boxes.map(([, value], i) => (on[i] ? value : 0))
  if (!figure.rule) return values.reduce((sum, value) => sum + value, 0)
  const names = values.map((value, i) => [String.fromCharCode(97 + i), value] as const)
  return formula(figure.rule)(Object.fromEntries(names))
}
export const reached = (question: Question, on: boolean[]) =>
  same(switched(question.figure!, on), question.switch!)

/** The result as the learner reads it, such as `5 V` or the name of a state. */
export function result(figure: Figure, on: boolean[]) {
  const value = switched(figure, on)
  const { levels, unit } = figure as Partial<Drawn<'switches'>>
  return levels?.[value] ?? show(value) + (unit ? ' ' + unit : '')
}

/** All boxes of a figure while nothing is on. */
export function allOff(figure: Figure): boolean[] {
  const { rows, columns } = figure as Drawn<'grid'>
  const count = figure.kind === 'switches' ? figure.boxes.length : rows * columns
  return Array.from({ length: count }, () => false)
}
/** One state of the boxes that gives the right result. */
export function rightState(question: Question): boolean[] {
  const off = allOff(question.figure!)
  if (question.figure!.kind === 'grid') return off.map((_, i) => i < question.switch!)
  for (let state = 0; state < 2 ** off.length; state++) {
    const on = off.map((_, i) => !!(state & (1 << i)))
    if (reached(question, on)) return on
  }
  return off
}

/** Where values stand on the axes of a number line or a plot, with the steps of the marker. */
export function axesOf(question: Question) {
  const figure = question.figure as Drawn<'line'> | Drawn<'plot'>
  const steps = each(question.place!.snap)
  const axis = (name: string, from: number, to: number, i: number) => {
    return { name, from, to, step: steps[i] ?? steps[0]! }
  }
  if (figure.kind === 'line') return [axis(figure.unit ?? '', figure.from, figure.to, 0)]
  return [figure.x, figure.y].map(([name, from, to], i) => axis(name, from, to, i))
}

/** The nearest place that the marker can take. */
export const snapped = (question: Question, at: number[]) =>
  axesOf(question).map(({ from, to, step }, i) => {
    const value = Math.min(to, Math.max(from, at[i]!))
    return Number((from + Math.round((value - from) / step) * step).toFixed(9))
  })

/** For each axis whether the marker stands too low (-1), right (0) or too high (1). */
export function astray(question: Question, at: number[]) {
  const near = each(question.place!.near ?? 0)
  return each(question.place!.at).map((goal, i) =>
    same(at[i]!, goal, near[i] ?? near[0]!) ? 0 : Math.sign(at[i]! - goal),
  )
}
