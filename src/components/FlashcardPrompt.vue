<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, useId } from 'vue'
import type { Question } from '../runtime/model'
import type { CardKind, Flashcard } from '../lib/flashcardEngine'
import { canType } from '../lib/answers'
import { intoSight } from '../lib/intoSight'
import { t } from '../lib/language'
import { shuffled } from '../lib/screens'
import LessonFigure from './LessonFigure.vue'
import LessonQuestion from './LessonQuestion.vue'
import StudyText from './StudyText.vue'

const props = defineProps<{
  card: Flashcard

  note?: string

  onward?: string

  stay?: boolean

  quick?: boolean
}>()
const emit = defineEmits<{ reviewed: [right: boolean]; next: [] }>()
const labels: Record<CardKind, string> = {
  translation: t('Translation'),
  definition: t('Definition'),
  theorem: t('Rule or theorem'),
}

const question = computed((): Question | undefined => {
  const { back, wrong, typed, figure } = props.card
  if (wrong?.length) return { choices: [back, ...wrong].map((text) => [text, '']), figure }
  return typed ? { answers: [canType(back) || back], figure } : undefined
})
const id = useId()
const right = ref<boolean>()
const typed = ref(false)
const go = ref<HTMLButtonElement>()
const verdict = ref<HTMLElement>()
let flash: ReturnType<typeof setTimeout> | undefined
onUnmounted(() => clearTimeout(flash))
async function answered(alone: boolean) {
  right.value = alone
  emit('reviewed', alone)

  await nextTick()
  if (alone && !props.stay) {

    if (!question.value) return emit('next')

    if (props.quick) return (flash = setTimeout(() => emit('next'), 700))
  }

  intoSight(verdict.value)
  go.value?.focus({ preventScroll: true })
}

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
  <section
    class="panel study-card flashcard"
    :class="{ quick }"
    :aria-label="t('Current flashcard')"
  >
    <div>
      <p v-if="!quick" class="eyebrow">{{ card.label ?? labels[card.kind] }}</p>
      <h2 :id="id" class="card-prompt"><StudyText :text="card.front" /></h2>
    </div>
    <LessonFigure v-if="card.figure && !question" :figure="card.figure" :open="!revealed" />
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
      <div
        v-if="right !== undefined"
        ref="verdict"
        :role="right && quick && !stay ? undefined : 'status'"
        class="verdict"
        :class="{ right }"
      >
        <strong>{{ right ? t('Correct') : t('Not yet.') }}</strong>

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

      <div v-if="right === undefined" class="knew">
        <button type="button" class="ui-button" @click="answered(false)">{{ t('Not yet') }}</button>
        <button type="button" class="ui-button primary" @click="answered(true)">
          {{ t('I knew it') }}
        </button>
      </div>
    </template>
    <template v-if="right === false || (right && (stay || !quick))">
      <slot />
      <button
        ref="go"
        type="button"
        class="ui-button primary reveal-button next"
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
  scroll-margin: 72px 0 calc(80px + env(safe-area-inset-bottom));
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
/* On a small phone a card with its answer can be longer than the screen. The way on stays in sight. */
.next,
.knew {
  position: sticky;
  bottom: calc(12px + env(safe-area-inset-bottom));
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
.quick {
  gap: 18px;
}
.quick .card-prompt {
  margin-top: 0;
  font-size: clamp(20px, 4vw, 27px);
}
@media (prefers-reduced-motion: no-preference) {
  .quick {
    animation: arrive 0.22s ease-out;
  }
  @keyframes arrive {
    from {
      opacity: 0;
      transform: translateX(18px);
    }
  }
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
