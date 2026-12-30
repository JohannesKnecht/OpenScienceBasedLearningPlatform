<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue'
import LessonQuestion from './LessonQuestion.vue'
import StudyText from './StudyText.vue'
import type { Assessment, AssessmentItem, AssessmentRunResult } from '../runtime/model'
import { acceptsText, shownAnswer } from '../lib/answers'
import { intoSight } from '../lib/intoSight'
import { t } from '../lib/language'
import { mixed, shuffled } from '../lib/screens'

const props = defineProps<{
  assessment: Assessment
  submitLabel?: string
  successLabel?: string
  singleAttempt?: boolean
  hideScore?: boolean
  hideFeedback?: boolean
  requireAll?: boolean

  hideOffer?: boolean
}>()

const emit = defineEmits<{
  complete: [result: AssessmentRunResult]
}>()

const id = useId()
const answers = ref<Record<string, string>>({})

const tries = ref<Record<string, boolean>>({})
const feedback = ref<Record<string, boolean>>({})
const submitted = ref(false)
const said = ref<HTMLElement[]>([])

function resetSession(): void {
  answers.value = {}
  tries.value = {}
  feedback.value = {}
  submitted.value = false
}

watch(
  () => props.assessment.id,
  () => {
    resetSession()
  },
  { immediate: true },
)

function normalize(value: string): string {
  return value.trim().toLowerCase()
}

function evaluateItem(item: AssessmentItem, answer: string): boolean {
  if (item.type === 'problem') return !!tries.value[item.id]
  if (item.type === 'multiple-choice') {
    return answer === item.correctAnswer
  }

  if (item.type === 'text') return acceptsText(item.acceptedAnswers, answer, item.prompt)

  return normalize(answer) === item.correctOrder.map(normalize).join(' | ')
}

function answerOf(item: AssessmentItem): string {
  if (item.type === 'problem') return ''
  if (item.type === 'multiple-choice') return item.correctAnswer
  return item.type === 'text'
    ? shownAnswer(item.acceptedAnswers, item.prompt)
    : item.correctOrder.join(' | ')
}
const over = computed(() => !!props.singleAttempt && submitted.value)
const problems = computed(() => props.assessment.items.filter((item) => item.type === 'problem'))

const tried = computed(() => problems.value.every((item) => item.id in tries.value))

const older = computed(() => problems.value.length < props.assessment.items.length)
const hasAnswer = computed(() => {
  if (!tried.value) return false
  if (props.requireAll) return props.assessment.items.every(item =>
    item.type === 'problem' || !!answers.value[item.id]?.trim(),
  )
  return !older.value || Object.values(answers.value).some(answer => answer.trim())
})
const correctCount = computed(() => Object.values(feedback.value).filter(Boolean).length)

function enter() {
  if (props.assessment.items.length === 1) submitAssessment()
}
async function solve(id: string, alone: boolean) {
  tries.value[id] = alone
  if (older.value || !tried.value) return
  submitAssessment()
  await nextTick()

  intoSight(said.value[0])
}
function submitAssessment(): void {
  if (!hasAnswer.value || over.value) return
  const nextFeedback: Record<string, boolean> = {}
  const itemResults: AssessmentRunResult['itemResults'] = []

  props.assessment.items.forEach((item) => {
    const isCorrect = evaluateItem(item, answers.value[item.id] ?? '')
    nextFeedback[item.id] = isCorrect
    itemResults.push({
      itemId: item.id,
      skillId: item.skillId,
      correct: isCorrect,
    })
  })

  feedback.value = nextFeedback
  submitted.value = true

  emit('complete', {
    passed:
      Object.values(nextFeedback).filter(Boolean).length >= props.assessment.passRule.minCorrect,
    correctCount: Object.values(nextFeedback).filter(Boolean).length,
    totalCount: props.assessment.items.length,
    itemResults,
  })
}
</script>

