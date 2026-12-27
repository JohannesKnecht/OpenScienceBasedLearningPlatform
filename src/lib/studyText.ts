export type Block = { text: string } | { code: string } | { rows: string[][] }

function table(source: string) {
  const rows = source
    .trim()
    .split('\n')
    .map((line) => line.trim().slice(1, -1).split('|'))
    .filter((row) => !row.every((cell) => /^\s*:?-+:?\s*$/.test(cell)))
  const even = rows.length > 1 && rows.every((row) => row.length === rows[0]!.length)
  return even ? rows.map((row) => row.map((cell) => cell.trim())) : undefined
}

const LAID_OUT = /^```\w*\n([\s\S]*?)\n```[ ]*(?:\n|$)|(?:^\|.*\|[ ]*(?:\n|$)){2,}/gm

export function blocksOf(text: string): Block[] {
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
