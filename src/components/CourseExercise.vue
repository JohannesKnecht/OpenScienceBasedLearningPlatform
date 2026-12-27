<script setup lang="ts">
import { computed, nextTick, ref, useId } from 'vue'
import type { CourseProblem } from '../runtime/model'
import { intoSight } from '../lib/intoSight'
import { t } from '../lib/language'
import { shuffled } from '../lib/screens'
import LessonQuestion from './LessonQuestion.vue'
import StudyText from './StudyText.vue'

const props = defineProps<{
  unit: CourseProblem
  active: boolean
  review?: boolean
  alternate?: boolean

  miss?: string

  note?: string

  onward?: string
}>()
const emit = defineEmits<{

  answered: [shown: boolean]
  solved: []
  reviewed: [correct: boolean]
  next: []
}>()

const id = useId()
const round = ref(0)
const missed = ref(false)
const result = ref<'alone' | 'helped' | 'stopped'>()
const mix = computed(() => shuffled(props.unit.task, props.unit))

function first(correct: boolean) {
  if (missed.value) return
  missed.value = !correct
  if (props.review) emit('reviewed', correct)
}
const go = ref<HTMLButtonElement>()
const reason = ref<HTMLElement>()
async function finish(alone: boolean, shown: boolean) {
  first(alone)
  result.value = alone ? 'alone' : props.miss ? 'stopped' : 'helped'
  emit('answered', shown)
  await nextTick()

  if (props.active) intoSight(reason.value)
  go.value?.focus({ preventScroll: true })
}
function again() {
  round.value++
  missed.value = false
  result.value = undefined
}
</script>

<template>
  <div class="exercise">
    <h3>
      {{
        miss
          ? t('Can you solve this?')
          : review
            ? t('Solve from memory')
            : alternate
              ? t('Review problem')
              : t('Try it yourself')
      }}
    </h3>
    <p :id="id" class="task"><StudyText :text="unit.task" /></p>
    <LessonQuestion
      :key="round"
      :question="unit"
      :label="id"
      :asked="unit.task"
      :way="unit.solution"
      :mix="mix"
      :once="!!miss"
      :hide-offer="!!miss"
      @miss="first(false)"
      @done="finish"
    />
    <div ref="reason" class="reason" aria-live="polite">
      <p v-if="result === 'stopped'" class="miss">{{ miss }}</p>
      <div v-else-if="result" class="reasoning">
        <h4>{{ result === 'alone' ? t('Correct') : t('The way to the answer') }}</h4>
        <p><StudyText :text="unit.solution" /></p>
      </div>
      <p v-if="result === 'helped' && active && !review && !onward" class="later">
        {{ t('This comes back soon with another case.') }}
      </p>
    </div>
    <template v-if="result">
      <slot />
      <button
        v-if="review"
        ref="go"
        class="ui-button primary next"
        type="button"
        :aria-describedby="note"
        @click="emit('next')"
      >
        {{ onward ?? t('Continue') }}
      </button>
      <button
        v-else-if="active"
        ref="go"
        type="button"
        class="ui-button primary next"
        @click="emit('solved')"
      >
        {{ onward ?? t('Continue') }}
      </button>
      <button v-else ref="go" type="button" class="ui-button" @click="again">
        {{ t('Try again') }}
      </button>
    </template>
  </div>
</template>

<style scoped>
.exercise {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 14px;
  line-height: 1.65;
}
h3 {
  font-size: 17px;
}
.reason {
  scroll-margin: 72px 0 calc(80px + env(safe-area-inset-bottom));
}
.reasoning {
  border-radius: 14px;
  padding: 16px;
  background: #e9f7ee;
  color: #184c39;
}
.reasoning p {
  margin-top: 6px;
}
.miss {
  color: #8d401c;
}
.later {
  margin-top: 10px;
  color: var(--color-text-soft);
  font-size: 14px;
}
.ui-button {
  justify-self: start;
  min-height: 44px;
}
/* On a small phone the reason can be longer than the screen. The way on stays in sight. */
.next {
  position: sticky;
  bottom: calc(12px + env(safe-area-inset-bottom));
}
</style>
