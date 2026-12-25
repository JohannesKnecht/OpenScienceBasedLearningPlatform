import { describe, expect, it } from 'vitest'
import { faults } from '../../../scripts/check-figures'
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

  it('makes each box wide enough for its text', () => {
    const figure = {
      kind: 'cells' as const,
      rows: [['buttons', ['START', 'STOP', 'OPEN DOOR']]] as [string, string[]][],
    }
    expect(faults(figure)).toEqual([])
    expect(draw(figure).width).toBeLessThanOrEqual(320)
  })

  it('reports labels that nobody could read', () => {
    const boxes = ['A very long label', 'another long label here', 'third label is long', 'fourth']
    expect(faults({ kind: 'cells', rows: [['', boxes]] }).join()).toContain('wider than its box')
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
