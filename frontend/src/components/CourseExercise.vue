<script setup lang="ts">
import { computed, nextTick, ref, useId } from 'vue'
import type { CourseProblem } from '../content/model'
import { t } from '../lib/language'
import { shuffled } from '../lib/screens'
import LessonQuestion from './LessonQuestion.vue'
import StudyText from './StudyText.vue'

const props = defineProps<{
  unit: CourseProblem
  active: boolean
  review?: boolean
  alternate?: boolean
  /** What to say after a wrong answer if only one try counts. The page then has a way on for who does not know the answer. */
  miss?: string
  /** The ID of a text that belongs to the button at the end. */
  note?: string
  /** What the button at the end says. */
  onward?: string
}>()
const emit = defineEmits<{ solved: [shown: boolean]; reviewed: [correct: boolean]; next: [] }>()

const id = useId()
const round = ref(0)
const missed = ref(false)
const result = ref<'alone' | 'helped' | 'stopped'>()
/** The learner saw the solution before they had an answer. */
const saw = ref(false)
const mix = computed(() => shuffled(props.unit.task, props.unit))

/** The first try decides when a problem returns. After that the learner still repairs the answer. */
function first(correct: boolean) {
  if (missed.value) return
  missed.value = !correct
  if (props.review) emit('reviewed', correct)
}
const go = ref<HTMLButtonElement>()
async function finish(alone: boolean, shown: boolean) {
  first(alone)
  saw.value = shown
  result.value = alone ? 'alone' : props.miss ? 'stopped' : 'helped'
  await nextTick()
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
    <div aria-live="polite">
      <p v-if="result === 'stopped'" class="miss">{{ miss }}</p>
      <div v-else-if="result" class="reasoning">
        <h4>{{ result === 'alone' ? t('Correct') : t('The way to the answer') }}</h4>
        <p><StudyText :text="unit.solution" /></p>
      </div>
      <p v-if="result === 'helped' && active && !review" class="later">
        {{ t('This comes back soon with another case.') }}
      </p>
    </div>
    <template v-if="result">
      <slot />
      <button
        v-if="review"
        ref="go"
        class="ui-button primary"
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
        class="ui-button primary save"
        @click="emit('solved', saw)"
      >
        {{ t('Save & continue') }}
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
</style>
