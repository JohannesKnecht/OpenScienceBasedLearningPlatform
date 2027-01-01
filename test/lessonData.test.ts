import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { made, wayTo, type Setting } from '../src/lib/circuit.ts'
import { effort, MOST_EFFORT } from '../src/lib/circuitData.ts'
import { parseLesson } from '../src/lib/lessonData.ts'
import { attempts, snapped } from '../src/lib/questions.ts'
import type { Circuit, Question } from '../src/runtime/model.ts'

type Data = Record<string, unknown>
const check = { prompt: 'zq01', explanation: 'zq02', answers: ['1'] }
const words = (more: Data): Data => ({ text: ['zq03'], check, cards: [], ...more })
function parses(lesson: Data) {
  try {
    parseLesson(JSON.parse(JSON.stringify({ schemaVersion: 1, course: 'zq04', id: 'zq05', ...lesson })))
    return true
  } catch {
    return false
  }
}
const screen = (more: Data) => ({ text: 'zq06', ask: 'zq07', why: 'zq08', ...more })
const asks = (figure: unknown, question: Data) => parses({ en: words({ screens: [screen({ figure, ...question })] }) })
const choices = [['zq09', 'zq10'], ['zq11', 'zq12']]
const draws = (figure: unknown) => asks(figure, { choices })

/** One test for each valid and each invalid input, so that a failure names the rule. */
function rules(accepts: (input: never) => boolean, valid: Data, invalid: Data) {
  for (const [name, input] of Object.entries(valid))
    it(`accepts ${name}`, () => assert.equal(accepts(input as never), true))
  for (const [name, input] of Object.entries(invalid))
    it(`refuses ${name}`, () => assert.equal(accepts(input as never), false))
}

it('allows a classic lesson to introduce its terms in the explanation', () => {
  const classic = {
    definitions: [],
    example: { prompt: 'zq18', steps: ['zq19'] },
    practice: [check, { ...check, prompt: 'zq20' }],
    minCorrect: 2,
  }
  assert(parses({ en: words({ classic }) }))
})

const battery = ['battery', 'Zq13', [0, 0], [0, 1], 9]
const lamp = ['lamp', 'A', [1, 1], [1, 0]]
const back = [[1, 0], [0, 0]]
const loop = { kind: 'circuit', parts: [battery, ['switch', 'S', [0, 1], [1, 1]], lamp], wires: [back] }
const dimmer = {
  ...loop, parts: [battery, ['resistor', 'R', [0, 1], [1, 1], 10], lamp], slider: ['R', 0, 50, 5],
}
const gap = {
  ...loop, parts: [battery, ['gap', 'Zq14', [0, 1], [1, 1]], lamp],
  swap: ['Zq14', [['Zq15', 'insulator'], ['Zq16', 'conductor']]],
}
const spots = [[[0, 1], 'P'], [[1, 1], 'Q'], [[1, 0], 'N']]
const meter = { ...dimmer, slider: undefined, points: spots, probe: ['Zq17', 'P', 'P'] }
const slow = { ...loop, parts: [battery, ['resistor', 'R', [0, 1], [1, 1], 10], ['capacitor', 'C', [1, 1], [1, 0]]] }

