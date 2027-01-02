import { h, type VNode } from 'vue'

// Parse a closed subset of mathematical notation. Only this module creates
// MathML elements. Input can supply text nodes but never attributes or tags.
const letters = new Map(Object.entries({
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ϵ', varepsilon: 'ε', zeta: 'ζ',
  eta: 'η', theta: 'θ', iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ',
  pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ', upsilon: 'υ', phi: 'ϕ', varphi: 'φ', chi: 'χ',
  psi: 'ψ', omega: 'ω', Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π',
  Sigma: 'Σ', Upsilon: 'Υ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω', ell: 'ℓ', hbar: 'ℏ',
  vartheta: 'ϑ', varrho: 'ϱ', aleph: 'ℵ', angle: '∠', triangle: '△', vdots: '⋮', ddots: '⋱',
}))
const operators = new Map(Object.entries({
  cdot: '⋅', times: '×', le: '≤', leq: '≤', ge: '≥', geq: '≥', ne: '≠', neq: '≠', approx: '≈',
  int: '∫', div: '÷', sum: '∑', circ: '∘', square: '□', infty: '∞', neg: '¬', lor: '∨',
  land: '∧', dots: '…', mid: '∣', pm: '±', rangle: '⟩', partial: '∂', in: '∈', cdots: '⋯',
  oplus: '⊕', cap: '∩', ldots: '…', langle: '⟨', lceil: '⌈', rceil: '⌉', lfloor: '⌊',
  rfloor: '⌋', top: '⊤', lvert: '|', rvert: '|', vert: '|', bmod: 'mod', nabla: '∇',
  exists: '∃', prime: '′', forall: '∀', bowtie: '⋈', cup: '∪', subseteq: '⊆', otimes: '⊗',
  sim: '∼', parallel: '∥', bullet: '∙', dagger: '†', lVert: '‖', rVert: '‖', Vert: '‖',
  varnothing: '∅', emptyset: '∅', perp: '⟂', star: '⋆', setminus: '∖', gg: '≫', odot: '⊙',
  notin: '∉', oint: '∮', prod: '∏', ll: '≪', succeq: '⪰', subsetneq: '⊊', preceq: '⪯',
  cong: '≅', propto: '∝', wedge: '∧', iint: '∬', iiint: '∭', to: '→', leftarrow: '←',
  mapsto: '↦', twoheadrightarrow: '↠', Rightarrow: '⇒', gets: '←', leftrightarrow: '↔',
  iff: '⇔', rightleftharpoons: '⇌', uparrow: '↑', rightharpoonup: '⇀', rightarrow: '→',
  downarrow: '↓', nearrow: '↗', searrow: '↘', hookrightarrow: '↪', rightrightarrows: '⇉',
  longrightarrow: '⟶', longmapsto: '⟼', Leftarrow: '⇐', Leftrightarrow: '⇔', implies: '⟹',
  equiv: '≡', simeq: '≃', asymp: '≍', leqslant: '⩽', geqslant: '⩾', lesssim: '≲', gtrsim: '≳',
  prec: '≺', succ: '≻', nmid: '∤', colon: ':', mp: '∓', ast: '∗', vee: '∨', nexists: '∄',
  subset: '⊂', supset: '⊃', supseteq: '⊇', supsetneq: '⊋', ni: '∋', complement: '∁',
  restriction: '↾', sqcup: '⊔', bigcup: '⋃', bigcap: '⋂', bigsqcup: '⨆', bigoplus: '⨁',
  bigotimes: '⨂', bigwedge: '⋀', bigvee: '⋁', coprod: '∐', triangleleft: '◁',
  trianglelefteq: '⊴', rtimes: '⋊', ltimes: '⋉', vdash: '⊢', models: '⊨', bot: '⊥',
  '%': '%', '{': '{', '}': '}', '|': '‖',
}))
const functions = new Set([
  'log', 'cos', 'sin', 'ln', 'tan', 'sec', 'max', 'min', 'arctan', 'arccos', 'arcsin', 'csc',
  'dim', 'ker', 'cot', 'det', 'exp', 'deg', 'lim', 'sup', 'liminf', 'tanh', 'arg', 'inf', 'gcd',
  'limsup', 'sinh', 'cosh', 'coth', 'hom',
])
const accents = new Map(Object.entries({
  bar: '¯', overline: '¯', hat: '^', widehat: '^', dot: '˙', ddot: '¨', vec: '→',
  tilde: '˜', widetilde: '˜', check: 'ˇ', overrightarrow: '→',
}))
const stretched = ['overline', 'widehat', 'widetilde', 'overrightarrow']
const spaces = new Map(Object.entries({
  ',': '0.167em', ';': '0.28em', ' ': '0.33em', quad: '1em', qquad: '2em', '!': '-0.167em',
}))
const fonts = new Map(Object.entries({
  mathrm: 'normal', mathsf: 'sans', mathbf: 'bold', boldsymbol: 'bold',
  mathcal: 'script', mathbb: 'double', mathfrak: 'fraktur',
}))
const doubles = Array.from('𝔸𝔹ℂ𝔻𝔼𝔽𝔾ℍ𝕀𝕁𝕂𝕃𝕄ℕ𝕆ℙℚℝ𝕊𝕋𝕌𝕍𝕎𝕏𝕐ℤ')
const scripts = Array.from('𝒜ℬ𝒞𝒟ℰℱ𝒢ℋℐ𝒥𝒦ℒℳ𝒩𝒪𝒫𝒬ℛ𝒮𝒯𝒰𝒱𝒲𝒳𝒴𝒵')
// Six signs stand between Z and a in the character table.
const frakturs = Array.from('𝔄𝔅ℭ𝔇𝔈𝔉𝔊ℌℑ𝔍𝔎𝔏𝔐𝔑𝔒𝔓𝔔ℜ𝔖𝔗𝔘𝔙𝔚𝔛𝔜ℨ' + '[\\]^_`' + '𝔞𝔟𝔠𝔡𝔢𝔣𝔤𝔥𝔦𝔧𝔨𝔩𝔪𝔫𝔬𝔭𝔮𝔯𝔰𝔱𝔲𝔳𝔴𝔵𝔶𝔷')
const alphabets = new Map([['double', doubles], ['script', scripts], ['fraktur', frakturs]])
const fences = new Map([['pmatrix', ['(', ')']], ['bmatrix', ['[', ']']], ['vmatrix', ['|', '|']]])

