<script setup lang="ts">
import { computed } from 'vue'
import { useLearningWorkspace } from '../lib/workspace'

const props = defineProps<{ id: string; title?: string; field?: string; index?: number }>()
const { content } = useLearningWorkspace()
const geometry = computed(() => content?.symbol(props.id))
</script>

<template>
  <svg
    class="lesson-symbol"
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.8"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path v-if="geometry" :d="geometry" />
    <path v-else d="M3 5q5-2 9 1 4-3 9-1v14q-5-2-9 1-4-3-9-1ZM12 6v14" />
  </svg>
</template>
