// This scanner accepts a small mathematical alphabet, never arbitrary TeX.
// Ambiguous text stays readable as written. Authors can mark richer expressions explicitly.
type Segment = { value: string; math: boolean }
const symbols = new Map(
  Object.entries({
    '≤': '\\le',
    '≥': '\\ge',
    '≠': '\\ne',
    '≈': '\\approx',
    '±': '\\pm',
    '×': '\\times',
    '÷': '\\div',
    '·': '\\cdot',
    '−': '-',
    '∞': '\\infty',
    '∇': '\\nabla',
    '½': '\\tfrac{1}{2}',
  }),
)
const greek = 'αβγδεζηθικλμνξπρστυφχψωΓΔΘΛΞΠΣΦΨΩ'
const names =
  'alpha beta gamma delta varepsilon zeta eta theta iota kappa lambda mu nu xi pi rho sigma tau upsilon varphi chi psi omega Gamma Delta Theta Lambda Xi Pi Sigma Phi Psi Omega'.split(
    ' ',
  )
Array.from(greek).forEach((letter, i) => symbols.set(letter, '\\' + names[i]))
const high = '⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿⁱˣᵗ'
const low = '₀₁₂₃₄₅₆₇₈₉₊₋ₙᵢₓₜₖ'
const digits = '0123456789+-nixtk'
function script(raw: string) {
  const keys = high.includes(raw[0]!) ? high : low
  const body = Array.from(raw, (c) => digits[keys.indexOf(c)]).join('')
  return (keys === high ? '^' : '_') + '{' + body + '}'
}
const tokens = /[a-zA-Z]+|[0-9]+(?:\.[0-9]+)?|[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿⁱˣᵗ]+|[₀₁₂₃₄₅₆₇₈₉₊₋ₙᵢₓₜₖ]+|\S/gu
const operator = /^[=+−±×·÷/<>≤≥≠≈-]$/
const variable =
  /^(?:[a-zA-Z]|[abxyz][axz]|[axyz]y|ab|xu|yv|d[xtvyi]|ma|kx|mv|CV|RC|LC|IR|ms|bs|mk)$/
const fn = /^(?:sin|cos|tan|ln|log|exp)$/
const unit = /^(?:[kmnμµ]?[mgsAVFHNJWKCΩ])$/

const chemical = /\b(?:[CHNOSPK][₀₁₂₃₄₅₆₇₈₉]|[A-Z][a-z]?[⁰¹²³⁴⁵⁶⁷⁸⁹]*[⁺⁻])/u
function scan(line: string) {
  // Keep dates, links, source code and chemical formulae as written.
  const source = /==|!=|\(\)|\b(?:print|range|len)\(|\b[a-z]+\.[a-z]+\(|^[a-z] = [a-z]$|\/\/|\*\*/
  const codeTerms = /\b(?:Python|assert|assignment|binding|prints|returns)\b/
  const literal = /[[\]`$€£\\{}]|https?:|\d[-/]\d{1,2}[-/]\d/
  if (chemical.test(line) || source.test(line) || codeTerms.test(line) || literal.test(line))
    return []
  const parts = Array.from(line.matchAll(tokens), (m) => ({
    raw: m[0],
    start: m.index,
    end: m.index + m[0].length,
  }))
  const spans: { start: number; end: number; value: string }[] = []
  for (let i = 0; i < parts.length; i++) {
    const first = parts[i]!
    const prev = parts[i - 1]
    if (prev?.end === first.start && /[\p{L}\p{N}_.]/u.test(prev.raw)) continue
    if ((unit.test(first.raw) || first.raw === 'μ') && prev && /^(?:\d|[/·])/.test(prev.raw))
      continue
    if (
      /^[ms]$/.test(first.raw) &&
      /^[²³]$/.test(parts[i + 1]?.raw ?? '') &&
      parts[i + 2]?.raw !== '='
    )
      continue
    // In prose "a −2 V drop" starts with an article, not a variable.
    if (/^[Aa]$/.test(first.raw) && /^\s+[−±+-]\d/.test(line.slice(first.end, first.end + 5)))
      continue
    let needValue = true,
      strong = false,
      tex = '',
      best = '',
      end = i
    const groups: boolean[] = []
    // Bound lookahead even on malformed, deeply nested inputs.
    for (let j = i; j < Math.min(parts.length, i + 96); j++) {
      const { raw, start } = parts[j]!
      const last = parts[j - 1]
      const adjacent = last?.end === start
      if (raw === '(') {
        if (!needValue && !adjacent) break
        const root = last?.raw === '√'
        groups.push(root)
        if (!needValue) strong = true
        tex += root ? '{' : '('
        needValue = true
      } else if (raw === ')' && groups.length && !needValue) {
        tex += groups.pop() ? '}' : ')'
      } else if (raw === ',' && groups.length && !needValue) {
        tex += ', '
        needValue = true
      } else if (operator.test(raw)) {
        const sign = needValue && /^[−±-]$/.test(raw)
        if (needValue && !sign) break
        if (raw === '±' || (!sign && (!/^[/-]$/.test(raw) || !adjacent))) strong = true
        tex += (sign ? '' : ' ') + (symbols.get(raw) ?? raw) + (sign && raw !== '±' ? '' : ' ')
        needValue = true
      } else if (!needValue && adjacent && (high.includes(raw[0]!) || low.includes(raw[0]!))) {
        if (last?.raw === '′' || last?.raw === '″') break
        tex += script(raw)
        strong = true
      } else if ((raw === '′' || raw === '″') && adjacent && !needValue) {
        tex += raw === '″' ? "''" : "'"
        strong = true
      } else {
        const name = fn.test(raw)
        if (!needValue && !adjacent && !name && !/^d[xyitv]$/.test(raw)) break
        if (!needValue && !adjacent) tex += ' '
        if (raw === '√' || name) {
          tex += (raw === '√' ? '\\sqrt' : '\\' + raw) + ' '
          strong = true
          needValue = true
          continue
        }
        if (!variable.test(raw) && !/^\d/.test(raw) && !symbols.has(raw)) break
        if ((greek.includes(raw) && !unit.test(raw)) || raw === '½') strong = true
        const atom = symbols.get(raw) ?? raw
        if (last?.raw === '√') tex += '{' + atom + '}'
        else tex += (/\\[a-zA-Z]+$/.test(tex) && /^[a-zA-Z]/.test(atom) ? ' ' : '') + atom
        needValue = false
      }
      if (!groups.length && !needValue && strong) {
        best = tex
        end = j
      }
    }
    if (!best) continue
    const after = parts[end + 1]
    if (after?.start === parts[end]!.end && /[\p{L}\p{N}_]/u.test(after.raw)) continue
    spans.push({ start: first.start, end: parts[end]!.end, value: best })
    i = end
  }
  return spans
}

export function autoMath(text: string): Segment[] {
  const out: Segment[] = []
  let from = 0
  if (!/^[ \t]*(?:def |if |for |while |return |print\()/m.test(text)) {
    for (const line of text.matchAll(/[^\r\n]+/g)) {
      for (const span of scan(line[0])) {
        const start = line.index + span.start
        if (start > from) out.push({ value: text.slice(from, start), math: false })
        out.push({ value: span.value, math: true })
        from = line.index + span.end
      }
    }
  }
  if (from < text.length) out.push({ value: text.slice(from), math: false })
  return out
}
