<script setup lang="ts">
defineProps<{ eyebrow?: string; title: string; subtitle: string }>()
</script>

<template>
  <div class="study-layout">
    <header>
      <p v-if="eyebrow" class="eyebrow">{{ eyebrow }}</p>
      <h1 class="page-title">{{ title }}</h1>
      <p v-if="subtitle" class="muted">{{ subtitle }}</p>
    </header>
    <slot />
  </div>
</template>

<style scoped>
.study-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  min-width: 0;
  gap: 23px;
}
.study-layout > header {
  width: 100%;
  max-width: 46rem;
  margin: auto;
}
</style>
