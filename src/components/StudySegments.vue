<script lang="ts">
export type Segment =
  | { kind: 'text' | 'code'; value: string }
  | { kind: 'math'; value: string; display: boolean }

  | { kind: 'word'; value: string; word: string }
</script>
<script setup lang="ts">
import { h } from 'vue'
import { equation } from '../lib/math'
import { language } from '../lib/language'

const Formula = ({ source, display }: { source: string; display: boolean }) =>
  equation(source, display) ?? h('span', { class: 'unavailable' },
    language === 'de' ? 'Formel nicht verfügbar' : 'Formula unavailable')

defineProps<{ segments: Segment[] }>()
defineEmits<{ word: [word: string] }>()
</script>
<template>
  <template v-for="(segment, index) in segments" :key="index"
    ><code v-if="segment.kind === 'code'" :class="{ whole: segment.value.length < 21 }">{{
      segment.value
    }}</code
    ><span
      v-else-if="segment.kind === 'math'"
      class="study-equation"
      :class="{ 'study-equation--display': segment.display }"
      ><Formula :source="segment.value" :display="segment.display" /></span
    ><button
      v-else-if="segment.kind === 'word'"
      type="button"
      class="word"
      @click="$emit('word', segment.word)"
    >
      {{ segment.value }}</button
    ><template v-else>{{ segment.value }}</template></template
  >
</template>
<style scoped>
.word {
  display: inline;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  letter-spacing: inherit;
  text-align: inherit;
  text-decoration: underline dotted var(--color-accent) 2px;
  text-underline-offset: 0.22em;
}
code {
  font-size: 0.9em;
  border-radius: 3px;
  padding: 1px 3px;
  background: var(--color-surface-strong);
  color: var(--color-accent-strong);
}
.whole {
  white-space: var(--code-space, pre);
}
.study-equation {
  display: inline-block;
  max-width: 100%;
  overflow-x: auto;
  padding: .12em .08em;
  font-size: 1.07em;
  line-height: normal;
  direction: ltr;
  vertical-align: middle;
  letter-spacing: normal;
  text-transform: none;
  overflow-wrap: normal;
  white-space: normal;
  scrollbar-width: thin;
}
.study-equation--display { display: block; margin-block: .6em; }
.study-equation :deep(math) {
  font-family: math, "Cambria Math", "STIX Two Math", "Latin Modern Math", serif;
  width: max-content;
  math-style: normal;
}
.study-equation--display :deep(math) { margin-inline: auto; }
.study-equation :deep(.math-bold) { font-weight: bold; }
.study-equation :deep(.math-sans) { font-family: sans-serif; }
.study-equation :deep(.math-box) { border: 1px solid currentColor; padding: .2em; }
.study-equation :deep(.math-align mtd:nth-child(odd)) { text-align: right; padding-right: 0; }
.study-equation :deep(.math-align mtd:nth-child(even)) { text-align: left; padding-left: 0; }
</style>
