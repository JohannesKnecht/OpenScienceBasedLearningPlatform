import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { made, wayTo, type Setting } from '../src/lib/circuit.ts'
import { effort, MOST_EFFORT } from '../src/lib/circuitData.ts'
import { parseLesson } from '../src/lib/lessonData.ts'
import { attempts, snapped } from '../src/lib/questions.ts'
import type { Circuit, Question } from '../src/runtime/model.ts'

type Data = Record<string, unknown>
const check = { prompt: 'How many lamps are in the loop?', explanation: 'There is one.', answers: ['1'] }
const words = (more: Data): Data => ({ text: ['A small loop.'], check, cards: [], ...more })
function parses(lesson: Data) {
  try {
    parseLesson(JSON.parse(JSON.stringify({ schemaVersion: 1, course: 'sample', id: 'loop', ...lesson })))
    return true
  } catch {
    return false
  }
}
const screen = (more: Data) => ({ text: 'Look at the picture.', ask: 'What now?', why: 'So it is.', ...more })
const asks = (figure: unknown, question: Data) => parses({ en: words({ screens: [screen({ figure, ...question })] }) })
const choices = [['One', 'Right.'], ['Two', 'There is only one.']]
const draws = (figure: unknown) => asks(figure, { choices })

/** One test for each valid and each invalid input, so that a failure names the rule. */
function rules(accepts: (input: never) => boolean, valid: Data, invalid: Data) {
  for (const [name, input] of Object.entries(valid))
    it(`accepts ${name}`, () => assert.equal(accepts(input as never), true))
  for (const [name, input] of Object.entries(invalid))
    it(`refuses ${name}`, () => assert.equal(accepts(input as never), false))
}

// A battery on the left, a switch at the top and a lamp on the right.
const battery = ['battery', 'Battery', [0, 0], [0, 1], 9]
const lamp = ['lamp', 'A', [1, 1], [1, 0]]
const back = [[1, 0], [0, 0]]
const loop = { kind: 'circuit', parts: [battery, ['switch', 'S', [0, 1], [1, 1]], lamp], wires: [back] }
const dimmer = {
  ...loop, parts: [battery, ['resistor', 'R', [0, 1], [1, 1], 10], lamp], slider: ['R', 0, 50, 5],
}
const gap = {
  ...loop, parts: [battery, ['gap', 'Gap', [0, 1], [1, 1]], lamp],
  swap: ['Gap', [['Cork', 'insulator'], ['Key', 'conductor']]],
}
const spots = [[[0, 1], 'P'], [[1, 1], 'Q'], [[1, 0], 'N']]
const meter = { ...dimmer, slider: undefined, points: spots, probe: ['Meter', 'P', 'P'] }
const slow = { ...loop, parts: [battery, ['resistor', 'R', [0, 1], [1, 1], 10], ['capacitor', 'C', [1, 1], [1, 0]]] }

describe('A circuit in a lesson', () => {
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
    'a loop with a battery, a switch and a lamp': loop,
    'a closed switch, a marked part and values': { ...loop, closed: ['S'], mark: ['A', 'S'], show: ['values', 'volts'] },
    'a battery without a name': { ...loop, parts: [['battery', '', [0, 0], [0, 1]], ...loop.parts.slice(1)] },
    'sizes with a prefix and the right unit': size('lamp', '4.7 kΩ'),
    'a resistor without resistance': size('resistor', 0),
    'a source that swings': { ...loop, parts: [['swing', 'Source', [0, 0], [0, 1], '2 Hz'], ...loop.parts.slice(1)] },
    'a meter that shows thousandths': size('ammeter', 'mA'),
    'a slider that starts in between': { ...dimmer, slider: ['R', 0, 50, 5, 25] },
    'two things for one gap': gap,
    'a meter with two tips': meter,
    'a strip of a capacitor that fills': { ...slow, trace: [['C', 'volts', 'Filling']], span: 20, charged: [['C', 0]] },
    'hidden values': { ...loop, secret: true },
    'the full grid': { ...loop, wires: [back, [[1, 1], [4, 1], [4, 3]]] },
    'twelve parts': chain(12),
    'twelve points': { ...chain(12), points: ends.slice(0, 12) },
    'wires with forty places': { ...loop, wires: [back, zigzag(19), zigzag(19)] },
    'five switches': chain(5, 'switch'),
  }, {
    'an unknown part': part('bulb', 'A', [1, 1], [1, 0]),
    'an unknown field': { ...loop, colour: 'red' },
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
    'an unknown view': { ...loop, show: ['colours'] },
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
    'a slider that takes all resistance from a lamp': { ...dimmer, slider: ['A', 0, 50, 5] },
    'a single thing for a gap': { ...gap, swap: ['Gap', [['Key', 'conductor']]] },
    'six things for a gap': { ...gap, swap: ['Gap', [...'abcdef'].map((name) => [name, 'conductor'])] },
    'two things with one name': { ...gap, swap: ['Gap', [['Key', 'conductor'], ['Key', 'insulator']]] },
    'a battery for a gap': { ...gap, swap: ['Gap', [['Key', 'conductor'], ['Cell', 'battery']]] },
    'things for an unknown gap': { ...gap, swap: ['Hole', gap.swap[1]] },
    'a tip at an unknown point': { ...meter, probe: ['Meter', 'P', 'T'] },
    'a meter without points': { ...meter, points: undefined },
    'a meter with the name of a point': { ...meter, probe: ['P', 'P', 'Q'] },
    'a slider and things for a gap at once': { ...gap, slider: ['A', 5, 50, 5] },
    'a charged lamp': { ...loop, charged: [['A', 5]] },
    'two charges for one capacitor': { ...slow, charged: [['C', 5], ['C', 0]] },
    'a strip where nothing changes with time': { ...loop, trace: [['A', 'amps']] },
    'a strip of an unknown part': { ...slow, trace: [['T', 'amps']] },
    'three strips': { ...slow, trace: [['C', 'amps'], ['C', 'volts'], ['R', 'volts']] },
    'a strip over a moment': { ...slow, span: 1 },
    'a strip over an hour': { ...slow, span: 3600 },
    'a long strip with a diode, which needs smaller steps': {
      ...slow, parts: [battery, ['diode', 'D', [0, 1], [1, 1]], slow.parts[2]], span: 30,
    },
  })
})

