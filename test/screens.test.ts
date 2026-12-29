import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { textWidth } from '../src/lib/labels.ts'
import { explains, mixed, shuffled } from '../src/lib/screens.ts'

const ids = Array.from({ length: 200 }, (_, i) => 'zq00:zq01:' + i)

describe('Order of options', () => {
  const options = ['zq02', 'zq03', 'zq04', 'zq05']

  it('keeps every option and does not always show the first one first', () => {
    const places = [0, 0, 0, 0]
    for (const id of ids) {
      const shown = mixed(id, options)
      assert.deepEqual([...shown].sort(), [...options].sort())
      places[shown.indexOf('zq02')]!++
    }
    assert.deepEqual(options, ['zq02', 'zq03', 'zq04', 'zq05'])
    for (const count of places) assert.ok(count > 25 && count < 75, places.join(' '))
  })

  it('stays the same for one item after a reload and in the other language', () => {
    const german = ['vq02', 'vq03', 'vq04', 'vq05']
    for (const id of ids) {
      const order = mixed(id, options).map((option) => options.indexOf(option))
      assert.deepEqual(mixed(id, options).map((option) => options.indexOf(option)), order)
      assert.deepEqual(mixed(id, german).map((option) => german.indexOf(option)), order)
    }
  })

  it('mixes them as the screens of a lesson mix their choices', () => {
    const choices = options.map((option): [string, string] => [option, 'zq06'])
    for (const id of ids)
      assert.deepEqual(mixed(id, options), shuffled(id, { choices }).map((i) => options[i]))
  })

  it('leaves short lists whole', () => {
    assert.deepEqual(mixed('zq07', ['zq10']), ['zq10'])
    assert.deepEqual(mixed('zq08', ['zq10', 'zq09']).sort(), ['zq09', 'zq10'])
  })
})

describe('Explanation before the first step', () => {
  const lesson = (...sections: string[][]) =>
    ({ sections: sections.map((body) => ({ body })) }) as unknown as Parameters<typeof explains>[0]
  const tutorial = { insight: 'zq11' }

  it('returns true for multiple paragraphs or a tutorial', () => {
    assert.equal(explains(lesson(['zq12', 'zq13'])), true)
    assert.equal(explains(lesson(['zq12'], ['zq13'])), true)
    assert.equal(explains({ ...lesson(['zq12']), tutorial } as never), true)
  })

  it('returns false for zero or one paragraph without a tutorial', () => {
    assert.equal(explains(lesson(['zq12'])), false)
    assert.equal(explains(lesson([])), false)
    assert.equal(explains(lesson()), false)
  })
})

describe('Room for a label in a picture', () => {
  // Measured in a browser with bold text, as parts of the font size.
  const measured: [string, number][] = [
    ['◆', 1.1], ['◇', 1.1], ['▲', 1.1], ['△', 1.1], ['W', 1.1], ['★', 1], ['♥', 1], ['▶', 1], ['→', 1],
    ['●', 0.9], ['○', 0.9], ['■', 0.9], ['□', 0.9], ['◎', 0.9], ['✕', 0.8],
  ]

  it('is at least as wide as each sign', () => {
    for (const [sign, width] of measured) assert.ok(textWidth(sign, 1) >= width, sign)
  })

  it('grows with the text and with its size', () => {
    assert.ok(textWidth('◆ A') > textWidth('◆'))
    assert.equal(textWidth('◆', 26), 2 * textWidth('◆', 13))
  })
})
