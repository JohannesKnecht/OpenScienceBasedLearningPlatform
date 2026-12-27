import { MARKED, tex } from './formula.ts'

export type Block = { text: string } | { code: string } | { rows: string[][] }

// Vertical bars inside mathematical notation and inline code belong to
// that cell, even when they occur in every row.
function cellsOf(line: string) {
  const cells: string[] = []
  const content = line.trim().slice(1, -1)
  let start = 0, index = 0
  function scan(until: number) {
    for (; index < until; index++) {
      if (content[index] === '|' && content[index - 1] !== '\\') {
        cells.push(content.slice(start, index).trim())
        start = index + 1
      }
    }
  }
  for (const match of content.matchAll(MARKED)) {
    scan(match.index)
    index += match[0].length
  }
  scan(content.length)
  cells.push(content.slice(start).trim())
  return cells
}

function table(source: string) {
  const lines = source.trim().split('\n')
  if (lines.length > 128) return
  const rows = lines.map(cellsOf)
  const width = rows[0]!.length
  if (width > 24 || width * rows.length > 1024 || rows.some(row => row.length !== width)) return
  if (rows[1]?.every(cell => /^:?-+:?$/.test(cell))) rows.splice(1, 1)
  return rows.length > 1 ? rows : undefined
}

const LAID_OUT = /^```\w*\n([\s\S]*?)\n```[ ]*(?:\n|$)|(?:^\|.*\|[ ]*(?:\n|$)){2,}/gm

export function blocksOf(text: string): Block[] {
  text = text.replaceAll('\r\n', '\n')
  // Some accepted answers consist solely of an unmarked fraction.
  if (/^\\(?:t|d)?frac\{[+-]?\d+\}\{[+-]?\d+\}$/.test(text)) return [{ text: tex(text) }]
  const result: Block[] = []
  let from = 0
  for (const match of text.matchAll(LAID_OUT)) {
    const code = match[1]
    const rows = code === undefined ? table(match[0]) : undefined
    if (code === undefined && !rows) continue
    const before = text.slice(from, match.index).replace(/\n+$/, '')
    if (before) result.push({ text: before })
    result.push(rows ? { rows } : { code: code! })
    from = match.index + match[0].length
  }
  const rest = from ? text.slice(from).replace(/^\n+/, '') : text
  if (rest || !result.length) result.push({ text: rest })
  return result
}
