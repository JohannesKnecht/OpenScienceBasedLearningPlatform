import { describe, expect, it } from 'vitest'
import katex from 'katex'
import { autoMath } from '../autoMath'

const plain = (value: string) => ({ value, math: false })
const math = (value: string) => ({ value, math: true })

describe('automatic inline math', () => {
  it('keeps prose, punctuation, and line breaks around complete expressions', () => {
    expect(autoMath('For A(x) = x² + x ≤ 2, find f(1).\nTry x = 2.')).toEqual([
      plain('For '),
      math('A(x) = x^{2} + x \\le 2'),
      plain(', find '),
      math('f(1)'),
      plain('.\nTry '),
      math('x = 2'),
      plain('.'),
    ])
  })

  it('leaves adjacent units and articles intact', () => {
    expect(autoMath('A −2 V drop. Apply ½CV².')).toEqual([
      plain('A −2 V drop. Apply '),
      math('\\tfrac{1}{2}CV^{2}'),
      plain('.'),
    ])
    expect(autoMath('R = 3 × 10⁻⁵ Ω.')).toEqual([math('R = 3 \\times 10^{-5}'), plain(' Ω.')])
  })

  it.each([
    ['ω₀ = √(k/m)', '\\omega_{0} = \\sqrt {k / m}'],
    ['Aₙ₊₁ = 4Aₙ + 3', 'A_{n+1} = 4A_{n} + 3'],
    ['2x − y ≠ 5', '2x - y \\ne 5'],
    ['f′(x) = 2x ≥ 0', "f'(x) = 2x \\ge 0"],
    ['x(t) = 2 sin(ωt)', 'x(t) = 2 \\sin (\\omega t)'],
    ['½ × 1 × 2² = 2', '\\tfrac{1}{2} \\times 1 \\times 2^{2} = 2'],
    ['18 ÷ 3 ≈ 6 ± 0.1', '18 \\div 3 \\approx 6 \\pm 0.1'],
  ])('renders %s as a single safe KaTeX expression', (input, tex) => {
    expect(autoMath(input)).toEqual([math(tex)])
    expect(() => katex.renderToString(tex, { strict: 'error', throwOnError: true })).not.toThrow()
  })

  it.each([
    'Start with a computer program.',
    '2026-03-01 and 12/24/2026',
    'Costs $5 + $2.',
    'if x < 2:\n  x = 3',
    'n = f()',
    'a = b[2]',
    'x != 1',
    'print(f(2))',
    'https://example.org/?x=2',
    '\\htmlClass{foo}{x = 2}',
    'H₂O + Mg²⁺',
    'N₂ + O₂',
    'Measure 5 kg at 2 m/s².',
    'The fields are 3 µF and 2 μC.',
    'A first-class result.',
  ])('passes through %s untouched', (text) => expect(autoMath(text)).toEqual([plain(text)]))

  it('falls back safely on incomplete grouping', () => {
    const text = '('.repeat(2000) + 'x'
    expect(autoMath(text)).toEqual([plain(text)])
  })
})
