<script setup lang="ts">
import { canChooseLanguage, chooseLanguage, language, languages, t } from '../lib/language'

const names = { en: 'English', de: 'Deutsch' }
</script>
<template>
  <div v-if="canChooseLanguage" class="language-toggle" role="group" :aria-label="t('Language')">
    <button
      v-for="id in languages"
      :key="id"
      type="button"
      :lang="id"
      :aria-label="names[id]"
      :aria-pressed="id === language"
      @click="id !== language && chooseLanguage(id)"
    >
      {{ id.toUpperCase() }}
    </button>
  </div>
</template>
<style scoped>
.language-toggle {
  display: inline-flex;
  flex: none;
  padding: 2px;
  border: 1px solid var(--color-border);
  border-radius: 999px;
}
.language-toggle button {
  min-width: 2.4rem;
  min-height: 2rem;
  border: 0;
  border-radius: 999px;
  background: none;
  color: var(--color-text-soft);
  font: inherit;
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
}
.language-toggle button[aria-pressed='true'] {
  background: var(--color-accent-strong);
  color: #fff;
}
</style>
