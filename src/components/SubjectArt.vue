<script lang="ts">
import type { Track } from '../runtime/model'

export function fieldArt(field: Track) {
  return field.id
}
</script>

<script setup lang="ts">
import { computed } from 'vue'
import { useLearningWorkspace } from '../lib/workspace'

const props = defineProps<{ subject: string }>()
const { content } = useLearningWorkspace()
const drawing = computed(() => content?.drawing(props.subject))
</script>

<template>
  <svg
    v-if="drawing"
    viewBox="0 0 124 96"
    fill="none"
    stroke="#1b3035"
    stroke-width="2.6"
    stroke-linejoin="round"
    stroke-linecap="round"
    aria-hidden="true"
  >
    <template v-for="([tag, attrs], i) in drawing" :key="i">
      <path v-if="tag === 'path'" v-bind="attrs" />
      <circle v-else-if="tag === 'circle'" v-bind="attrs" />
      <ellipse v-else-if="tag === 'ellipse'" v-bind="attrs" />
      <rect v-else v-bind="attrs" />
    </template>
  </svg>
  <svg v-else viewBox="0 0 124 96" aria-hidden="true" fill="none" stroke="#154d42" stroke-width="4">
    <path d="M22 68 55 31 95 59M55 31 97 17" />
    <circle cx="22" cy="68" r="13" fill="#cefa97" />
    <circle cx="55" cy="31" r="12" fill="#fff" />
    <circle cx="95" cy="59" r="15" fill="#ffa063" />
    <circle cx="97" cy="17" r="7" fill="#fff" />
  </svg>
</template>
