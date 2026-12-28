<script setup lang="ts">
import { nextTick, ref } from 'vue'
import { intoSight } from '../lib/intoSight'
import { t } from '../lib/language'

const sentence = t('Written and checked by AI. Mistakes are possible.')
const open = ref(false)
const tip = ref<HTMLElement>()
async function toggle() {
  open.value = !open.value
  await nextTick()
  intoSight(tip.value)
}
</script>

<template>
  <span class="ai-label">
    <button
      type="button"
      :aria-label="sentence"
      :aria-expanded="open"
      :title="sentence"
      @click="toggle"
      @blur="open = false"
      @keydown.esc="open = false"
    >
      {{ t('AI') }}
    </button>
    <span v-if="open" ref="tip" class="tip">{{ sentence }}</span>
  </span>
</template>

<style scoped>
.ai-label {
  position: relative;
  flex: none;
  justify-self: end;
  margin-inline-start: auto;
  line-height: 1.4;
}
button {
  position: relative;
  padding: 3px 8px;
  border: 0;
  border-radius: 6px;
  background: var(--color-surface-strong);
  color: var(--color-text-soft);
  font: inherit;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}
/* A finger needs more room than the small label. */
button::after {
  content: '';
  position: absolute;
  inset: -11px -8px;
}
.tip {
  position: absolute;
  z-index: 4;
  top: calc(100% + 10px);
  right: 0;
  width: max-content;
  max-width: 230px;
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--color-text);
  color: var(--color-background);
  font-size: 14px;
  font-weight: 400;
  text-align: left;
}
</style>
