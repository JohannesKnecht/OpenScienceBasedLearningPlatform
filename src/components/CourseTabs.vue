<script setup lang="ts">
import { useRoute } from 'vue-router'
import { t } from '../lib/language'
defineProps<{
  tabs: { id: string; label: string; count?: number }[]
  current: string
}>()
const route = useRoute()
</script>
<template>
  <nav class="tabs" :aria-label="t('Course contents')">
    <RouterLink
      v-for="tab in tabs"
      :key="tab.id"
      :aria-current="tab.id === current ? 'page' : undefined"
      :to="{ path: route.path, query: { ...route.query, worked: undefined, prerequisite: undefined, view: tab.id } }"
    >
      {{ tab.label }} <span v-if="tab.count">{{ tab.count }}</span>
    </RouterLink>
  </nav>
</template>
<style scoped>
.tabs {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 9rem), 1fr));
  gap: 5px;
  border-radius: 16px;
  background: #e8eee8;
  padding: 5px;
}
.tabs a {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 0 6px;
  text-align: center;
  border-radius: 12px;
  min-height: 44px;
  font-size: 14px;
  font-weight: 700;
  color: var(--color-text-soft);
  text-decoration: none;
}
.tabs span {
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: var(--color-accent);
}
.tabs a[aria-current='page'] {
  background: white;
  box-shadow: 0 1px 5px #254a301c;
  color: var(--color-heading);
}
@media (max-width: 660px) {
  .tabs {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .tabs a {
    font-size: 13px;
  }
}
</style>