<template>
  <section class="assessment-runner">
    <fieldset
      v-for="(item, index) in assessment.items"
      :key="item.id"
      class="assessment-runner__item"
      :aria-labelledby="id + index"
    >
      <legend class="assessment-runner__legend">
        {{ assessment.items.length > 1 ? t('Question {n}', { n: index + 1 }) : t('Quick check') }}
      </legend>
      <LessonQuestion
        v-if="item.type === 'problem'"
        :key="assessment.id"
        :question="item.question"
        :label="id + index"
        :asked="item.prompt"
        :way="item.explanation"
        :mix="shuffled(item.prompt, item.question)"
        :hide-offer="hideOffer"
        once
        @done="(alone) => solve(item.id, alone)"
      >
        <p :id="id + index" class="assessment-runner__question">
          <StudyText :text="item.prompt" />
        </p>
      </LessonQuestion>
      <p v-else :id="id + index" class="assessment-runner__question">
        <StudyText :text="item.prompt" />
      </p>

      <div v-if="item.type === 'multiple-choice'" class="assessment-runner__options">
        <label
          v-for="option in mixed(item.id, item.options)"
          :key="option"
          class="assessment-runner__option"
          :class="{ 'is-correct': over && !hideFeedback && option === item.correctAnswer }"
        >
          <input
            v-model="answers[item.id]"
            type="radio"
            :name="item.id"
            :value="option"
            :disabled="over"
          />
          <span><StudyText :text="option" /></span>
        </label>
      </div>

      <div v-else-if="item.type === 'order'" class="assessment-runner__text-block">
        <p>{{ t('Format: {format}', { format: item.options.join(' | ') }) }}</p>
        <input
          v-model="answers[item.id]"
          type="text"
          :aria-labelledby="id + index"
          :placeholder="item.options.join(' | ')"
          :readonly="over"
          @keydown.enter.prevent="enter"
        />
      </div>

      <div v-else-if="item.type === 'text'" class="assessment-runner__text-block">
        <input
          v-model="answers[item.id]"
          type="text"
          :aria-labelledby="id + index"
          :placeholder="item.placeholder"
          :readonly="over"
          @keydown.enter.prevent="enter"
        />
      </div>

      <div
        v-if="submitted && !hideFeedback"
        ref="said"
        role="status"
        class="assessment-runner__feedback"
        :class="feedback[item.id] ? 'is-correct' : 'is-wrong'"
      >
        <strong>{{ feedback[item.id] ? t('Correct!') : t('Not yet.') }}</strong>
        <p v-if="over && !feedback[item.id] && item.type !== 'problem'">
          {{ t('The answer is:') }} <StudyText :text="answerOf(item)" />
        </p>
        <p><StudyText :text="item.explanation" /></p>
      </div>
    </fieldset>

    <footer v-if="over ? !hideScore : older" class="assessment-runner__footer">
      <button
        v-if="!over"
        type="button"
        class="assessment-runner__button"
        :disabled="!hasAnswer"
        @click="submitAssessment"
      >
        {{ submitLabel ?? t('Submit assessment') }}
      </button>
      <p v-if="submitted && !hideScore" class="assessment-runner__score">
        {{ successLabel ?? t('Current score') }}: {{ correctCount }}/{{ assessment.items.length }}
      </p>
    </footer>
  </section>
</template>

<style scoped>
.assessment-runner {
  display: grid;
  gap: 1rem;
}

.assessment-runner__item {
  display: grid;
  gap: 0.85rem;
  min-width: 0;
  padding: 0 0 8px;
  border: 0;
}

.assessment-runner__legend {
  padding: 0 0 4px;
  color: var(--color-accent);
  font-size: 11px;
  letter-spacing: 0.13em;
  text-transform: uppercase;
  font-weight: 720;
}

.assessment-runner__question {
  color: var(--color-heading);
  font-weight: 650;
}
.assessment-runner__option:has(:checked) {
  border-color: var(--color-accent);
  background: var(--color-surface-strong);
}
.assessment-runner__option.is-correct {
  border-color: #2f8f5b;
  background: #edf9f1;
}
.assessment-runner__option input {
  flex: none;
  accent-color: var(--color-accent);
}
.assessment-runner__option {
  cursor: pointer;
}
.assessment-runner__button:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.assessment-runner__options,
.assessment-runner__text-block {
  display: grid;
  gap: 0.75rem;
}

.assessment-runner__option {
  display: flex;
  gap: 0.7rem;
  align-items: center;
  background: white;
  border: 1px solid var(--color-border);
  border-radius: 9px;
  min-height: 2.85rem;
  padding: 0.75rem 0.9rem;
}

.assessment-runner input[type='text'] {
  width: 100%;
  border: 1px solid var(--color-border);
  border-radius: 9px;
  min-height: 2.85rem;
  padding: 0.85rem 1rem;
  font: inherit;
  background: white;
}

.assessment-runner__feedback {
  scroll-margin: 72px 0 calc(80px + env(safe-area-inset-bottom));
  border-radius: 9px;
  padding: 0.9rem 1rem;
  display: grid;
  gap: 0.35rem;
}

.assessment-runner__feedback.is-correct {
  background: #edf9f1;
  color: #17633d;
}

.assessment-runner__feedback.is-wrong {
  background: #fff2f2;
  color: #9c2f2f;
}

.assessment-runner__footer {
  display: flex;
  gap: 0.8rem;
  align-items: center;
  flex-wrap: wrap;
}

.assessment-runner__button {
  border: 0;
  border-radius: 9px;
  min-height: 2.85rem;
  padding: 0.75rem 1rem;
  background: var(--color-accent);
  color: white;
  font-size: 0.98rem;
  font-weight: 800;
  cursor: pointer;
}

.assessment-runner__score {
  color: var(--color-text-soft);
}
</style>
