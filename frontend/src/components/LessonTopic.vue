<script setup lang="ts">
import { useId } from 'vue'
import SkillSymbol from './SkillSymbol.vue'
import { t } from '../lib/language'
defineProps<{
  lessonId: string
  title: string
  index?: number
  field?: string
  badge: string | number
  expanded: boolean
  solved?: boolean
  /** The learner has skipped this topic. */
  skipped?: boolean
}>()
defineEmits<{ toggle: [] }>()
const bodyId = useId()
</script>
<template>
  <article class="topic panel" :id="'topic-' + lessonId">
    <button
      type="button"
      class="topic-title"
      :aria-expanded="expanded"
      :aria-controls="expanded ? bodyId : undefined"
      @click="$emit('toggle')"
    >
      <SkillSymbol :id="lessonId" :index="index" :field="field" :title="title" />
      <span
        >{{ title
        }}<span v-if="solved && !skipped" class="solved" :aria-label="t('Solved')"> ✓</span></span
      >
      <small>{{ skipped ? t('Taken as known') : badge }}</small>
      <svg
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        width="18"
        height="18"
        aria-hidden="true"
      >
        <path d="m5 8 5 5 5-5" />
      </svg>
    </button>
    <div v-if="expanded" :id="bodyId" class="body"><slot /></div>
  </article>
</template>
<style scoped>
.topic {
  padding: 0;
  scroll-margin-top: 12px;
  border-radius: 16px;
}
.topic-title {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px var(--pad);
  text-align: left;
  background: none;
  border: none;
  cursor: pointer;
  font-weight: 700;
  color: var(--color-heading);
  border-radius: 16px;
}
.topic-title:hover,
.topic-title[aria-expanded='true'] {
  background: #f1f7f0;
}
.topic-title[aria-expanded='true'] svg:last-child {
  transform: rotate(180deg);
}
.topic-title svg {
  color: var(--color-accent);
  flex: none;
}
.topic-title small {
  margin-left: auto;
  white-space: nowrap;
  color: var(--color-text-muted);
  font-size: 12px;
  font-weight: 600;
}
.topic {
  --pad: clamp(14px, 3vw, 26px);
  min-width: 0;
  overflow-wrap: anywhere;
}
.topic-title {
  line-height: 1.45;
}
.body {
  padding: var(--pad);
}
.solved {
  color: var(--color-accent);
}
@media (max-width: 660px) {
  .topic-title {
    gap: 7px;
    font-size: 14px;
  }
}
</style>
