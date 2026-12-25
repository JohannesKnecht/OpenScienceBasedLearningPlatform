<script lang="ts">
export type Segment =
  | { kind: 'text' | 'code'; value: string }
  | { kind: 'math'; html: string; display: boolean }
  /** A word with an explanation. The learner can tap it. */
  | { kind: 'word'; value: string; word: string }
</script>
<script setup lang="ts">
defineProps<{ segments: Segment[] }>()
defineEmits<{ word: [word: string] }>()
</script>
<template>
  <template v-for="(segment, index) in segments" :key="index"
    ><code v-if="segment.kind === 'code'">{{ segment.value }}</code
    ><span
      v-else-if="segment.kind === 'math'"
      class="study-equation"
      :class="{ 'study-equation--display': segment.display }"
      v-html="segment.html"
    ></span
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