describe('Circuit schema', () => {
  const part = (...row: unknown[]) => ({ ...loop, parts: [battery, ['switch', 'S', [0, 1], [1, 1]], row] })
  const size = (kind: string, value: unknown) => part(kind, 'A', [1, 1], [1, 0], value)
  const wire = (...places: number[][]) => ({ ...loop, wires: [back, places] })
  // A row of parts along the lowest line and then up again.
  const chain = (count: number, kind = 'lamp') => ({
    kind: 'circuit',
    parts: Array.from({ length: count }, (_, i) => {
      const [x, y] = [i % 4, Math.floor(i / 4)]
      return [kind, `L${i}`, [x, y], [x + 1, y]]
    }),
  })
  const ends = Array.from({ length: 15 }, (_, i) => [[i % 5, Math.floor(i / 5)], `P${i}`])
  const zigzag = (count: number) => Array.from({ length: count }, (_, i) => [1 + i % 2, 0])
  rules(draws, {
    'a valid three-part circuit': loop,
    'a closed switch, a marked part and values': { ...loop, closed: ['S'], mark: ['A', 'S'], show: ['values', 'volts'] },
    'a battery without a name': { ...loop, parts: [['battery', '', [0, 0], [0, 1]], ...loop.parts.slice(1)] },
    'sizes with a prefix and the right unit': size('lamp', '4.7 kΩ'),
    'a resistor without resistance': size('resistor', 0),
    'a swing with an explicit size': { ...loop, parts: [['swing', 'Zq18', [0, 0], [0, 1], '2 Hz'], ...loop.parts.slice(1)] },
    'an ammeter with a display unit': size('ammeter', 'mA'),
    'a slider that starts in between': { ...dimmer, slider: ['R', 0, 50, 5, 25] },
    'two swap options': gap,
    'a two-tip probe': meter,
    'a trace with an initial charge': { ...slow, trace: [['C', 'volts', 'zq19']], span: 20, charged: [['C', 0]] },
    'hidden values': { ...loop, secret: true },
    'the full grid': { ...loop, wires: [back, [[1, 1], [4, 1], [4, 3]]] },
    'twelve parts': chain(12),
    'twelve points': { ...chain(12), points: ends.slice(0, 12) },
    'wires with forty places': { ...loop, wires: [back, zigzag(19), zigzag(19)] },
    'five switches': chain(5, 'switch'),
  }, {
    'an unknown part': part('zq20', 'A', [1, 1], [1, 0]),
    'an unknown field': { ...loop, zq21: 'zq22' },
    'a lamp without a name': part('lamp', '', [1, 1], [1, 0]),
    'two parts with one name': part('lamp', 'S', [1, 1], [1, 0]),
    'a point with the name of a part': { ...loop, points: [[[0, 0], 'A']] },
    'a name that is too long for the picture': part('lamp', 'A'.repeat(25), [1, 1], [1, 0]),
    'a name with a space at its end': part('lamp', 'A ', [1, 1], [1, 0]),
    'a slanting part': part('lamp', 'A', [1, 1], [2, 0]),
    'a part without length': part('lamp', 'A', [1, 1], [1, 1]),
    'a place between the lines of the grid': part('lamp', 'A', [1, 1], [1, 0.5]),
    'a circuit that is too wide': wire([1, 1], [5, 1]),
    'a circuit that is too high': wire([1, 1], [1, 4]),
    'a place far away': wire([1, 1], [1e6, 1]),
    'two parts at one place': { ...loop, parts: [...loop.parts, ['motor', 'M', [1, 1], [1, 0]]] },
    'a wire on top of a part': wire([1, 1], [1, 0]),
    'wires that cross': wire([1, 0], [3, 0], [3, 2], [2, 2], [2, -1]),
    'a wire that ends inside a part': { ...loop, parts: [['battery', 'B', [0, 0], [0, 2]], ['lamp', 'A', [0, 1], [1, 1]]], wires: [] },
    'a point beside the circuit': { ...loop, points: [[[2, 2], 'P']] },
    'a size with the wrong unit': size('lamp', '10 V'),
    'a size with a decimal comma': size('lamp', '1,5 Ω'),
    'a size without a number': size('lamp', 'Ω'),
    'a size of zero for a lamp': size('lamp', 0),
    'a negative size': size('lamp', -5),
    'a size beyond every scale': size('lamp', 1e9),
    'a written size beyond every scale': size('lamp', '1000000 Ω'),
    'a size on a gap': size('gap', 5),
    'a number on a meter': size('ammeter', '5 mA'),
    'an unknown closed switch': { ...loop, closed: ['T'] },
    'a closed lamp': { ...loop, closed: ['A'] },
    'a switch that is closed twice': { ...loop, closed: ['S', 'S'] },
    'an unknown marked part': { ...loop, mark: ['T'] },
    'an unknown view': { ...loop, show: ['zq23'] },
    'thirteen parts': chain(13),
    'thirteen points': { ...chain(12), points: ends.slice(0, 13) },
    'wires with more than forty places': { ...loop, wires: [back, zigzag(20), zigzag(19)] },
    'six switches': chain(6, 'switch'),
    'a slider without its part': { ...dimmer, slider: ['T', 0, 50, 5] },
    'a slider on a switch': { ...loop, slider: ['S', 5, 50, 5] },
    'a slider that ends between two steps': { ...dimmer, slider: ['R', 0, 52, 5] },
    'a slider that starts between two steps': { ...dimmer, slider: ['R', 0, 50, 5, 12] },
    'a slider that starts beyond its end': { ...dimmer, slider: ['R', 0, 50, 5, 55] },
    'a slider that starts before its beginning': { ...dimmer, slider: ['R', 10, 50, 5, 5] },
    'a slider with a single step': { ...dimmer, slider: ['R', 5, 10, 5] },
    'a slider with 101 steps': { ...dimmer, slider: ['R', 0, 101, 1] },
    'a slider with endless steps': { ...dimmer, slider: ['R', 0, 50, 0] },
    'a slider range that allows zero lamp resistance': { ...dimmer, slider: ['A', 0, 50, 5] },
    'one swap option': { ...gap, swap: ['Zq14', [['Zq16', 'conductor']]] },
    'six swap options': { ...gap, swap: ['Zq14', [...'abcdef'].map((name) => [name, 'conductor'])] },
    'duplicate swap option names': { ...gap, swap: ['Zq14', [['Zq16', 'conductor'], ['Zq16', 'insulator']]] },
    'a source as a swap option': { ...gap, swap: ['Zq14', [['Zq16', 'conductor'], ['Zq24', 'battery']]] },
    'a swap with an unknown target': { ...gap, swap: ['Zq25', gap.swap[1]] },
    'a probe tip with an unknown point': { ...meter, probe: ['Zq17', 'P', 'T'] },
    'a probe with no points': { ...meter, points: undefined },
    'a probe name that duplicates a point': { ...meter, probe: ['P', 'P', 'Q'] },
    'both a slider and a swap': { ...gap, slider: ['A', 5, 50, 5] },
    'an initial charge for a part that cannot store it': { ...loop, charged: [['A', 5]] },
    'duplicate initial charges': { ...slow, charged: [['C', 5], ['C', 0]] },
    'a trace on a static circuit': { ...loop, trace: [['A', 'amps']] },
    'a trace for an unknown part': { ...slow, trace: [['T', 'amps']] },
    'three traces': { ...slow, trace: [['C', 'amps'], ['C', 'volts'], ['R', 'volts']] },
    'a span shorter than the schema minimum': { ...slow, span: 1 },
    'a span above the maximum': { ...slow, span: 3600 },
    'a span above the limit for a diode': {
      ...slow, parts: [battery, ['diode', 'D', [0, 1], [1, 1]], slow.parts[2]], span: 30,
    },
  })
})

