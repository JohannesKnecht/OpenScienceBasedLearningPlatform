import { z } from 'zod'
import type {
  Assessment, AssessmentItem, CourseProblem, Figure, Lesson, Question,
} from '../runtime/model'
import type { Flashcard } from './flashcardEngine'
import { kindsOf } from '../runtime/kinds.ts'
import {
  circuitShape, effort, goal, keepsControls, MOST_EFFORT, reachable, validCircuit, validGoal, whole,
} from './circuitData.ts'
import { formula } from './figure.ts'
import { allOff, astray, axesOf, boxesOf, reached, surprises, switched } from './questions.ts'

// Only called on a size-limited JSON response. Reject oversized containers
// before validating every child or building any interactive illustration.
function bounded(input: unknown, depth = 0): void {
  if (depth > 16) throw Error()
  if (typeof input === 'string') {
    if (input.length > 4096 ||
        /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u202a-\u202e\u2066-\u2069\ud800-\udfff\ufffd]/u.test(input) ||
        /https?:\/\/|javascript:|<\/?(?:script|iframe|img|object|svg|embed|audio|video)\b/i.test(input))
      throw Error()
  } else if (Array.isArray(input)) {
    if (input.length > 64) throw Error()
    for (const child of input) bounded(child, depth + 1)
  } else if (input && typeof input === 'object') {
    if (Object.getPrototypeOf(input) !== Object.prototype || Object.keys(input).length > 64) throw Error()
    for (const [key, child] of Object.entries(input)) {
      if (key in Object.prototype || key === 'prototype' || key.length > 170) throw Error()
      bounded(key)
      bounded(child, depth + 1)
    }
  }
}

const id = z.string().regex(/^[a-z0-9][a-z0-9_-]{0,79}$/).refine(v => !(v in Object.prototype) && v !== 'module')
const nonblank = (max: number) => z.string().max(max).refine(s => !!s.trim())
const text = nonblank(4096)
const label = nonblank(170)
const caption = z.string().max(80)
const pair = z.tuple([text, text])
const list = <T extends z.ZodType>(item: T, max: number, min = 1) => z.array(item).min(min).max(max)
const unique = (values: string[]) => new Set(values).size === values.length
const n = z.number().min(-100_000).max(100_000)
const positive = z.number().min(0.0001).max(100_000)
const count = z.int().min(1).max(16)
const mark = list(label, 24).optional()
const unit = caption.optional()
const coordinates = z.tuple([n, n])
const edge = z.union([z.tuple([label, label]), z.tuple([label, label, caption])])
const points = list(z.tuple([n, caption]), 24, 0).optional()
const span = (start: number, end: number) => end - start >= 0.0001
const axis = z.tuple([caption, n, n]).refine(([, lo, hi]) => span(lo, hi))
const variable = z.string().regex(/^[a-z]$/)
const slider = z.union([
  z.tuple([variable, n, n, positive]), z.tuple([variable, n, n, positive, n]),
]).refine(([, lo, hi, step, start = lo]) =>
  span(lo, hi) && (hi - lo) / step <= 10000 && lo <= start && start <= hi)
const expression = nonblank(80).refine(source => {
  // Parse with the same limited arithmetic grammar as the figure component.
  if (source.length > 80 || !/^[\da-z.()+*/^ −–·×-]+$/.test(source)) return false
  if (source.match(/[a-z]+/g)?.some(name => name in Object.prototype)) return false
  try {
    formula(source)
    return true
  } catch {
    return false
  }
})