function identifier(symbol: string, font: string) {
  symbol = alphabets.get(font)?.[symbol.charCodeAt(0) - 65] ?? symbol
  if (font === 'bold') return h('mi', { mathvariant: 'normal', class: 'math-bold' }, symbol)
  if (font === 'sans') return h('mi', { mathvariant: 'normal', class: 'math-sans' }, symbol)
  return font || /^[Α-Ω]$/.test(symbol)
    ? h('mi', { mathvariant: 'normal' }, symbol)
    : h('mi', symbol)
}

function fail(): never {
  throw new Error('Unsupported mathematical notation')
}

const row = (items: VNode[]) => items.length === 1 ? items[0]! : h('mrow', items)
const op = (symbol: string) => h('mo', symbol)

export function equation(source: string, display = false): VNode | null {
  if (source.length > 512 || !source.trim() || /[\x00-\x08\x0b-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(source)) return null
  // Some inline input escapes an operator twice. In a matrix the double
  // backslash must retain its row separator meaning.
  const input = source.includes('\\begin')
    ? source
    : source.replace(/\\\\(?=(?:cdot|partial|ge)(?![a-zA-Z]))/g, '\\')
  const tokens = input.match(/\\(?:[A-Za-z]+|.)|./gsu)!
  let at = 0

  function peek() {
    while (at < tokens.length && /^\s$/.test(tokens[at]!)) at++
    return tokens[at] ?? ''
  }
  function take() {
    const token = peek()
    if (!token) fail()
    at++
    return token
  }
  function expect(token: string) {
    if (take() !== token) fail()
  }
  function text() {
    expect('{')
    let value = ''
    while (at < tokens.length) {
      const token = tokens[at++]!
      if (token === '}') return value
      if (token === '{' || token.startsWith('\\')) fail()
      value += token
    }
    return fail()
  }

  function table(depth: number, font: string): VNode {
    const name = text()
    const fence = fences.get(name)
    if (!fence && !['aligned', 'cases'].includes(name)) fail()
    const rows: VNode[] = []
    let cells: VNode[] = []
    for (;;) {
      if (rows.length >= 16 || cells.length >= 12) fail()
      cells.push(h('mtd', [sequence(depth, font, ['&', '\\\\', '\\end'])]))
      const stop = take()
      if (stop === '&') continue
      rows.push(h('mtr', cells))
      cells = []
      if (stop === '\\end') break
    }
    if (text() !== name) fail()
    const body = h('mtable', { class: name === 'aligned' ? 'math-align' : 'math-array' }, rows)
    if (fence) return row([op(fence[0]!), body, op(fence[1]!)])
    if (name === 'cases') return row([op('{'), body])
    return body
  }

  function atom(depth: number, font: string, digits = false): VNode {
    if (depth > 24) fail()
    const token = take()
    const arg = () => atom(depth + 1, font)
    if (token === '{') {
      const group = sequence(depth + 1, font, ['}'])
      expect('}')
      return group
    }
    if (/^[0-9]$/.test(token)) {
      let number = token
      while (digits) {
        while (/^\d$/.test(tokens[at] ?? '')) number += tokens[at++]
        // A comma inside a number is written {,}. A plain comma separates the items of a list.
        const comma = tokens.slice(at, at + 3).join('') === '{,}'
        const point = tokens[at] === '.' && !number.includes('.')
        const next = at + (comma ? 3 : 1)
        if (!(comma || point) || !/^\d$/.test(tokens[next] ?? '')) break
        number += comma ? ',' : '.'
        at = next
      }
      return h('mn', font === 'bold' ? { class: 'math-bold' } : null, number)
    }
    if (/^\p{L}$/u.test(token)) return identifier(token, font)
    if (token === '-') return op('−')
    if (/^[=()+./,\[\]|<>;!:*÷×?□−≠·≤≥±²]$/.test(token)) return op(token)
    if (!token.startsWith('\\')) fail()
    const command = token.slice(1)
    if (letters.has(command)) return identifier(letters.get(command)!, font)
    if (operators.has(command)) return op(operators.get(command)!)
    if (functions.has(command)) return h('mi', command.replace(/^lim(?=inf|sup)/, 'lim '))
    if (spaces.has(command)) return h('mspace', { width: spaces.get(command) })
    if (fonts.has(command)) return atom(depth + 1, fonts.get(command)!)
    if (accents.has(command)) return h('mover', { accent: 'true' }, [
      arg(), h('mo', { stretchy: String(stretched.includes(command)) }, accents.get(command)!),
    ])
    switch (command) {
      case 'frac': return h('mfrac', [arg(), arg()])
      case 'tfrac':
      case 'dfrac': return h('mstyle', { displaystyle: command === 'dfrac' ? 'true' : 'false' },
        [h('mfrac', [arg(), arg()])])
      case 'binom': return row([op('('), h('mfrac', { linethickness: '0' }, [arg(), arg()]), op(')')])
      case 'sqrt': {
        if (peek() !== '[') return h('msqrt', [arg()])
        take()
        const degree = sequence(depth + 1, font, [']'])
        expect(']')
        return h('mroot', [arg(), degree])
      }
      case 'pmod': return row([h('mspace', { width: '0.5em' }), op('('), h('mi', 'mod'),
        h('mspace', { width: '0.33em' }), arg(), op(')')])
      case 'not': {
        const sign = take()
        const symbol = operators.get(sign.slice(1)) ?? (/^[=<>]$/.test(sign) ? sign : fail())
        return op((symbol + '\u0338').normalize())
      }
      case 'overset':
      case 'stackrel': {
        const above = arg()
        return h('mover', [arg(), above])
      }
      case 'underset': {
        const below = arg()
        return h('munder', [arg(), below])
      }
      case 'text': return h('mtext', text().replaceAll(' ', '\u00a0'))
      case 'operatorname': return h('mi', { mathvariant: 'normal' }, text())
      case 'begin': return table(depth + 1, font)
      case 'boxed': return h('mrow', { class: 'math-box' }, [arg()])
      case 'xrightarrow': return h('mover', [h('mo', { stretchy: 'true' }, '→'), arg()])
      case 'left': {
        const open = arg()
        const inside = sequence(depth + 1, font, ['\\right'])
        expect('\\right')
        return row([open, inside, arg()])
      }
      case 'bigl':
      case 'bigr': return arg()
      default: return fail()
    }
  }

  function sequence(depth: number, font: string, stops: string[]): VNode {
    const parts: VNode[] = []
    let displayStyle = false
    while (peek() && !stops.includes(peek())) {
      if (peek() === '\\rm') { take(); font = 'normal'; continue }
      if (peek() === '\\displaystyle') { take(); displayStyle = true; continue }
      const base = atom(depth, font, true)
      let sub: VNode | undefined, sup: VNode | undefined, prime: VNode | undefined
      while (['^', '_', "'"].includes(peek())) {
        const token = take()
        if (token === "'") {
          let primes = '′'
          while (peek() === "'") { take(); primes += '′' }
          if (prime || sup) fail()
          prime = op(primes)
        } else if (token === '^') {
          if (sup) fail()
          sup = atom(depth + 1, font)
        } else {
          if (sub) fail()
          sub = atom(depth + 1, font)
        }
      }
      if (prime) sup = sup ? row([prime, sup]) : prime
      if (sub && sup) parts.push(h('msubsup', [base, sub, sup]))
      else if (sub) parts.push(h('msub', [base, sub]))
      else if (sup) parts.push(h('msup', [base, sup]))
      else parts.push(base)
    }
    return displayStyle ? h('mstyle', { displaystyle: 'true' }, parts) : row(parts)
  }

  try {
    const expression = sequence(0, '', [])
    return h('math', { display: display ? 'block' : 'inline' }, [expression])
  } catch {
    return null
  }
}
