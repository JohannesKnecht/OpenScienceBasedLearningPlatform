import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import type { VNode } from 'vue'
import { equation } from '../src/lib/math.ts'

// List the leaves of a formula, such as "mn:2 mo:×". A group adds no leaf of its own.
function leaves(node: unknown): string[] {
  const { type, children } = node as VNode
  return Array.isArray(children) ? children.flatMap(leaves) : [`${String(type)}:${String(children)}`]
}
const shown = (source: string) => leaves(equation(source)).join(' ')

describe('Commas in a formula', () => {
  it('keeps a decimal comma inside its number', () => {
    assert.equal(shown('0{,}5'), 'mn:0,5')
    assert.equal(shown('2{,}25 \\times 4'), 'mn:2,25 mo:× mn:4')
    assert.equal(shown('x^{0{,}5}'), 'mi:x mn:0,5')
    assert.equal(shown('\\frac{1{,}5}{3}'), 'mn:1,5 mn:3')
  })

  it('joins every group of a long number and its decimal sign', () => {
    assert.equal(shown('1{,}000{,}000'), 'mn:1,000,000')
    assert.equal(shown('1{,}234.5'), 'mn:1,234.5')
    assert.equal(shown('1.234{,}5'), 'mn:1.234,5')
  })

  it('leaves a plain comma as punctuation of a list', () => {
    assert.equal(shown('1, 2'), 'mn:1 mo:, mn:2')
    assert.equal(shown('1,2'), 'mn:1 mo:, mn:2')
    assert.equal(shown('0{,}5, 1{,}5'), 'mn:0,5 mo:, mn:1,5')
  })

  it('leaves a comma group alone unless digits stand on both sides', () => {
    assert.equal(shown('{,}'), 'mo:,')
    assert.equal(shown('{,}5'), 'mo:, mn:5')
    assert.equal(shown('5{,}'), 'mn:5 mo:,')
    assert.equal(shown('5{,}x'), 'mn:5 mo:, mi:x')
    assert.equal(shown('x{,}5'), 'mi:x mo:, mn:5')
    assert.equal(shown('5{,} 5'), 'mn:5 mo:, mn:5')
    assert.equal(shown('5{,,}5'), 'mn:5 mo:, mo:, mn:5')
  })

  it('still reads one decimal point per number', () => {
    assert.equal(shown('0.5'), 'mn:0.5')
    assert.equal(shown('1.5.2'), 'mn:1.5 mo:. mn:2')
    assert.equal(shown('3.'), 'mn:3 mo:.')
  })
})