// The fields of a figure that change after the answer.
const after = z.record(z.string().max(12), z.unknown()).optional()
const shape = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('cells'), mark, after, rows: list(z.tuple([caption, list(caption, 20)]), 10),
    below: list(caption, 20).optional(),
  }),
  z.strictObject({ kind: z.literal('lines'), mark, after, lines: list(label, 24) }),
  z.strictObject({ kind: z.literal('bars'), mark, after, unit, bars: list(z.tuple([label, n]), 16) }),
  z.strictObject({
    kind: z.literal('graph'), mark, after, edges: list(edge, 12),
    nodes: list(label, 16).optional(), arrows: z.boolean().optional(),
  }),
  z.strictObject({
    kind: z.literal('grid'), mark, after, rows: count, columns: count,
    fill: list(z.tuple([label, z.int().min(1).max(256)]), 16).optional(),
  }).refine(f => (f.fill ?? []).reduce((sum, [, size]) => sum + size, 0) <= f.rows * f.columns),
  z.strictObject({
    kind: z.literal('line'), mark, after, unit, from: n, to: n, points,
    step: positive.optional(), divisions: count.optional(),
    ranges: list(z.tuple([n, n, caption]), 16, 0).optional(),
  }).refine(f => span(f.from, f.to) &&
    (!f.step || ((f.to - f.from) / f.step) * (f.divisions ?? 1) <= 256)),
  z.strictObject({
    kind: z.literal('time'), mark, after, unit, from: n.optional(), to: n,
    rows: list(z.tuple([label, list(coordinates, 24, 0)]), 12),
  }).refine(f => span(f.from ?? 0, f.to) && f.rows.every(([, spans]) =>
    spans.every(([lo, hi]) => (f.from ?? 0) <= lo && lo < hi && hi <= f.to))),
  z.strictObject({
    kind: z.literal('wave'), mark, after, unit, from: n.optional(), to: n, points,
    rows: list(z.tuple([label, list(coordinates, 24)]), 12),
    levels: list(caption, 16).optional(), slope: z.boolean().optional(),
  }).refine(f => span(f.from ?? 0, f.to) && f.rows.every(([, changes]) =>
    changes.every(([at]) => (f.from ?? 0) <= at && at <= f.to))),
  z.strictObject({
    kind: z.literal('plot'), mark, after, x: axis, y: axis, slider: slider.optional(),
    curves: list(z.tuple([expression, caption]), 8, 0).optional(),
    points: list(z.tuple([n, n, caption]), 32, 0).optional(),
  }).refine(f => !!(f.curves?.length || f.points?.length)),
  z.strictObject({
    kind: z.literal('draw'), mark, after, points: z.record(nonblank(32), coordinates),
    lines: list(edge, 32).optional(), arrows: list(edge, 16).optional(),
    circles: list(z.tuple([label, positive]), 12).optional(),
    angles: list(z.tuple([label, label, label, caption]), 16).optional(),
  }).refine(f => {
    const has = (key: string) => Object.hasOwn(f.points, key)
    const size = Object.keys(f.points).length
    return size > 0 && size <= 40 &&
      [...(f.lines ?? []), ...(f.arrows ?? [])].every(([a, b]) => has(a) && has(b)) &&
      (f.circles ?? []).every(([a]) => has(a)) &&
      (f.angles ?? []).every(([a, b, c]) => has(a) && has(b) && has(c))
  }),
  // The solution view explores every switch setting, so cap the state space.
  z.strictObject({
    kind: z.literal('switches'), mark, after, unit, boxes: list(z.tuple([label, n]), 8),
    total: caption.optional(), levels: list(caption, 16).optional(), rule: expression.optional(),
  }).refine(f => {
    // A rule names the boxes a to d. From e on a letter would have another meaning.
    if (f.rule === undefined) return true
    if (f.boxes.length > 4) return false
    return states(f).map(on => switched(f, on)).every(value =>
      Number.isFinite(value) && (!f.levels || f.levels[value] !== undefined))
  }),
  z.strictObject({ ...circuitShape, after }).refine(validCircuit),
])
const states = (f: Figure) =>
  Array.from({ length: 2 ** allOff(f).length }, (_, state) => allOff(f).map((_, i) => !!(state & (1 << i))))

// What changes after the answer has to give a whole figure of the same kind again.
const figure: z.ZodType<Figure> = shape.refine(f => {
  const { after, ...now } = f
  if (!after) return true
  if (['kind', 'after', 'secret'].some(key => Object.hasOwn(after, key))) return false
  const later = shape.safeParse({ ...now, ...after })
  return later.success && keepsControls(f, later.data) && Object.entries(after).some(([key, value]) =>
      JSON.stringify(value) !== JSON.stringify((now as Record<string, unknown>)[key]))
})

