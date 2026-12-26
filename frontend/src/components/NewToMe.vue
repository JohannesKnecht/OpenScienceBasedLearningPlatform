<script setup lang="ts">
import { t } from '../lib/language'

/**
 * The way on for somebody who does not know a topic yet. It appears a moment later than the problem. So a quick second tap
 * on the button before it does nothing.
 */
</script>

<template>
  <button type="button" class="new-to-me">{{ t('This is new to me') }}</button>
</template>

<style scoped>
.new-to-me {
  justify-self: start;
  min-height: 44px;
  padding: 10px 14px 10px 0;
  border: 0;
  background: none;
  color: var(--color-accent);
  font: inherit;
  text-decoration: underline;
  text-underline-offset: 3px;
  animation: wait 0.5s;
}
@keyframes wait {
  from,
  to {
    visibility: hidden;
  }
}
</style>