describe('A task to change a circuit', () => {
  const change = ({ figure, make }: { figure: unknown; make: unknown }) => asks(figure, { make })
  const bright = { ...dimmer, slider: ['R', 0, 50, 5, 50] }
  // Five lamps in one loop.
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
    'a lamp that has to shine': { figure: loop, make: { A: 'on' } },
    'a lamp that has to go out': { figure: { ...loop, closed: ['S'] }, make: { A: 'off' } },
    'a brightness by the slider': { figure: bright, make: { A: 'bright' } },
    'a value of the slider itself': { figure: bright, make: { R: [20, 30] } },
    'a thing that has to be found': { figure: gap, make: { A: 'on' } },
    'volts between two points': { figure: meter, make: { Meter: [4, 5] } },
    'a slider while time runs': { figure: { ...slow, slider: ['R', 10, 50, 10] }, make: { R: 40 } },
    'four goals at once': { figure: row, make: shine(4) },
    'a lamp that has to be as bright as another one': { figure: row, make: { L0: 'L1' } },
  }, {
    'an unknown name': { figure: loop, make: { T: 'on' } },
    'an unknown state': { figure: loop, make: { A: 'warm' } },
    'a battery that shines': { figure: loop, make: { Battery: 'on' } },
    'a number for a lamp': { figure: bright, make: { A: 20 } },
    'a lamp that is as bright as nothing': { figure: loop, make: { A: 'T' } },
    'five goals at once': { figure: row, make: shine(5) },
    'limits in the wrong order': { figure: bright, make: { R: [30, 20] } },
    'a goal that holds from the start': { figure: loop, make: { A: 'off' } },
    'a goal that nothing reaches': { figure: loop, make: { A: 'broken' } },
    'a circuit without anything to change': { figure: { ...loop, parts: [battery, lamp], wires: [back, [[0, 1], [1, 1]]] }, make: { A: 'off' } },
    'no goal at all': { figure: loop, make: {} },
    'hidden values': { figure: { ...loop, secret: true }, make: { A: 'on' } },
    'a lamp that has to shine while time runs': {
      figure: { ...loop, parts: [...loop.parts, ['capacitor', 'C', [1, 1], [2, 1]]], wires: [back, [[2, 1], [2, 0], [1, 0]]] },
      make: { A: 'on' },
    },
    'more settings than a slow phone can search': { figure: large(5), make: { R: 50 } },
    'another kind of picture': { figure: { kind: 'lines', lines: ['One'] }, make: { One: 'on' } },
  })

  it('refuses the largest circuit only because of its task', () => assert.equal(draws(large(5)), true))

  it('limits the work for all tasks of a lesson together', () => {
    const figure = large(3) as unknown as Circuit
    const one = effort(figure)
    assert.ok(one > MOST_EFFORT / 2 && one <= MOST_EFFORT, `the sample is large, but allowed: ${one}`)
    const lesson = (count: number) =>
      parses({ en: words({ screens: Array.from({ length: count }, () => screen({ figure, make: { R: 50 } })) }) })
    assert.equal(lesson(Math.floor((4 * MOST_EFFORT) / one)), true)
    assert.equal(lesson(Math.floor((4 * MOST_EFFORT) / one) + 1), false)
  })

  it('checks the second language and every other place of a question too', () => {
    const [good, bad] = ['on', 'off'].map((state) => ({ figure: loop, make: { A: state } }))
    const test = { prompt: 'Let the lamp shine.', explanation: 'The loop has to be closed.' }
    const en = words({ screens: [screen(good!)] })
    assert.equal(parses({ en, de: en }), true)
    assert.equal(parses({ en, de: words({ screens: [screen(bad!)] }) }), false)
    for (const [row, valid] of [[good, true], [bad, false]] as const) {
      assert.equal(parses({ en: words({ check: { ...test, ...row } }) }), valid)
      assert.equal(parses({ en: words({ reviews: [{ ...test, ...row }] }) }), valid)
    }
  })
})