const fill = z.strictObject({
  head: list(caption, 12).optional(),
  rows: list(list(z.union([label, list(nonblank(20), 16)]), 12), 16),
}).refine(({ head, rows }) =>
  rows.every(row => row.length === (head ?? rows[0]!).length) && rows.some(row => row.some(Array.isArray)))
const tiles = list(label, 16, 2)
const spot = z.union([n, list(n, 2)])
const question = {
  figure: figure.optional(),
  answers: list(nonblank(120), 32).optional(), literal: z.boolean().optional(),
  choices: list(pair, 10, 2).optional(), pairs: list(pair, 10, 2).optional(),
  build: tiles.optional(), order: tiles.optional(),
  also: list(tiles, 12).optional(), as: z.enum(['math', 'code', 'lines', 'row']).optional(),
  spare: list(pair, 8).optional(), fill: fill.optional(),
  tap: z.union([label, list(label, 16)]).optional(), switch: n.optional(),
  from: list(label, 16, 2).optional(), make: goal.optional(),
  place: z.strictObject({ at: spot, snap: spot, near: spot.optional() }).optional(),
  replies: list(z.union([pair, z.tuple([text, text, text])]), 16).optional(),
}
// Never invoke a renderer from a schema refinement. Nested range checks
// may have reported an issue while the outer checks are still running.
function tapTargets(f: Figure): string[] {
  switch (f.kind) {
    case 'cells': return f.rows.flatMap(([label, cells]) => [label, ...cells])
    case 'lines': return f.lines.map((_, i) => String(i + 1))
    case 'bars': return f.bars.map(([name]) => name)
    case 'time': return f.rows.map(([name]) => name)
    case 'graph': return [...(f.nodes ?? []), ...f.edges.flatMap(([a, b]) => [a, b])]
    case 'line': return [...(f.points ?? []).map(([, name]) => name), ...(f.ranges ?? []).map(([, , name]) => name)]
    case 'plot': return (f.points ?? []).map(([, , name]) => name)
    case 'wave': return [...f.rows.map(([name]) => name), ...(f.points ?? []).map(([, name]) => name)]
    case 'draw': return Object.keys(f.points).filter(name => !name.startsWith('_'))
    case 'switches': return f.boxes.map(([name]) => name)
    case 'grid': return (f.fill ?? []).map(([name]) => name)
    case 'circuit': return [...f.parts.map(([, name]) => name), ...(f.points ?? []).map(([, name]) => name)]
    default: return []
  }
}

// The mark starts at the beginning of each axis and moves in steps.
function validPlace(q: Question): boolean {
  const { figure: f, place } = q
  if (!place || (f?.kind !== 'line' && (f?.kind !== 'plot' || f.slider))) return false
  const axes = axesOf(q)
  const each = (value: number | number[]) => typeof value === 'number' ? axes.map(() => value) : value
  const [goals, steps, near] = [[place.at].flat(), each(place.snap), each(place.near ?? 0)]
  if ([goals, steps, near].some(({ length }) => length !== axes.length)) return false
  if (!axes.every(({ from, to }, i) => {
    const [goal, step, room, length] = [goals[i]!, steps[i]!, near[i]!, to - from]
    return length / step >= 4 && length / step <= 100 && from <= goal && goal <= to &&
      whole((goal - from) / step) && room >= 0 && room < length / 6
  })) return false
  // The answer must not stand in the picture already, and the axes stay the same after it.
  const ends = (g: typeof f) => JSON.stringify(g.kind === 'line' ? [g.from, g.to] : [g.x.slice(1), g.y.slice(1)])
  return astray(q, axes.map(({ from }) => from)).some(Boolean) &&
    !(f.points ?? []).some(point => goals.every((goal, i) => Math.abs(Number(point[i]) - goal) <= 1e-9)) &&
    ends({ ...f, ...f.after } as typeof f) === ends(f)
}

