import { describe, expect, it } from 'vitest'
import { faults, report } from '../../../scripts/check-figures'
import { draw, show, textWidth } from '../figure'
import { marks } from '../screens'

describe('figures of small lessons', () => {
  it('gives a wide letter more room than a narrow one', () => {
    expect(textWidth('OPEN DOOR')).toBeGreaterThan(textWidth('illustrat'))
  })

  it('writes a decimal number as people in this language do', () => {
    expect(show(-2.5)).toBe('−2.5')
    document.documentElement.lang = 'de'
    expect(show(-2.5)).toBe('−2,5')
    document.documentElement.lang = 'en'
  })

  it('reports formulas that a learner would see as source code', () => {
    const steps = [
      {
        id: 'half',
        lesson: 'Half of $4$ is $\\half{4}$.',
        screens: [
          { text: 'It costs $5 or 2 $.' },
          { why: '`$x$` and $□ \\times 4 = 12$' },
          { choices: [['$\\sqroot{4}$', 'No.']] },
        ],
        reviews: [{ solution: 'A single $ sign' }],
      },
      { id: 'fine', lesson: '```\nprice = "$"\n```' },
    ]
    const bank = { row: { words: { half: 'one of two $\\equal parts$' }, steps } }
    expect(report(bank)).toEqual({
      row: ['task: formula: “$\\equal parts$” cannot be drawn'],
      half: [
        'task: formula: “$\\half{4}$” cannot be drawn',
        'screen 3: formula: “$\\sqroot{4}$” cannot be drawn',
        'review 1: formula: a single $ in “A single $ sign”',
      ],
    })
    expect(report({ lessons: { row: { steps } } })).toHaveProperty('half')
  })

  it('makes each box wide enough for its text', () => {
    const figure = {
      kind: 'cells' as const,
      rows: [['buttons', ['START', 'STOP', 'OPEN DOOR']]] as [string, string[]][],
    }
    expect(faults(figure)).toEqual([])
    expect(draw(figure).width).toBeLessThanOrEqual(320)
  })

  it('makes rows higher that a finger has to meet', () => {
    const lines = { kind: 'lines' as const, lines: ['One', 'Two'] }
    const bars = { kind: 'bars' as const, bars: [['One', 1], ['Two', 2]] as [string, number][] } // prettier-ignore
    for (const figure of [lines, bars]) {
      const [first, second] = draw(figure, { touch: true }).shapes.flatMap((shape) =>
        shape.type === 'box' ? [shape.y] : [],
      )
      expect(second! - first!).toBeGreaterThanOrEqual(44)
      expect(draw(figure).height).toBeLessThan(draw(figure, { touch: true }).height)
    }
  })

  it('shows boxes that are off or on and hides what they give', () => {
    const figure = {
      kind: 'switches' as const,
      boxes: [['door', 1], ['stairs', 1]] as [string, number][], // prettier-ignore
      rule: 'a*b',
      total: 'lamp',
      levels: ['dark', 'bright'],
    }
    const texts = (set: object) =>
      draw(figure, set).shapes.flatMap((shape) => (shape.type === 'text' ? [shape.text] : []))
    expect(texts({ on: [true, false] })).toContain('lamp: ?')
    expect(texts({ on: [true, true], result: 'bright' })).toContain('lamp: bright')
  })

  it('reports labels that nobody could read', () => {
    const boxes = ['A very long label', 'another long label here', 'third label is long', 'fourth']
    expect(faults({ kind: 'cells', rows: [['', boxes]] }).join()).toContain('wider than its box')
  })

  type Edges = [string, string, string?][]
  const graph = (edges: Edges) => ({ kind: 'graph' as const, edges, arrows: true })

  it('leads an arrow around the boxes that stand in its way', () => {
    const row: Edges = [
      ['inn', 'lake', '25'],
      ['inn', 'barn', '5'],
      ['barn', 'lake', '12'],
      ['barn', 'dock', '5'],
      ['dock', 'lake', '5'],
    ]
    expect(faults(graph(row))).toEqual([])
    const ways = draw(graph(row)).shapes.flatMap((shape) =>
      shape.type === 'path' && shape.d.includes('Q') ? [shape.d] : [],
    )
    // Only the two long arrows need a curve.
    expect(ways).toHaveLength(2)
    const side: Edges = [['lobby', 'coins'], ['coins', 'masks'], ['maps', 'masks'], ['masks', 'shop']] // prettier-ignore
    expect(faults(graph(side))).toEqual([])
    // Too many boxes on a small phone leave no free way, and the check says so.
    const names = [...'abcdefghi'].map((name) => name.repeat(9))
    const all = names.flatMap((a, i) => names.slice(i + 1).map((b): Edges[number] => [a, b]))
    expect(faults(graph(all)).join()).toContain('a line runs through')
  })

  it('keeps the names of neighbouring edges, points and boxes apart', () => {
    const choice: Edges = [
      ['sign', 'lift', 'more than 3'],
      ['sign', 'stairs', 'otherwise'],
      ['lift', 'train'],
      ['stairs', 'train'],
    ]
    expect(faults(graph(choice))).toEqual([])
    const cups: Edges = [
      ['start', 'milk'],
      ['start', 'no milk'],
      ['milk', 'cup 1', 'sugar'],
      ['milk', 'cup 2', 'no sugar'],
      ['no milk', 'cup 3', 'sugar'],
      ['no milk', 'cup 4', 'no sugar'],
    ]
    expect(faults(graph(cups))).toEqual([])
    const points = [[5, 'log₂ 32'], [5.32, 'log₂ 40'], [6, 'log₂ 64']] as [number, string][] // prettier-ignore
    expect(faults({ kind: 'line', from: 0, to: 7, unit: '', points })).toEqual([])
    const ranges = [[0, 1, 'breakfast'], [1, 2, 'first walk'], [2, 3, 'second walk']] as [number, number, string][] // prettier-ignore
    expect(faults({ kind: 'line', from: 0, to: 24, unit: 'h', ranges })).toEqual([])
    const packs: [string, string[]][] = [['packs', [...'cccccc']]]
    const below = ['', '', '', '', '', 'given away']
    expect(faults({ kind: 'cells', rows: packs, below })).toEqual([])
  })
})

describe('words with an explanation', () => {
  it('marks a word only where the learner meets it first', () => {
    const words = { rinse: 'to wash with water', soap: 'a thing for washing' }
    const [first, second, third] = marks(
      [
        { text: 'The soap is on the car.', ask: 'What removes the soap?', why: 'Rinse the car.' },
        { text: 'Now rinse it.', ask: 'Why?', why: 'So the soap comes off.' },
        { text: 'No soap is left.' },
      ],
      words,
    )
    expect(Object.keys(first!.text)).toEqual(['soap'])
    expect(first!.ask).toEqual({})
    expect(Object.keys(first!.reply)).toEqual(['rinse'])
    expect([second!.text, second!.reply, third!.text]).toEqual([{}, {}, {}])
  })
})
