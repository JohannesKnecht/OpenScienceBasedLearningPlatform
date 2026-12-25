<script setup lang="ts">
import { computed, nextTick, ref, useId } from 'vue'
import type { CourseProblem } from '../content/model'
import { acceptsAnswer, misspelled } from '../lib/answers'
import { t } from '../lib/language'
import StudyText from './StudyText.vue'

const props = defineProps<{
  unit: CourseProblem
  active: boolean
  review?: boolean
  alternate?: boolean
  /** What to say after a wrong answer in a review. */
  miss?: string
}>()
const emit = defineEmits<{ solved: [assisted: boolean]; reviewed: [correct: boolean]; next: [] }>()
const assisted = ref(false)
const keyboard = computed(() => {
  const values = props.unit.answers
  if (values.every((a) => /^[0-9]+$/.test(a))) return 'numeric'
  if (values.every((a) => /^[0-9]+[.,][0-9]+$/.test(a))) return 'decimal'
  return 'text'
})
const id = useId()
const input = ref<HTMLInputElement>()
const value = ref('')
const result = ref<'correct' | 'miss' | 'shown'>()
const almost = ref(false)
function check() {
  if (result.value || !value.value.trim()) return
  const correct = acceptsAnswer(props.unit, value.value)
  // A slip in the spelling says nothing about the matter, so it costs nothing.
  almost.value = !correct && misspelled(props.unit.answers, value.value)
  if (almost.value) return
  if (!correct) assisted.value = true
  result.value = correct ? 'correct' : 'miss'
  if (props.review) emit('reviewed', correct)
}
async function retry() {
  value.value = ''
  result.value = undefined
  await nextTick()
  input.value?.focus()
}
</script>

<template>
  <div class="exercise">
    <h3>
      {{ review ? t('Solve from memory') : alternate ? t('Review problem') : t('Try it yourself') }}
    </h3>
    <p><StudyText :text="unit.task" /></p>
    <form v-if="result !== 'shown'" @submit.prevent="check">
      <label :for="id">{{ t('Your answer') }}</label>
      <input
        :id="id"
        ref="input"
        v-model="value"
        maxlength="120"
        type="text"
        :inputmode="keyboard"
        :readonly="!!result"
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
        @input="((result = undefined), (almost = false))"
      />
      <button v-if="!result" class="ui-button primary" :disabled="!value.trim()">
        {{ t('Check answer') }}
      </button>
    </form>
    <div aria-live="polite">
      <p v-if="almost" class="miss">{{ t('Almost. Look at the spelling.') }}</p>
      <p v-if="result === 'miss'" class="miss">
        {{
          review
            ? (miss ?? t('Not quite. This problem will return sooner.'))
            : t('Not quite. Compare your reasoning and retry.')
        }}
      </p>
      <div v-if="result" class="reasoning">
        <h4>{{ result === 'correct' ? t('Correct') : t('Worked solution') }}</h4>
        <p><StudyText :text="unit.solution" /></p>
        <p v-if="result !== 'correct'">
          {{ t('Accepted answer') }} · <strong>{{ unit.answers[0] }}</strong>
        </p>
      </div>
    </div>
    <button v-if="review && result" class="ui-button primary" type="button" @click="emit('next')">
      {{ t('Continue') }}
    </button>
    <button
      v-else-if="result === 'correct' && active"
      type="button"
      class="ui-button primary save"
      @click="emit('solved', assisted)"
    >
      {{ t('Save & continue') }}
    </button>
    <button v-else-if="result" type="button" class="ui-button" @click="retry">
      {{ t('Try again') }}
    </button>
    <button v-else-if="!active" class="ui-button" type="button" @click="result = 'shown'">
      {{ t('Show worked solution') }}
    </button>
  </div>
</template>

<style scoped>
.exercise {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
  line-height: 1.65;
}
h3 {
  font-size: 17px;
}
form {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
label {
  width: 100%;
  font-size: 14px;
  font-weight: 720;
}
input {
  flex: 1 1 140px;
  width: 100%;
  min-width: 0;
  border-radius: 12px;
  padding: 10px 12px;
  min-height: 46px;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  color: inherit;
  font: inherit;
  font-size: 16px;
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
.ui-button {
  justify-self: start;
  min-height: 44px;
}
</style>
