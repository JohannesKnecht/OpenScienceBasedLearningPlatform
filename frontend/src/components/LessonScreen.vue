<script setup lang="ts">
import { computed, nextTick, ref, useId } from 'vue'
import type { Screen } from '../content/model'
import { t } from '../lib/language'
import type { Marks } from '../lib/screens'
import LessonFigure from './LessonFigure.vue'
import LessonQuestion from './LessonQuestion.vue'
import StudyText from './StudyText.vue'

const props = defineProps<{
  screen: Screen
  words?: Record<string, string>
  marks: Marks
  /** The order in which choices, items, tiles and right halves appear. */
  mix: number[]
  current: boolean
  /** The learner solved this step before the page was loaded again. */
  solved?: boolean
}>()
const emit = defineEmits<{ next: []; miss: [] }>()

const id = useId()
const done = ref(!props.screen.ask || props.solved)
const word = ref('')
const button = ref<HTMLButtonElement>()
const reason = ref<HTMLElement>()
const why = computed(() => props.screen.why ?? props.screen.choices?.[0]?.[1] ?? '')
const asked = computed(() => [props.screen.text, props.screen.ask].filter(Boolean).join(' '))

async function finish() {
  done.value = true
  await nextTick()
  // The reason must not stay below the edge of the page or behind the button.
  reason.value?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })
  button.value?.focus({ preventScroll: true })
}
function toggleWord(name: string) {
  word.value = word.value === name ? '' : name
}
</script>

<template>
  <section class="screen" :class="{ past: !current }">
    <div v-if="screen.text" class="text">
      <StudyText :text="screen.text" :words="marks.text" @word="toggleWord" />
    </div>
    <p v-if="word" class="meaning" role="status">
      <StudyText :text="words?.[word] ?? ''" />
      <button type="button" class="close" :aria-label="t('Close')" @click="word = ''">×</button>
    </p>
    <LessonQuestion
      v-if="screen.ask"
      :question="screen"
      :label="id"
      :asked="asked"
      :way="screen.why"
      :mix="mix"
      :words="marks.reply"
      :solved="solved"
      @miss="emit('miss')"
      @done="finish"
      @word="toggleWord"
    >
      <p :id="id" class="ask">
        <StudyText :text="screen.ask" :words="marks.ask" @word="toggleWord" />
      </p>
    </LessonQuestion>
    <LessonFigure v-else-if="screen.figure" :figure="screen.figure" />

    <div ref="reason" class="reason" aria-live="polite">
      <p v-if="done && screen.ask" class="good">
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m4 10.5 4 4 8-9" /></svg>
        <StudyText :text="why" :words="marks.reply" @word="toggleWord" />
      </p>
    </div>
    <button
      v-if="done && current"
      ref="button"
      type="button"
      class="ui-button primary next"
      @click="emit('next')"
    >
      {{ t('Continue') }}
    </button>
  </section>
</template>

<style scoped>
.screen {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 14px;
  line-height: 1.6;
}
.text {
  font-size: 17px;
}
.ask {
  color: var(--color-heading);
  font-size: 17px;
  font-weight: 700;
}
.reason {
  scroll-margin: 72px 0 calc(80px + env(safe-area-inset-bottom));
}
.good {
  display: flex;
  gap: 10px;
  padding: 11px 14px;
  border-radius: 14px;
  background: #e2f5ea;
  color: #14523a;
  animation: rise 0.22s ease-out;
}
.good svg {
  flex: none;
  width: 22px;
  height: 22px;
  margin-top: 1px;
  fill: none;
  stroke: #2f8f63;
  stroke-width: 2.6;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.good path {
  stroke-dasharray: 20;
  animation: draw 0.3s ease-out;
}
.meaning {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 14px;
  border-radius: 14px;
  background: var(--color-surface-strong);
  font-size: 15px;
}
.close {
  flex: none;
  width: 32px;
  height: 32px;
  margin: -4px -6px;
  border: 0;
  background: none;
  color: inherit;
  font-size: 20px;
  line-height: 1;
}
.next {
  position: sticky;
  bottom: calc(12px + env(safe-area-inset-bottom));
  min-height: 50px;
  font-size: 16px;
}
.past {
  opacity: 0.75;
}
@keyframes rise {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
}
@keyframes draw {
  from {
    stroke-dashoffset: 20;
  }
}
@media (prefers-reduced-motion: reduce) {
  .good,
  .good path {
    animation: none;
  }
}
</style>
