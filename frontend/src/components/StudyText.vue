<script setup lang="ts">
import { renderToString } from 'katex'
import 'katex/dist/katex.min.css'
import { computed } from 'vue'
import { autoMath } from '../lib/autoMath'

const props = defineProps<{ text: string }>()

type Segment =
  { kind: 'text' | 'code'; value: string } | { kind: 'math'; html: string; display: boolean }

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

const segments = computed(() => {
  const result: Segment[] = []
  function prose(text: string) {
    if (!text) return
    for (const { value, math } of autoMath(text)) {
      result.push(math ? equation(value, false, value) : { kind: 'text', value })
    }
  }

  // Code wins over math. Inline delimiters hug the expression and cannot close
  // immediately before a digit, so prices like "$5 to $10" stay literal.
  const marked =
    /`([^`\n]+)`|(?<![\\$])\$\$((?:\\[\s\S]|[^\\`$])+)\$\$(?!\$)|(?<![\\$])\$(?!\s)((?:\\[^\n]|[^\\`$\n])+)(?<!\s)\$(?![\d$])/g
  let from = 0
  for (const match of props.text.matchAll(marked)) {
    prose(props.text.slice(from, match.index))
    const [source, code, display, inline] = match
    if (code !== undefined) result.push({ kind: 'code', value: code })
    else result.push(equation(display ?? inline!, display !== undefined, source))
    from = match.index + source.length
  }
  prose(props.text.slice(from))
  return result
})
</script>
<template>
  <span class="study-text"
    ><template v-for="(segment, index) in segments" :key="index"
      ><code v-if="segment.kind === 'code'">{{ segment.value }}</code
      ><span
        v-else-if="segment.kind === 'math'"
        class="study-equation"
        :class="{ 'study-equation--display': segment.display }"
        v-html="segment.html"
      ></span
      ><template v-else>{{ segment.value }}</template></template
    ></span
  >
</template>
<style scoped>
.study-text {
  min-width: 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.study-text code {
  font-size: 0.9em;
  border-radius: 3px;
  padding: 1px 3px;
  background: var(--color-surface-strong);
  color: var(--color-accent-strong);
}
.study-equation {
  display: inline-block;
  max-width: 100%;
  overflow-x: auto;
  vertical-align: middle;
  letter-spacing: normal;
  text-transform: none;
  overflow-wrap: normal;
  white-space: normal;
  scrollbar-width: thin;
}
.study-equation:not(.study-equation--display) :deep(.katex) {
  font-size: 1.1em;
}
.study-equation--display {
  display: block;
  margin-block: 0.65em;
}
.study-equation--display :deep(.katex-display) {
  min-width: min-content;
  margin: 0;
  padding-block: 0.2em;
}
/* Let KaTeX break at operators before resorting to local scrolling. */
.study-equation--display :deep(.katex-display > .katex) {
  white-space: normal;
  text-wrap: balance;
}
</style>