describe('Circuit goal validation', () => {
  const change = ({ figure, make }: { figure: unknown; make: unknown }) => asks(figure, { make })
  const bright = { ...dimmer, slider: ['R', 0, 50, 5, 50] }
    const corners = [[1, 1], [2, 1], [3, 1], [3, 0], [2, 0], [1, 0]]
  const row = {
    ...loop, parts: [...loop.parts.slice(0, 2), ...corners.slice(1).map((end, i) => ['lamp', `L${i}`, corners[i], end])],
  }
  const shine = (count: number) =>
    Object.fromEntries(Array.from({ length: count }, (_, i) => [`L${i}`, 'on']))
  // Each switch doubles the settings, and the slider has eleven values for each of them.
  const large = (switches: number) => ({
    ...dimmer, slider: ['R', 0, 100, 10],
    parts: [...dimmer.parts, ...Array.from({ length: switches }, (_, i) => {
      const [x, y] = [2 + i % 3, i > 2 ? 2 : 0]
      return ['switch', `S${i}`, [x, y], [x, y + 1]]
    })],
  })
  rules(change, {
    'a reachable on state': { figure: loop, make: { A: 'on' } },
    'a reachable off state': { figure: { ...loop, closed: ['S'] }, make: { A: 'off' } },
    'a reachable bright state': { figure: bright, make: { A: 'bright' } },
    'a slider target range': { figure: bright, make: { R: [20, 30] } },
    'a reachable goal with swap options': { figure: gap, make: { A: 'on' } },
    'a probe target range': { figure: meter, make: { Zq17: [4, 5] } },
    'a slider target on a time-varying circuit': { figure: { ...slow, slider: ['R', 10, 50, 10] }, make: { R: 40 } },
    'four goals': { figure: row, make: shine(4) },
    'a goal that references another part': { figure: row, make: { L0: 'L1' } },
  }, {
    'an unknown goal target': { figure: loop, make: { T: 'on' } },
    'an unknown target state': { figure: loop, make: { A: 'zq26' } },
    'a state goal on an unsupported part kind': { figure: loop, make: { Zq13: 'on' } },
    'a numeric goal on a lamp': { figure: bright, make: { A: 20 } },
    'a goal that references a missing part': { figure: loop, make: { A: 'T' } },
    'five goals': { figure: row, make: shine(5) },
    'a descending target range': { figure: bright, make: { R: [30, 20] } },
    'a goal already met at the initial setting': { figure: loop, make: { A: 'off' } },
    'an unreachable goal': { figure: loop, make: { A: 'broken' } },
    'a goal with no adjustable settings': { figure: { ...loop, parts: [battery, lamp], wires: [back, [[0, 1], [1, 1]]] }, make: { A: 'off' } },
    'an empty goal object': { figure: loop, make: {} },
    'a goal with hidden values': { figure: { ...loop, secret: true }, make: { A: 'on' } },
    'a part state goal on a time-varying circuit': {
      figure: { ...loop, parts: [...loop.parts, ['capacitor', 'C', [1, 1], [2, 1]]], wires: [back, [[2, 1], [2, 0], [1, 0]]] },
      make: { A: 'on' },
    },
    'a state space above the per-question budget': { figure: large(5), make: { R: 50 } },
    'an unsupported figure kind': { figure: { kind: 'lines', lines: ['zq09'] }, make: { zq09: 'on' } },
  })

  it('accepts a circuit over the goal budget when it has no goal', () => assert.equal(draws(large(5)), true))

  it('enforces the aggregate goal search budget', () => {
    const figure = large(3) as unknown as Circuit
    const one = effort(figure)
    assert.ok(one > MOST_EFFORT / 2 && one <= MOST_EFFORT, `expected effort within the per-question budget: ${one}`)
    const lesson = (count: number) =>
      parses({ en: words({ screens: Array.from({ length: count }, () => screen({ figure, make: { R: 50 } })) }) })
    assert.equal(lesson(Math.floor((4 * MOST_EFFORT) / one)), true)
    assert.equal(lesson(Math.floor((4 * MOST_EFFORT) / one) + 1), false)
  })

  it('validates goals in both translations, checks and reviews', () => {
    const [good, bad] = ['on', 'off'].map((state) => ({ figure: loop, make: { A: state } }))
    const test = { prompt: 'zq32', explanation: 'zq33' }
    const en = words({ screens: [screen(good!)] })
    assert.equal(parses({ en, de: en }), true)
    assert.equal(parses({ en, de: words({ screens: [screen(bad!)] }) }), false)
    for (const [row, valid] of [[good, true], [bad, false]] as const) {
      assert.equal(parses({ en: words({ check: { ...test, ...row } }) }), valid)
      assert.equal(parses({ en: words({ reviews: [{ ...test, ...row }] }) }), valid)
    }
  })
})