function validMake({ figure: f, make = {} }: Question): boolean {
  if (f?.kind === 'circuit') return validGoal(f, make)
  if (f?.kind !== 'plot' || !f.slider) return false
  const [name, from, to, step, start = from] = f.slider
  const [wanted, ...more] = Object.entries(make)
  if (!wanted || more.length || wanted[0] !== name || typeof wanted[1] === 'string') return false
  const [low = 0, high = low] = [wanted[1]].flat()
  // The slider only stops at its steps, so one of them has to lie within the limits.
  const first = from + Math.max(0, Math.ceil((low - from) / step - 1e-6)) * step
  return first <= Math.min(high, to) + 1e-9 &&
    (start < low - 1e-9 || start > high + 1e-9)
}

function validQuestion(q: Question): boolean {
  if (kindsOf(q).length !== 1) return false
  if (q.literal !== undefined && !q.answers) return false
  if (q.spare && !q.build && !q.order) return false
  if (q.as && !q.build) return false
  if (q.also) {
    if (!q.build || q.as === 'row') return false
    const sorted = [...q.build].sort()
    if (q.also.some(way => way.length !== sorted.length ||
      [...way].sort().some((part, i) => part !== sorted[i]))) return false
  }
  if (q.choices && !unique(q.choices.map(([a]) => a))) return false
  if (q.pairs && (!unique(q.pairs.map(([a]) => a)) || !unique(q.pairs.map(([, b]) => b)))) return false
  if (q.from && (!unique(q.from) || (!q.tap && !q.fill))) return false
  if (q.from && q.fill && !boxesOf(q).every(right => right.some(answer => q.from!.includes(answer)))) return false
  if (q.tap) {
    if (!q.figure) return false
    const targets = [q.tap].flat()
    const parts = tapTargets(q.figure)
    if (q.from && !(q.from.length > targets.length && q.from.every(name => parts.includes(name)) &&
        targets.every(target => q.from!.includes(target)))) return false
    return unique(targets) && targets.every(target => parts.includes(target))
  }
  if (q.place) return validPlace(q)
  if (q.make) return validMake(q)
  if (q.switch !== undefined) {
    const f = q.figure
    if (f?.kind === 'grid')
      return !f.fill && Number.isInteger(q.switch) && q.switch >= 1 && q.switch <= f.rows * f.columns
    if (f?.kind !== 'switches' || f.boxes.length > 8) return false
    if (f.rule !== undefined) {
      const [off, ...on] = states(f)
      return !reached(q, off!) && on.some(state => reached(q, state))
    }
    const values: number[] = []
    for (const [, value] of f.boxes) values.push(value, ...values.map(v => v + value))
    return values.some(value => Math.abs(value - q.switch!) <= 1e-9)
  }
  return true
}

const screen = z.strictObject({
  text, ask: text.optional(), why: text.optional(), ...question,
}).refine(s => s.ask ? !!(s.why || s.choices) && validQuestion(s)
  : Object.keys(s).every(key => key === 'text' || key === 'figure') && !surprises(s))
const prompt = { prompt: text, explanation: text }
const test = z.union([
  z.strictObject({ ...prompt, ...question }).refine(validQuestion),
  z.strictObject({ ...prompt, options: list(text, 10, 2), correctAnswer: text })
    .refine(q => unique(q.options) && q.options.includes(q.correctAnswer)),
])
type Test = z.infer<typeof test>
const tutorial = z.strictObject({
  primer: text.optional(), insight: text, prompt: text, steps: list(pair, 16), check: text,
})
const wrong = list(text, 12)
const card = z.union([pair, z.tuple([text, text, wrong]), z.tuple([text, text, wrong.nullable(), figure])])
const example = z.strictObject({
  prompt: text, steps: list(text, 24),
  trace: list(z.strictObject({ instruction: text, label: text, result: text, alternative: text })
    .refine(frame => frame.result !== frame.alternative), 24).optional(),
}).refine(e => !e.trace || e.trace.length === e.steps.length)
const classic = z.strictObject({
  definitions: list(z.strictObject({
    term: text, meaning: text, question: text.optional(), answer: text.optional(), wrong: wrong.optional(),
  }).refine(d => !d.answer || !!d.question), 24, 0),
  example: example.optional(), practice: list(test, 12, 2), minCorrect: z.int().min(2).max(12),
  application: test.optional(), diagnostic: test.optional(), review: test.optional(),
}).refine(c => c.minCorrect <= c.practice.length && unique(c.practice.map(q => q.prompt.trim().replace(/\s+/g, ' ').toLowerCase())))
const words = z.strictObject({
  text: list(text, 24), check: test, reviews: list(test, 16).optional(),
  cards: list(card, 40, 0), screens: list(screen, 24).optional(),
  can: text.optional(), words: z.record(label, text).refine(v => Object.keys(v).length <= 50).optional(),
  tutorial: tutorial.optional(), classic: classic.optional(),
})
const detail = z.strictObject({ schemaVersion: z.literal(1), course: id, id, de: words.optional(), en: words })
  .refine(({ en, de }) => !de || (en.cards.length === de.cards.length &&
    en.screens?.length === de.screens?.length &&
    en.classic?.practice.length === de.classic?.practice.length &&
    en.classic?.minCorrect === de.classic?.minCorrect))

