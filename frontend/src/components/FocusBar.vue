<script setup lang="ts">
import { useRouter, type RouteLocationRaw } from 'vue-router'
import { goBack } from '../lib/goBack'
import { t } from '../lib/language'

/** One thing fills the page: only a way out and how far it goes stand above it. Practice has no end that a bar could show. */
defineProps<{ to: RouteLocationRaw; value?: number; label?: string }>()
const router = useRouter()
</script>

<template>
  <header class="focus-bar">
    <a
      class="close"
      :href="router.resolve(to).href"
      :aria-label="t('Close')"
      @click.exact.prevent="goBack(router, to)"
    >
      <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15" /></svg>
    </a>
    <progress v-if="label" :value="value" max="1" :aria-label="label" />
  </header>
</template>

<style scoped>
.focus-bar {
  position: sticky;
  top: 0;
  z-index: 5;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: calc(10px + env(safe-area-inset-top)) 0 10px;
  background: var(--color-background);
}
.close {
  flex: none;
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  margin-left: -10px;
  border-radius: 50%;
  color: var(--color-text-soft);
}
.close:hover {
  background: var(--color-surface-strong);
}
.close svg {
  width: 22px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2.2;
  stroke-linecap: round;
}
progress {
  flex: 1;
  height: 12px;
  appearance: none;
  border: 0;
  border-radius: 99px;
  overflow: hidden;
  background: var(--color-surface-strong);
}
progress::-webkit-progress-bar {
  background: var(--color-surface-strong);
}
progress::-webkit-progress-value {
  border-radius: 99px;
  background: var(--color-accent);
  transition: inline-size 0.35s ease-out;
}
progress::-moz-progress-bar {
  border-radius: 99px;
  background: var(--color-accent);
}
</style>
