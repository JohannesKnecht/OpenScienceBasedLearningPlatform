import { renderToString } from 'katex'

/**
 * Code, a formula on a line of its own and a formula in a sentence. Code wins. The signs around a short formula
 * stand close to it, and no digit follows, so prices like “$5 to $10” stay text.
 */
export const MARKED =
  /`([^`\n]+)`|(?<![\\$])\$\$((?:\\[\s\S]|[^\\`$])+)\$\$(?!\$)|(?<![\\$])\$(?!\s)((?:\\[^\n]|[^\\`$\n])+)(?<!\s)\$(?![\d$])/g

/** Draw a formula or throw an error. Authors may type an empty box as it is. */
export function drawFormula(tex: string, display = false) {
  return renderToString(tex.trim(), {
    displayMode: display,
    output: 'htmlAndMathml',
    trust: false,
    strict: 'error',
    throwOnError: true,
    maxExpand: 256,
    maxSize: 12,
    macros: { '□': '\\square' },
  })
}
