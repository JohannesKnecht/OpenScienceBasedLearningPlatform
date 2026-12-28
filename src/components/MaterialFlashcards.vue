<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import type { Flashcard } from '../lib/flashcardEngine'
import { t } from '../lib/language'
import LessonFigure from './LessonFigure.vue'
import StudyText from './StudyText.vue'

const props = defineProps<{
  cards: readonly Flashcard[]
  heading?: 'h2' | 'h3'
}>()
const titleId = useId()
const opened = ref<Record<string, boolean>>({})

function order(card: Flashcard) {
  if (card.preview) return 0
  return card.kind === 'translation' ? 2 : 1
}
const previews = computed(() => [...props.cards].sort((a, b) => order(a) - order(b)))
</script>

<template>
  <section v-if="cards.length" class="cards" :aria-labelledby="titleId">
    <component :is="heading ?? 'h3'" :id="titleId" class="title">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="3" y="9" width="18" height="12" rx="3" />
        <path d="M5 6h14M8 3h8" />
      </svg>
      {{ t('Flashcards') }} <span aria-hidden="true">{{ cards.length }}</span>
    </component>
    <p class="hint">
      {{ t('Answer from memory, then open a card to check. Your review dates stay the same.') }}
    </p>
    <div v-for="card in previews" :key="card.id" class="card">
      <LessonFigure
        v-if="card.figure"
        :figure="card.figure"
        :open="!opened[card.id]"
        class="picture"
      />
      <details @toggle="opened[card.id] = ($event.target as HTMLDetailsElement).open">
        <summary>
          <StudyText :text="card.front" />
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 8 5 5 5-5" /></svg>
        </summary>
        <p class="answer"><StudyText :text="card.back" /></p>
      </details>
    </div>
    <slot />
  </section>
</template>

<style scoped>
.cards {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 8px;
  line-height: 1.55;
  font-size: 14px;
}
.title,
summary {
  display: flex;
  align-items: center;
  gap: 9px;
}
.title {
  font-size: 18px;
}
.title span {
  font-size: 13px;
  padding: 3px 8px;
  border-radius: 12px;
  background: #e2f5eb;
  color: var(--color-accent-strong);
}
svg {
  width: 20px;
  flex: none;
  fill: none;
  stroke: var(--color-accent);
  stroke-width: 1.9;
  stroke-linejoin: round;
  stroke-linecap: round;
}
.hint {
  color: var(--color-text-soft);
  margin-bottom: 4px;
}
.card {
  border-radius: 12px;
  background: #f2f6f1;
}
summary {
  justify-content: space-between;
  min-height: 46px;
  padding: 11px 14px;
  border-radius: 12px;
  color: var(--color-heading);
  font-weight: 660;
  list-style: none;
  cursor: pointer;
}
summary::-webkit-details-marker {
  display: none;
}
.card:hover,
.card:has([open]) {
  background: #e9f5ed;
}
[open] summary > svg {
  transform: rotate(180deg);
}
.picture {
  padding: 12px 14px 0;
}
.answer {
  margin-inline: 14px;
  padding-block: 10px 13px;
  border-top: 1px solid #c9dfcf;
  color: var(--color-accent-strong);
}
</style>
