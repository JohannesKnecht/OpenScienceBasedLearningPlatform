<script setup lang="ts">
import { computed, nextTick, ref, useId } from 'vue'
import type { Question } from '../content/model'
import type { CardKind, Flashcard } from '../lib/flashcardEngine'
import { canType } from '../lib/answers'
import { t } from '../lib/language'
import { shuffled } from '../lib/screens'
import LessonQuestion from './LessonQuestion.vue'
import StudyText from './StudyText.vue'

const props = defineProps<{
  card: Flashcard
  /** The ID of a text that belongs to the button at the end. */
  note?: string
  /** What the button at the end says. */
  onward?: string
  /** There is something to read after a right answer. */
  stay?: boolean
}>()
const emit = defineEmits<{ reviewed: [right: boolean]; next: [] }>()
const labels: Record<CardKind, string> = {
  translation: t('Translation'),
  definition: t('Definition'),
  theorem: t('Rule or theorem'),
}
/** The app checks the answer wherever it can. Nobody can judge their own memory well. */
const question = computed((): Question | undefined => {
  const { back, wrong, typed } = props.card
  if (wrong?.length) return { choices: [back, ...wrong].map((text) => [text, '']) }
  return typed ? { answers: [canType(back) || back] } : undefined
})
const id = useId()
const right = ref<boolean>()
const typed = ref(false)
const go = ref<HTMLButtonElement>()
async function answered(alone: boolean) {
  right.value = alone
  emit('reviewed', alone)
  // A learner who has judged a card as known goes on at once.
  if (alone && !question.value && !props.stay) return emit('next')
  await nextTick()
  go.value?.focus({ preventScroll: true })
}
/** The app compares letters. Only the learner can tell that another word means the same. */
const maybeSame = computed(() => typed.value && /\p{L}{2}/u.test(props.card.back))

const revealed = ref(false)
const answer = ref<HTMLElement>()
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
        :class="{ agreed: maybeSame && right }"
        once
        @miss="typed = !!question.answers"
        @done="answered"
      />
      <div v-if="right !== undefined" role="status" class="verdict" :class="{ right }">
        <strong>{{ right ? t('Correct') : t('Not yet.') }}</strong>
        <!-- The colour of the right choice alone does not reach everybody. -->
        <p v-if="!right && card.wrong?.length">
          {{ t('The answer is:') }} <StudyText :text="card.back" />
        </p>
        <p v-if="!right && card.keep"><StudyText :text="card.keep" /></p>
      </div>
      <button
        v-if="maybeSame && right === false"
        type="button"
        class="same"
        @click="answered(true)"
      >
        {{ t('My answer means the same') }}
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
      <!-- Cards of older lessons have no wrong answers yet, so the learner says how it went. -->
      <div v-if="right === undefined" class="knew">
        <button type="button" class="ui-button" @click="answered(false)">{{ t('Not yet') }}</button>
        <button type="button" class="ui-button primary" @click="answered(true)">
          {{ t('I knew it') }}
        </button>
      </div>
    </template>
    <template v-if="right !== undefined">
      <slot />
      <button
        ref="go"
        type="button"
        class="ui-button primary reveal-button"
        :aria-describedby="note"
        @click="emit('next')"
      >
        {{ onward ?? t('Continue') }}
      </button>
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
.verdict {
  display: grid;
  gap: 6px;
  padding: 1rem;
  border-radius: 14px;
  background: #fff3ea;
  color: #7a3a18;
}
.verdict.right {
  background: #e2f5ea;
  color: #14523a;
}
.agreed :deep(input.wrong) {
  border-color: #2f8f63;
  background: #e2f5ea;
  color: inherit;
}
.same {
  justify-self: start;
  min-height: 44px;
  padding: 6px 0;
  border: 0;
  background: none;
  color: var(--color-text-soft);
  font: inherit;
  font-size: 15px;
  text-align: left;
  text-decoration: underline;
  text-underline-offset: 3px;
}
.reveal-button {
  width: 100%;
  min-height: 52px;
}
.knew {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
.knew button {
  min-height: 52px;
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
}
</style>