// To find a way to a goal the app visits the states of a circuit one by one. This search only starts
// when every bound holds. One language may ask for as much of it as four of the largest circuits.
function solvable({ screens = [], check, reviews = [], classic }: z.infer<typeof words>) {
  const { practice = [], application, diagnostic, review } = classic ?? {}
  const tests = [check, ...reviews, ...practice, application, diagnostic, review]
  const asked: Question[] = [...screens, ...tests.flatMap(q => q && !('options' in q) ? q : [])]
  const circuits = asked.flatMap(({ figure, make }) =>
    figure?.kind === 'circuit' && make ? [{ figure, make }] : [])
  return circuits.reduce((sum, { figure }) => sum + effort(figure), 0) <= 4 * MOST_EFFORT &&
    circuits.every(({ figure, make }) => reachable(figure, make))
}

export function parseLesson(input: unknown) {
  bounded(input)
  const lesson = detail.parse(input)
  if (!solvable(lesson.en) || (lesson.de && !solvable(lesson.de))) throw Error()
  return lesson
}

function asItem(test: Test, skillId: string, id: string): AssessmentItem {
  const { prompt, explanation } = test
  const base = { id, skillId, prompt, explanation }
  if ('options' in test)
    return { ...base, type: 'multiple-choice', options: test.options, correctAnswer: test.correctAnswer }
  if (test.answers && !test.literal && !test.figure && !test.replies)
    return { ...base, type: 'text', placeholder: '', acceptedAnswers: test.answers }
  return { ...base, type: 'problem', question: test }
}

function asProblem(test: Test): CourseProblem {
  const { prompt: task, explanation: solution } = test
  if ('options' in test) {
    const order = [test.correctAnswer, ...test.options.filter(option => option !== test.correctAnswer)]
    return { task, solution, choices: order.map(option => [option, solution]) }
  }
  const { prompt: _prompt, explanation: _explanation, ...question } = test
  return { ...question, task, solution }
}

export function installLesson(
  { row, check, cards }: { row: Lesson; check: Assessment; cards: Flashcard[] },
  page: z.infer<typeof words>,
) {
  const { classic, tutorial, reviews } = page
  row.screens = page.screens
  row.tutorial = tutorial
  row.can = page.can
  row.words = page.words
  row.sections = [{ id: row.id, title: row.title, body: page.text }]
  row.definitions = classic?.definitions ?? []
  row.workedExamples = classic?.example ? [{ id: row.id, ...classic.example }] : []
  const bank = [...(reviews ?? [classic?.review ?? page.check])]
  for (const extra of [classic?.review, classic?.application]) {
    if (extra && !bank.some(q => q.prompt === extra.prompt)) bank.push(extra)
  }
  row.reviews = bank.map(asProblem)
  check.items = classic
    ? classic.practice.map((test, i) => asItem(test, row.id, row.id + ':practice:' + (i + 1)))
    : [asItem(page.check, row.id, row.id)]
  check.passRule.minCorrect = classic?.minCorrect ?? 1
  if (classic?.application) check.application = asItem(classic.application, row.id, row.id + ':application')
  if (classic?.diagnostic) check.diagnostic = asItem(classic.diagnostic, row.id, row.id + ':diagnostic')
  page.cards.forEach(([front, back, wrong, figure], i) =>
    Object.assign(cards[i]!, { front, back, wrong: wrong ?? undefined, figure }))
}