describe('Figure overrides after an answer', () => {
  const bars = { kind: 'bars', bars: [['Zq34', 2], ['Zq35', 3]] }
  const line = { kind: 'line', from: 0, to: 10 }
  const curve = { kind: 'plot', x: ['x', 0, 10], y: ['y', 0, 10], curves: [['a*x', 'zq37']], slider: ['a', 0, 2, 0.5] }
  rules(draws, {
    'another marked bar': { ...bars, after: { mark: ['Zq34'] } },
    'a point on the line': { ...line, after: { points: [[4, 'zq36']] } },
    'a closed switch': { ...loop, after: { closed: ['S'], show: ['values'] } },
    'values that were hidden': { ...loop, secret: true, after: { show: ['values'] } },
    'a new slider': { ...dimmer, slider: undefined, after: { slider: ['R', 0, 50, 5] } },
    'another start of the same slider': { ...curve, after: { slider: ['a', 0, 2, 0.5, 1] } },
  }, {
    'nothing that changes': { ...bars, after: {} },
    'the same picture again': { ...bars, after: { bars: bars.bars } },
    'a change to another figure kind': { ...bars, after: { kind: 'lines', lines: ['zq09'] } },
    'a change after the change': { ...bars, after: { mark: ['Zq34'], after: { mark: ['Zq35'] } } },
    'values that hide afterwards': { ...loop, after: { secret: true } },
    'an unknown field': { ...bars, after: { zq21: 'zq22' } },
    'a picture that breaks its own rules': { ...line, after: { to: -5 } },
    'a circuit that breaks its own rules': { ...loop, after: { closed: ['T'] } },
    'a change that removes a probe point': { ...meter, after: { points: spots.slice(0, 2) } },
    'a change that removes a swap option': { ...gap, swap: ['Zq14', [...gap.swap[1], ['Zq38', 'conductor']]], after: { swap: gap.swap } },
    'another range of a slider': { ...dimmer, after: { slider: ['R', 0, 100, 10] } },
    'another range of a slider on a curve': { ...curve, after: { slider: ['a', 0, 4, 0.5] } },
    'a list instead of fields': { ...bars, after: ['Zq34'] },
  })

  it('rejects an override or hidden values on a screen without a question', () => {
    const shown = (figure: unknown) => parses({ en: words({ screens: [{ text: 'zq39', figure }] }) })
    assert.equal(shown(bars), true)
    assert.equal(shown({ ...bars, after: { mark: ['Zq34'] } }), false)
    assert.equal(shown({ ...loop, secret: true }), false)
  })

  it('works on a card too', () => {
    const card = (figure: unknown) => parses({ en: words({ cards: [['zq40', 'Zq34', ['Zq35'], figure]] }) })
    assert.equal(card({ ...bars, after: { mark: ['Zq34'] } }), true)
    assert.equal(card({ ...bars, after: { mark: 'Zq34' } }), false)
  })
})