describe('A picture that changes after the answer', () => {
  const bars = { kind: 'bars', bars: [['Red', 2], ['Blue', 3]] }
  const line = { kind: 'line', from: 0, to: 10 }
  const curve = { kind: 'plot', x: ['x', 0, 10], y: ['y', 0, 10], curves: [['a*x', 'line']], slider: ['a', 0, 2, 0.5] }
  rules(draws, {
    'another marked bar': { ...bars, after: { mark: ['Red'] } },
    'a point on the line': { ...line, after: { points: [[4, 'here']] } },
    'a closed switch': { ...loop, after: { closed: ['S'], show: ['values'] } },
    'values that were hidden': { ...loop, secret: true, after: { show: ['values'] } },
    'a new slider': { ...dimmer, slider: undefined, after: { slider: ['R', 0, 50, 5] } },
    'another start of the same slider': { ...curve, after: { slider: ['a', 0, 2, 0.5, 1] } },
  }, {
    'nothing that changes': { ...bars, after: {} },
    'the same picture again': { ...bars, after: { bars: bars.bars } },
    'another kind of picture': { ...bars, after: { kind: 'lines', lines: ['One'] } },
    'a change after the change': { ...bars, after: { mark: ['Red'], after: { mark: ['Blue'] } } },
    'values that hide afterwards': { ...loop, after: { secret: true } },
    'an unknown field': { ...bars, after: { colour: 'red' } },
    'a picture that breaks its own rules': { ...line, after: { to: -5 } },
    'a circuit that breaks its own rules': { ...loop, after: { closed: ['T'] } },
    'a point that a tip may touch and that disappears': { ...meter, after: { points: spots.slice(0, 2) } },
    'fewer things for a gap': { ...gap, swap: ['Gap', [...gap.swap[1], ['Coin', 'conductor']]], after: { swap: gap.swap } },
    'another range of a slider': { ...dimmer, after: { slider: ['R', 0, 100, 10] } },
    'another range of a slider on a curve': { ...curve, after: { slider: ['a', 0, 4, 0.5] } },
    'a list instead of fields': { ...bars, after: ['Red'] },
  })

  it('needs a question, because nothing else ends the wait', () => {
    const shown = (figure: unknown) => parses({ en: words({ screens: [{ text: 'Look.', figure }] }) })
    assert.equal(shown(bars), true)
    assert.equal(shown({ ...bars, after: { mark: ['Red'] } }), false)
    assert.equal(shown({ ...loop, secret: true }), false)
  })

  it('works on a card too', () => {
    const card = (figure: unknown) => parses({ en: words({ cards: [['Which bar is lower?', 'Red', ['Blue'], figure]] }) })
    assert.equal(card({ ...bars, after: { mark: ['Red'] } }), true)
    assert.equal(card({ ...bars, after: { mark: 'Red' } }), false)
  })
})

