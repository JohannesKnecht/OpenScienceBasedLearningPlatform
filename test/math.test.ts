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

describe('Signs for number theory, sets, logic and geometry', () => {
  it('shows a congruence with its modulus', () => {
    assert.equal(shown('a \\equiv b \\pmod{n}'), 'mi:a mo:≡ mi:b mspace:null mo:( mi:mod mspace:null mi:n mo:)')
  })

  it('shows relations between sets, statements and groups', () => {
    assert.equal(shown('A \\subset B'), 'mi:A mo:⊂ mi:B')
    assert.equal(shown('p \\Leftrightarrow q'), 'mi:p mo:⇔ mi:q')
    assert.equal(shown('N \\trianglelefteq G'), 'mi:N mo:⊴ mi:G')
    assert.equal(shown('\\bigcup_{i} A_i'), 'mo:⋃ mi:i mi:A mi:i')
  })

  it('negates the sign that follows', () => {
    assert.equal(shown('a \\not\\equiv b'), 'mi:a mo:≢ mi:b')
    assert.equal(shown('A \\not\\subset B'), 'mi:A mo:⊄ mi:B')
    assert.equal(shown('a \\not= b'), 'mi:a mo:≠ mi:b')
    assert.equal(equation('a \\not b'), null)
    assert.equal(equation('a \\not'), null)
  })

  it('shows angles, triangles and the arrow over two points', () => {
    assert.equal(shown('\\angle ABC'), 'mi:∠ mi:A mi:B mi:C')
    assert.equal(shown('\\triangle ABC'), 'mi:△ mi:A mi:B mi:C')
    assert.equal(shown('\\overrightarrow{AB}'), 'mi:A mi:B mo:→')
  })

  it('draws the fence that belongs to a matrix', () => {
    const cells = 'mi:a mi:b mi:c mi:d'
    assert.equal(shown('\\begin{pmatrix}a&b\\\\c&d\\end{pmatrix}'), `mo:( ${cells} mo:)`)
    assert.equal(shown('\\begin{vmatrix}a&b\\\\c&d\\end{vmatrix}'), `mo:| ${cells} mo:|`)
    assert.equal(shown('\\begin{bmatrix}a&b\\\\c&d\\end{bmatrix}'), `mo:[ ${cells} mo:]`)
    assert.equal(equation('\\begin{array}a\\end{array}'), null)
  })

  it('sets a sign above or below another one', () => {
    assert.equal(shown('X_n \\overset{d}{\\to} X'), 'mi:X mi:n mo:→ mi:d mi:X')
    assert.equal(shown('\\underset{x}{\\max}'), 'mi:max mi:x')
  })

  it('reads capital and small Fraktur letters', () => {
    assert.equal(shown('\\mathfrak{p}'), 'mi:𝔭')
    assert.equal(shown('\\mathfrak{S}_n'), 'mi:𝔖 mi:n')
    assert.equal(shown('\\mathfrak{g}'), 'mi:𝔤')
    assert.equal(shown('\\mathbb{R}'), 'mi:ℝ')
  })

  it('keeps the two words of an upper and a lower limit apart', () => {
    assert.equal(shown('\\limsup a_n'), 'mi:lim sup mi:a mi:n')
    assert.equal(shown('\\liminf a_n'), 'mi:lim inf mi:a mi:n')
    assert.equal(shown('\\lim a_n'), 'mi:lim mi:a mi:n')
  })
})
