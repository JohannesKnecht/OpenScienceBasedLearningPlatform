<script setup lang="ts">
import { computed, nextTick, ref, useId } from 'vue'
import type { Question } from '../content/model'
import type { CardKind, CardRating, Flashcard } from '../lib/flashcardEngine'
import { t } from '../lib/language'
import { canType } from '../lib/questions'
import { shuffled } from '../lib/screens'
import LessonQuestion from './LessonQuestion.vue'
import StudyText from './StudyText.vue'

const props = defineProps<{ card: Flashcard; intervals: Record<CardRating, string> }>()
const emit = defineEmits<{ rated: [rating: CardRating] }>()
const labels: Record<CardKind, string> = {
  translation: t('Translation'),
  definition: t('Definition'),
  theorem: t('Rule or theorem'),
}
const ratings = ['again', 'hard', 'good', 'easy'] as const
const ratingLabels: Record<CardRating, string> = {
  again: t('Again'),
  hard: t('Hard'),
  good: t('Good'),
  easy: t('Easy'),
}
/** The app checks the answer wherever it can. Nobody can judge their own memory well. */
const question = computed((): Question | undefined => {
  const { back, wrong, typed } = props.card
  if (wrong?.length) return { choices: [back, ...wrong].map((text) => [text, '']) }
  return typed ? { answers: [canType(back) || back] } : undefined
})
const id = useId()
const right = ref<boolean>()
const go = ref<HTMLButtonElement>()
async function answered(alone: boolean) {
  right.value = alone
  await nextTick()
  go.value?.focus({ preventScroll: true })
}

const revealed = ref(false)
const answer = ref<HTMLElement>()
const rated = ref(false)

function rate(rating: CardRating) {
  if (rated.value || (!revealed.value && right.value === undefined)) return
  rated.value = true
  emit('rated', rating)
}
async function reveal() {
  revealed.value = true
  await nextTick()
  answer.value?.focus()
}
</script>

<template>
  <section class="panel study-card flashcard" :aria-label="t('Current flashcard')">
    <div>
      <p class="eyebrow">{{ card.label ?? labels[card.kind] }}</p>
      <h2 :id="id" class="card-prompt"><StudyText :text="card.front" /></h2>
    </div>
    <template v-if="question">
      <LessonQuestion
        :question="question"
        :label="id"
        :asked="card.front"
        :mix="shuffled(card.id, question)"
        once
        @done="answered"
      />
      <p v-if="right === false && card.keep" class="card-back" role="status">
        <StudyText :text="card.keep" />
      </p>
      <button
        v-if="right !== undefined"
        ref="go"
        type="button"
        class="ui-button primary reveal-button"
        :disabled="rated"
        @click="rate(right ? 'good' : 'again')"
      >
        {{ t('Continue') }}
      </button>
    </template>
    <button
      v-else-if="!revealed"
      type="button"
      class="ui-button primary reveal-button"
      @click="reveal"
    >
      {{ t('Reveal answer') }}
    </button>
    <template v-else>
      <div class="card-back">
        <h3 ref="answer" tabindex="-1">{{ t('Answer') }}</h3>
        <p><StudyText :text="card.back" /></p>
      </div>
      <div class="rating-buttons">
        <button
          v-for="rating in ratings"
          :key="rating"
          type="button"
          class="ui-button"
          :class="{ primary: rating === 'good' }"
          @click="rate(rating)"
          :disabled="rated"
        >
          <strong>{{ ratingLabels[rating] }}</strong>
          <span>{{ intervals[rating] }}</span>
        </button>
      </div>
    </template>
  </section>
</template>

<style scoped>
.flashcard {
  width: 100%;
  min-width: 0;
  overflow-wrap: anywhere;
  max-width: 46rem;
  margin-inline: auto;
}
.study-card {
  display: grid;
  gap: 1rem;
  padding: clamp(1rem, 3.5vw, 2rem);
}
.card-prompt {
  margin: 0.35rem 0 0;
  line-height: 1.3;
}
.card-back {
  padding: 1rem;
  border: 1px solid #a7bba9;
  border-radius: 0.65rem;
  background: #edf4ed;
  color: #233d2f;
}
.card-back > :first-child {
  margin-top: 0;
}
.reveal-button {
  width: 100%;
  min-height: 52px;
}
.rating-buttons {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.75rem;
}
.rating-buttons button {
  flex-direction: column;
  min-height: 4.5rem;
  gap: 0.2rem;
}
.rating-buttons span {
  font-size: 0.8rem;
}
.caught-up h2,
.caught-up p {
  margin: 0;
}
.flashcard {
  border-top: 6px solid #91cfac;
  padding: clamp(20px, 4vw, 36px);
  gap: 24px;
}
.flashcard .eyebrow {
  display: inline-flex;
  background: #e2f5eb;
  border-radius: 30px;
  padding: 6px 12px;
}
.card-prompt {
  margin-top: 18px;
  font-size: clamp(21px, 4vw, 30px);
  letter-spacing: -0.03em;
}
.card-back {
  border: 0;
  border-radius: 14px;
  background: #f2f6f3;
}
.card-back h3 {
  margin-bottom: 8px;
  font-size: 14px;
}
.card-back p {
  font-size: 17px;
}
.rating-buttons button:first-child {
  color: #923d32;
  background: #fff2ef;
  border-color: #f5d9d4;
}
@media (max-height: 680px) and (max-width: 569px) {
  .flashcard .card-prompt {
    margin-top: 8px;
  }
  .card-back {
    padding: 10px 12px;
  }
  .card-back p {
    font-size: 16px;
    line-height: 1.4;
    margin-bottom: 4px;
  }
  .rating-buttons {
    gap: 8px;
  }
  .rating-buttons button {
    min-height: 56px;
    padding: 4px 8px;
  }
}
@media (min-width: 570px) {
  .rating-buttons {
    grid-template-columns: repeat(4, 1fr);
  }
}
</style>
