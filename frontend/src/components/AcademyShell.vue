<script setup lang="ts">
defineProps<{ eyebrow?: string; title: string; subtitle: string }>()
</script>

<template>
  <div class="academy-shell">
    <header>
      <p v-if="eyebrow" class="eyebrow">{{ eyebrow }}</p>
      <h1 class="page-title">{{ title }}</h1>
      <p class="muted">{{ subtitle }}</p>
    </header>
    <slot />
  </div>
</template>

<style scoped>
.academy-shell {
  display: grid;
  gap: 23px;
}
.academy-shell > header {
  max-width: 65ch;
}
</style>
