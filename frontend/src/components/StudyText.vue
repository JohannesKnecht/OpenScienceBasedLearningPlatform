<script setup lang="ts">
import { computed } from 'vue'
const props = defineProps<{ text: string }>()
// Interpret inline code only. Authored content never injects markup.
const segments = computed(() => {
  const pattern = /`([^`\n]+)`/g
  const result: { code: boolean; value: string }[] = []
  let from = 0
  for (const match of props.text.matchAll(pattern)) {
    const start = match.index ?? 0
    if (start > from) result.push({ code: false, value: props.text.slice(from, start) })
    result.push({ code: true, value: match[1]! })
    from = start + match[0].length
  }
  if (from < props.text.length) result.push({ code: false, value: props.text.slice(from) })
  return result
})
</script>
<template>
  <span class="study-text"
    ><template v-for="(segment, index) in segments" :key="index"
      ><code v-if="segment.code">{{ segment.value }}</code
      ><template v-else>{{ segment.value }}</template></template
    ></span
  >
</template>
<style scoped>
.study-text {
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
</style>
