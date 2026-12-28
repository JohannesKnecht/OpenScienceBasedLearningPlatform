<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { t } from '../lib/language'

defineProps<{ lesson?: boolean }>()
</script>

<template>
  <RouterLink class="ai-note" :to="{ name: 'how', query: { about: 'ai' } }">
    {{
      lesson
        ? t('Written and checked by AI. Mistakes are possible.')
        : t('AI writes and checks the lessons.')
    }}
    <span>{{ lesson ? t('More') : t('More about this') }}</span>
  </RouterLink>
</template>

<style scoped>
.ai-note {
  align-self: flex-start;
  padding: 6px 0;
  color: var(--color-text-soft);
  font-size: 13px;
  line-height: 1.5;
  text-decoration: none;
}
.ai-note span {
  text-decoration: underline;
  text-underline-offset: 3px;
}
.ai-note:hover {
  color: var(--color-accent);
}
</style>
