import katex from 'katex'
import { describe, expect, it } from 'vitest'
import { tex } from '../questions'

const drawn = (tile: string) =>
  katex.renderToString(tex(tile).slice(1, -1), { output: 'html', throwOnError: true })
const shown = (tile: string) =>
  new DOMParser().parseFromString(drawn(tile), 'text/html').body.textContent ?? ''

describe('a tile of a formula', () => {
  it.each([
    ['(4 + 2)', '(4+2)'],
    ['2 * 3', '2×3'],
    ['2,5', '2,5'],
    ['20%', '20%'],
    ['#1 & 2', '#1&2'],
    ['{a}', '{a}'],
    ['x^(12)', 'x12'],
  ])('shows %s', (tile, text) => {
    expect(shown(tile).replace(/\u200b/g, '')).toBe(text)
  })
  it('does not run a command that stands in a tile', () => {
    expect(drawn('\\color{red}4')).not.toContain('color:red')
    expect(tex('\\%')).toBe('$\\\\\\%$')
  })
})
