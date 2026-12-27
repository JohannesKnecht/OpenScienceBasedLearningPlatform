<script lang="ts">
import type { Track } from '../runtime/model'

export function fieldArt(field: Track) {
  return field.courseIds[0] ?? field.id
}
</script>

<script setup lang="ts">
defineProps<{ subject: string }>()
</script>

<template>
  <svg viewBox="0 0 124 96" aria-hidden="true" fill="none" stroke="#154d42" stroke-width="4">
    <path d="M22 68 55 31 95 59M55 31 97 17" />
    <circle cx="22" cy="68" r="13" fill="#cefa97" />
    <circle cx="55" cy="31" r="12" fill="#fff" />
    <circle cx="95" cy="59" r="15" fill="#ffa063" />
    <circle cx="97" cy="17" r="7" fill="#fff" />
  </svg>
</template>