describe('Placement validation', () => {
  const line = { kind: 'line', from: 0, to: 10 }
  const plane = { kind: 'plot', x: ['x', 0, 10], y: ['y', -5, 5], points: [[2, 2, 'A']] }
  const puts = ({ figure = line, ...place }: { figure?: unknown }) => asks(figure, { place })
  rules(puts, {
    'a place on a line': { at: 4, snap: 1 },
    'a place on a line with some room': { at: 4, snap: 0.5, near: 0.5 },
    'a place on a plane': { figure: plane, at: [4, -1], snap: [1, 0.5], near: [0, 0.5] },
    'one step for both axes': { figure: plane, at: [4, -1], snap: 1 },
    'a target on a fractional step boundary': { figure: { kind: 'line', from: 0, to: 1 }, at: 0.3, snap: 0.1 },
    'a picture that shows the place afterwards': { figure: { ...line, after: { points: [[4, 'zq36']] } }, at: 4, snap: 1 },
  }, {
    'a place beyond the end': { at: 11, snap: 1 },
    'a place between two steps': { at: 4.5, snap: 1 },
    'a place where the mark already is': { at: 0, snap: 1 },
    'a place next to the start, within the room': { at: 1, snap: 1, near: 1 },
    'too few steps': { at: 5, snap: 5 },
    'more than a hundred steps': { at: 4, snap: 0.05 },
    'steps of no length': { at: 4, snap: 0 },
    'steps backwards': { at: 4, snap: -1 },
    'room for almost every answer': { at: 4, snap: 1, near: 3 },
    'negative room': { at: 4, snap: 1, near: -1 },
    'two numbers on a line': { at: [4, 2], snap: 1 },
    'one number on a plane': { figure: plane, at: 4, snap: 1 },
    'three numbers': { figure: plane, at: [4, 1, 1], snap: 1 },
    'a target that coincides with a listed point': { figure: plane, at: [2, 2], snap: 1 },
    'a plane with a slider': { figure: { ...plane, curves: [['a*x', 'zq37']], slider: ['a', 0, 2, 0.5] }, at: [4, 1], snap: 1 },
    'a line that changes its ends afterwards': { figure: { ...line, after: { to: 20 } }, at: 4, snap: 1 },
    'an unsupported figure kind': { figure: { kind: 'bars', bars: [['Zq34', 2]] }, at: 2, snap: 1 },
    'an unknown field': { at: 4, snap: 1, zq41: 'zq42' },
  })

  it('keeps the mark on its steps and within the axis', () => {
    const question = { figure: { ...line, to: 11 }, place: { at: 6, snap: 2 } } as Question
    assert.deepEqual([-3, 2.9, 3.1, 10.9, 40].map((at) => snapped(question, [at])[0]), [0, 2, 4, 10, 10])
  })
})

