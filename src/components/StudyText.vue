<script setup lang="ts">
import { computed } from 'vue'
import { MARKED } from '../lib/formula'
import { explained } from '../lib/screens'
import { blocksOf } from '../lib/studyText'
import StudySegments, { type Segment } from './StudySegments.vue'

const props = defineProps<{ text: string; words?: Record<string, string> }>()
defineEmits<{ word: [word: string] }>()

function inline(source: string, seen: Set<string>) {
  const result: Segment[] = []
  function prose(text: string) {
    if (!text) return
    if (!props.words) result.push({ kind: 'text', value: text })
    else for (const part of explained(text, props.words, seen)) {
      result.push(part.word === undefined
        ? { kind: 'text', value: part.text }
        : { kind: 'word', value: part.text, word: part.word })
    }
  }

  let from = 0
  for (const match of source.matchAll(MARKED)) {
    prose(source.slice(from, match.index))
    const [found, code, display, short] = match
    if (code !== undefined) result.push({ kind: 'code', value: code })
    else result.push({ kind: 'math', value: display ?? short!, display: display !== undefined })
    from = match.index + found.length
  }
  prose(source.slice(from))
  return result
}

const blocks = computed(() => {

  const seen = new Set<string>()
  return blocksOf(props.text).map((block) => ({
    code: 'code' in block ? block.code : undefined,
    rows:
      'rows' in block ? block.rows.map((row) => row.map((cell) => inline(cell, seen))) : undefined,
    segments: 'text' in block ? inline(block.text, seen) : [],
  }))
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