describe('A mark that the learner puts in its place', () => {
  const line = { kind: 'line', from: 0, to: 10 }
  const plane = { kind: 'plot', x: ['x', 0, 10], y: ['y', -5, 5], points: [[2, 2, 'A']] }
  const puts = ({ figure = line, ...place }: { figure?: unknown }) => asks(figure, { place })
  rules(puts, {
    'a place on a line': { at: 4, snap: 1 },
    'a place on a line with some room': { at: 4, snap: 0.5, near: 0.5 },
    'a place on a plane': { figure: plane, at: [4, -1], snap: [1, 0.5], near: [0, 0.5] },
    'one step for both axes': { figure: plane, at: [4, -1], snap: 1 },
    'a number that a computer rounds': { figure: { kind: 'line', from: 0, to: 1 }, at: 0.3, snap: 0.1 },
    'a picture that shows the place afterwards': { figure: { ...line, after: { points: [[4, 'here']] } }, at: 4, snap: 1 },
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
    'a place that a point gives away': { figure: plane, at: [2, 2], snap: 1 },
    'a plane with a slider': { figure: { ...plane, curves: [['a*x', 'line']], slider: ['a', 0, 2, 0.5] }, at: [4, 1], snap: 1 },
    'a line that changes its ends afterwards': { figure: { ...line, after: { to: 20 } }, at: 4, snap: 1 },
    'another kind of picture': { figure: { kind: 'bars', bars: [['Red', 2]] }, at: 2, snap: 1 },
    'an unknown field': { at: 4, snap: 1, hint: 'right' },
  })

  it('keeps the mark on its steps and within the axis', () => {
    const question = { figure: { ...line, to: 11 }, place: { at: 6, snap: 2 } } as Question
    assert.deepEqual([-3, 2.9, 3.1, 10.9, 40].map((at) => snapped(question, [at])[0]), [0, 2, 4, 10, 10])
  })
})

describe('A slider that has to reach a value', () => {
  const curve = { kind: 'plot', x: ['x', 0, 10], y: ['y', 0, 20], curves: [['a*x', 'line']], slider: ['a', 0, 2, 0.5] }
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
    'a picture without a slider': { figure: { ...curve, curves: [['x', 'line']], slider: undefined }, make: { a: 1 } },
  })
})

describe('Switches with a rule', () => {
  const boxes = [['A', 1], ['B', 1]]
  const both = { kind: 'switches', boxes, rule: 'a*b' }
  const sets = ({ goal = 1, ...figure }: { goal?: number }) => asks(figure, { switch: goal })
  rules(sets, {
    'a rule with two boxes': both,
    'names for all results': { ...both, levels: ['off', 'on'] },
    'the usual signs of a calculation': { ...both, rule: '(a + b) − a × b' },
    'boxes without a rule, as before': { kind: 'switches', boxes: [['A', 1], ['B', 2]], goal: 3 },
  }, {
    'a rule that is no calculation': { ...both, rule: 'a*(' },
    'a rule with foreign words': { ...both, rule: 'alert(a)' },
    'a letter without a box': { ...both, rule: 'a*c' },
    'a result without end': { ...both, rule: '1/a' },
    'a result without a name': { ...both, rule: 'a+b', levels: ['off', 'on'] },
    'more boxes than letters': { ...both, boxes: [...'ABCDE'].map((name) => [name, 1]) },
    'a goal that nothing reaches': { ...both, goal: 2 },
    'a goal that holds from the start': { ...both, goal: 0 },
  })
})

describe('Names to choose from', () => {
  const taps = (question: Data) => asks(meter, question)
  const fill = { head: ['Part', 'State'], rows: [['Lamp', ['on']], ['Switch', ['open', 'off']]] }
  rules(taps, {
    'a part of a circuit': { tap: 'A' },
    'a point of a circuit': { tap: ['P', 'Q'] },
    'fewer parts to choose from': { tap: 'A', from: ['A', 'R'] },
    'tiles for a table': { fill, from: ['on', 'off', 'closed'] },
  }, {
    'an unknown part': { tap: 'T' },
    'an unknown name to choose from': { tap: 'A', from: ['A', 'T'] },
    'a choice without the right part': { tap: 'A', from: ['R', 'Battery'] },
    'a choice of right parts only': { tap: ['A', 'R'], from: ['A', 'R'] },
    'a name twice': { tap: 'A', from: ['A', 'R', 'R'] },
    'a box without a right tile': { fill, from: ['on', 'closed'] },
    'tiles for a typed answer': { answers: ['1'], from: ['1', '2'] },
  })
})

describe('The way to a goal', () => {
  it('moves only the tips of the meter that have to move', () => {
    const figure = meter as unknown as Circuit
    const way = wayTo(figure, { Meter: [4, 5] })
    assert.ok(way && made(figure, { Meter: [4, 5] }, way))
    assert.equal(way.tips?.filter((name) => name !== 'P').length, 1)
  })

  it('counts steps of a slider in one direction as one attempt', () => {
    const question = { figure: dimmer, make: { A: 'dim' } } as unknown as Question
    const count = (...settings: Setting[]) => settings.map(attempts(question))
    const slide = (...values: number[]) => count(...values.map((slider) => ({ slider })))
    assert.deepEqual(slide(15, 20, 25, 30), [1, 1, 1, 1])
    assert.deepEqual(slide(15, 10, 5, 10), [1, 2, 2, 3])
    // A switch does not move the slider. So each tap counts.
    assert.deepEqual(count({ closed: ['S'] }, { closed: [] }, { slider: 15 }, { slider: 20 }), [1, 2, 3, 3])
  })
})
