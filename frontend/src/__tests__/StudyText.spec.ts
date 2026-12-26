import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import StudyText from '../components/StudyText.vue'

function render(text: string) {
  return mount(StudyText, { props: { text } })
}

describe('study text', () => {
  it('combines inline and multiline equations with accessible MathML and original TeX', () => {
    const view = render('Given $r^2$, use $$\n\\frac{a}{b} = \\sqrt{x}\n$$ here.')
    expect(view.findAll('.katex')).toHaveLength(2)
    expect(view.findAll('.katex-html[aria-hidden="true"]')).toHaveLength(2)
    expect(view.get('.katex-mathml math msup').text()).toBe('r2')
    const display = view.get('.katex-display')
    expect(display.get('math').attributes('display')).toBe('block')
    expect(display.get('mfrac').text()).toBe('ab')
    expect(display.get('msqrt').text()).toBe('x')
    expect(display.get('annotation').text()).toBe('\\frac{a}{b} = \\sqrt{x}')
  })

  it('typesets unmarked equations around explicit TeX and leaves code alone', () => {
    const view = render('Find x = 2 and `$x$ or x = 3`, then $y_1$ and f(1).')
    expect(view.get('code').text()).toBe('$x$ or x = 3')
    expect(view.find('code .katex').exists()).toBe(false)
    expect(view.findAll('math annotation').map((node) => node.text())).toEqual([
      'x = 2',
      'y_1',
      'f(1)',
    ])
  })

  it('keeps prices, unmatched markers, escaped dollars and prose literal', async () => {
    const text = 'From $9.50 to $10, or $5–$7. No closing $'
    const view = render(text)
    expect(view.text()).toBe(text)
    await view.setProps({ text: '\\$cost$ and `$$x$$`' })
    expect(view.find('math').exists()).toBe(false)
    expect(view.get('code').text()).toBe('$$x$$')
    await view.setProps({ text: '$\\text{\\$5} + x$' })
    expect(view.get('math annotation').text()).toBe('\\text{\\$5} + x')
  })

  it('draws the empty box that a learner has to fill', () => {
    const view = render('Which number fits? $□ \\times 4 = 12$')
    expect(view.get('.katex-mathml math').text()).toContain('□×4=12')
    expect(view.get('.katex-html').text()).toContain('□')
    expect(view.text()).not.toContain('$')
  })

  it('displays rejected input as inert text and continues with subsequent equations', () => {
    const broken = '$\\frac{<img src=x>}{b$'
    const view = render('<b>literal</b> ' + broken + ' then $x^2$.')
    expect(view.text()).toContain('<b>literal</b> ' + broken + ' then ')
    expect(view.find('b, img').exists()).toBe(false)
    expect(view.get('math annotation').text()).toBe('x^2')
  })

  it('does not trust links, image commands or embedded markup', () => {
    const view = render(
      '$\\href{https://example.com}{go}$ $\\includegraphics{image.png}$ ' +
        '$\\htmlClass{injected}{x}$ $\\text{<img src=x>}$',
    )
    expect(view.find('a, img, script, .injected, [href], [src]').exists()).toBe(false)
    expect(view.text()).toContain('<img src=x>')
  })

  it('bounds macro expansion and input size without sharing definitions across equations', () => {
    const loop = '$\\def\\again{\\again}\\again$'
    const long = '$' + 'x'.repeat(2049) + '$'
    const view = render(loop + ' ' + long + ' $\\gdef\\mine{2}1$ $\\mine$')
    expect(view.text()).toContain(loop + ' ' + long)
    expect(view.text()).toContain('$\\mine$')
    expect(view.findAll('math')).toHaveLength(1)
  })

  it('shows a small table between two paragraphs with math and code in its cells', () => {
    const view = render(
      'Look here.\n| Name | Rows |\n|---|---|\n| `Book` | $x^2$ |\n| Loan | 3 |\nNow count.',
    )
    expect(view.findAll('[role="columnheader"]').map((cell) => cell.text())).toEqual([
      'Name',
      'Rows',
    ])
    expect(view.findAll('[role="row"]')).toHaveLength(3)
    expect(view.get('[role="cell"] code').text()).toBe('Book')
    expect(view.find('[role="cell"] .katex').exists()).toBe(true)
    expect(view.text()).toMatch(/^Look here\./)
    expect(view.text()).toMatch(/Now count\.$/)
    expect(view.text()).not.toContain('|')
  })

  it('shows a program with its indentation and leaves formulas and tables inside it alone', () => {
    const program = 'total = 0\nfor d in [3, 1]:\n    total = total * 4 + d\n| a | $x$ |\n| b | 2 |'
    const view = render('Read `total` first.\n\n```python\n' + program + '\n```\n\nThen $x^2$.')
    const code = view.get('.study-code')
    expect(code.element.textContent).toBe(program)
    expect(code.attributes('tabindex')).toBe('0')
    expect(view.findAll('code').map((item) => item.text())[0]).toBe('total')
    expect(view.find('[role="table"]').exists()).toBe(false)
    expect(view.findAll('.katex')).toHaveLength(1)
    expect(view.text()).not.toContain('```')
    expect(view.text()).toMatch(/^Read/)
    expect(render('```\nno end').text()).toContain('```')
  })

  it('keeps uneven rows, absolute values and a single row as plain text', () => {
    for (const text of ['| a | b |\n| c |', '|x| is positive', '| only | one |']) {
      const view = render(text)
      expect(view.find('[role="table"]').exists()).toBe(false)
      expect(view.text()).toContain('|')
    }
  })
})
