<script setup lang="ts">
import { renderToString } from 'katex'
import 'katex/dist/katex.min.css'
import { computed } from 'vue'
import { autoMath } from '../lib/autoMath'
import { explained } from '../lib/screens'
import StudySegments, { type Segment } from './StudySegments.vue'

const props = defineProps<{ text: string; words?: Record<string, string> }>()
defineEmits<{ word: [word: string] }>()

function equation(tex: string, display: boolean, fallback: string): Segment {
  // Only KaTeX-generated markup reaches v-html. Keep errors and source text in Vue text nodes.
  if (tex.trim() && tex.length <= 2048) {
    try {
      const html = renderToString(tex.trim(), {
        displayMode: display,
        output: 'htmlAndMathml',
        trust: false,
        strict: 'error',
        throwOnError: true,
        maxExpand: 256,
        maxSize: 12,
      })
      return { kind: 'math', html, display }
    } catch {
      // An unsupported expression must not prevent the rest of the lesson from loading.
    }
  }
  return { kind: 'text', value: fallback }
}

function inline(source: string, seen: Set<string>) {
  const result: Segment[] = []
  function prose(text: string) {
    if (!text) return
    for (const { value, math } of autoMath(text)) {
      if (math) result.push(equation(value, false, value))
      else if (props.words)
        for (const part of explained(value, props.words, seen))
          result.push(
            part.word === undefined
              ? { kind: 'text', value: part.text }
              : { kind: 'word', value: part.text, word: part.word },
          )
      else result.push({ kind: 'text', value })
    }
  }

  // Code wins over math. Inline delimiters hug the expression and cannot close
  // immediately before a digit, so prices like "$5 to $10" stay literal.
  const marked =
    /`([^`\n]+)`|(?<![\\$])\$\$((?:\\[\s\S]|[^\\`$])+)\$\$(?!\$)|(?<![\\$])\$(?!\s)((?:\\[^\n]|[^\\`$\n])+)(?<!\s)\$(?![\d$])/g
  let from = 0
  for (const match of source.matchAll(marked)) {
    prose(source.slice(from, match.index))
    const [found, code, display, short] = match
    if (code !== undefined) result.push({ kind: 'code', value: code })
    else result.push(equation(display ?? short!, display !== undefined, found))
    from = match.index + found.length
  }
  prose(source.slice(from))
  return result
}

/** Lines that start and end with | form a small table. Its first line is the header. */
function table(source: string, seen: Set<string>) {
  const rows = source
    .trim()
    .split('\n')
    .map((line) => line.trim().slice(1, -1).split('|'))
    .filter((row) => !row.every((cell) => /^\s*:?-+:?\s*$/.test(cell)))
  const even = rows.length > 1 && rows.every((row) => row.length === rows[0]!.length)
  return even ? rows.map((row) => row.map((cell) => inline(cell.trim(), seen))) : undefined
}

type Block = { rows?: Segment[][][]; code?: string; segments: Segment[] }

/** A program stands between two lines of three backticks. Lines between | signs form a table. */
const LAID_OUT = /^```\w*\n([\s\S]*?)\n```[ ]*(?:\n|$)|(?:^\|.*\|[ ]*(?:\n|$)){2,}/gm

const blocks = computed(() => {
  const result: Block[] = []
  const seen = new Set<string>()
  let from = 0
  for (const match of props.text.matchAll(LAID_OUT)) {
    const code = match[1]
    const rows = code === undefined ? table(match[0], seen) : undefined
    if (code === undefined && !rows) continue
    const before = props.text.slice(from, match.index).replace(/\n+$/, '')
    if (before) result.push({ segments: inline(before, seen) })
    result.push({ rows, code, segments: [] })
    from = match.index + match[0].length
  }
  const rest = from ? props.text.slice(from).replace(/^\n+/, '') : props.text
  if (rest || !result.length) result.push({ segments: inline(rest, seen) })
  return result
})
</script>
<template>
  <span class="study-text"
    ><template v-for="(block, at) in blocks" :key="at"
      ><span v-if="block.rows" class="study-table" tabindex="0"
        ><span role="table"
          ><span v-for="(row, y) in block.rows" :key="y" role="row"
            ><span v-for="(cell, x) in row" :key="x" :role="y ? 'cell' : 'columnheader'"
              ><StudySegments
                :segments="cell"
                @word="$emit('word', $event)" /></span></span></span></span
      ><code v-else-if="block.code !== undefined" class="study-code" tabindex="0">{{
        block.code
      }}</code
      ><StudySegments v-else :segments="block.segments" @word="$emit('word', $event)" /></template
  ></span>
</template>
<style scoped>
.study-text {
  min-width: 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
/* A program keeps its indentation. A long line scrolls on its own. */
.study-code {
  display: block;
  max-width: 100%;
  margin-block: 0.6em;
  padding: 0.7em 0.9em;
  overflow-x: auto;
  white-space: pre;
  overflow-wrap: normal;
  font-size: 0.88em;
  line-height: 1.5;
  border: 1px solid var(--color-border);
  border-radius: 0.5em;
  background: var(--color-surface-strong);
  scrollbar-width: thin;
}
/* Spans, because a paragraph may hold this text. A wide table scrolls on its own. */
.study-table {
  display: block;
  max-width: 100%;
  margin-block: 0.6em;
  overflow-x: auto;
  white-space: normal;
  overflow-wrap: normal;
  scrollbar-width: thin;
}
.study-table [role='table'] {
  display: table;
  border-collapse: collapse;
  font-size: 0.92em;
}
.study-table [role='row'] {
  display: table-row;
}
.study-table [role='cell'],
.study-table [role='columnheader'] {
  display: table-cell;
  padding: 0.35em 0.8em;
  border: 1px solid var(--color-border);
}
.study-table [role='columnheader'] {
  font-weight: 600;
  background: var(--color-surface-strong);
}
</style>