describe('Plot slider goal validation', () => {
  const curve = { kind: 'plot', x: ['x', 0, 10], y: ['y', 0, 20], curves: [['a*x', 'zq37']], slider: ['a', 0, 2, 0.5] }
  const slides = ({ figure = curve, make }: { figure?: unknown; make: unknown }) => asks(figure, { make })
  rules(slides, {
    'a value': { make: { a: 1.5 } },
    'a range': { make: { a: [0.9, 1.2] } },
    'a value below the start': { figure: { ...curve, slider: ['a', 0, 2, 0.5, 2] }, make: { a: 0 } },
  }, {
    'another letter': { make: { b: 1.5 } },
    'two goals': { make: { a: 1.5, b: 1 } },
    'a word': { make: { a: 'on' } },
    'a value between two steps': { make: { a: 1.2 } },
    'a range between two steps': { make: { a: [1.1, 1.4] } },
    'a range in the wrong order': { make: { a: [1.5, 1] } },
    'a value beyond the end': { make: { a: 2.5 } },
    'a value where the slider starts': { make: { a: 0 } },
    'a picture without a slider': { figure: { ...curve, curves: [['x', 'zq37']], slider: undefined }, make: { a: 1 } },
  })
})

describe('Switch expression and output validation', () => {
  const boxes = [['A', 1], ['B', 1]]
  const both = { kind: 'switches', boxes, rule: 'a*b' }
  const sets = ({ goal = 1, ...figure }: { goal?: number }) => asks(figure, { switch: goal })
  rules(sets, {
    'an expression with two operands': both,
    'a label for each output value': { ...both, levels: ['off', 'on'] },
    'Unicode operators and parentheses': { ...both, rule: '(a + b) − a × b' },
    'omitted rule expression': { kind: 'switches', boxes: [['A', 1], ['B', 2]], goal: 3 },
  }, {
    'a malformed expression': { ...both, rule: 'a*(' },
    'an unsupported function call': { ...both, rule: 'alert(a)' },
    'an unbound variable': { ...both, rule: 'a*c' },
    'a non-finite result': { ...both, rule: '1/a' },
    'a missing output label': { ...both, rule: 'a+b', levels: ['off', 'on'] },
    'too many boxes for the available variables': { ...both, boxes: [...'ABCDE'].map((name) => [name, 1]) },
    'an unreachable output': { ...both, goal: 2 },
    'an output already met at the initial state': { ...both, goal: 0 },
  })
})

describe('Tap and fill option validation', () => {
  const taps = (question: Data) => asks(meter, question)
  const fill = { head: ['zq43', 'zq44'], rows: [['zq45', ['zq28']], ['zq46', ['zq30', 'zq29']]] }
  rules(taps, {
    'a part name as a target': { tap: 'A' },
    'a pair of point names as a target': { tap: ['P', 'Q'] },
    'a subset of parts as options': { tap: 'A', from: ['A', 'R'] },
    'options covering every fill cell': { fill, from: ['zq28', 'zq29', 'zq31'] },
  }, {
    'an unknown target name': { tap: 'T' },
    'an unknown option name': { tap: 'A', from: ['A', 'T'] },
    'options missing the target': { tap: 'A', from: ['R', 'Zq13'] },
    'options containing only targets': { tap: ['A', 'R'], from: ['A', 'R'] },
    'duplicate options': { tap: 'A', from: ['A', 'R', 'R'] },
    'options missing a valid fill value': { fill, from: ['zq28', 'zq31'] },
    'options on a typed answer': { answers: ['1'], from: ['1', '2'] },
  })
})

describe('Circuit goal search and attempt counting', () => {
  it('changes exactly one probe tip for the reachable goal', () => {
    const figure = meter as unknown as Circuit
    const way = wayTo(figure, { Zq17: [4, 5] })
    assert.ok(way && made(figure, { Zq17: [4, 5] }, way))
    assert.equal(way.tips?.filter((name) => name !== 'P').length, 1)
  })

  it('counts steps of a slider in one direction as one attempt', () => {
    const question = { figure: dimmer, make: { A: 'dim' } } as unknown as Question
    const count = (...settings: Setting[]) => settings.map(attempts(question))
    const slide = (...values: number[]) => count(...values.map((slider) => ({ slider })))
    assert.deepEqual(slide(15, 20, 25, 30), [1, 1, 1, 1])
    assert.deepEqual(slide(15, 10, 5, 10), [1, 2, 2, 3])
    // Discrete changes and the first slider value each increment the count.
    assert.deepEqual(count({ closed: ['S'] }, { closed: [] }, { slider: 15 }, { slider: 20 }), [1, 2, 3, 3])
  })
})
