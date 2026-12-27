<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Question } from '../runtime/model'
import { acceptsAnswer, shownAnswer } from '../lib/answers'
import { t } from '../lib/language'
import { keyboard, replyTo } from '../lib/questions'
import { remark, widthHint } from '../lib/remarks'

const props = defineProps<{
  question: Question
  label: string
  done: boolean

  asked: string
}>()
const emit = defineEmits<{ solve: []; miss: [reply?: string]; say: [text: string]; go: [] }>()

const answers = computed(() => props.question.answers!)
const answer = computed(() => shownAnswer(answers.value, props.asked, props.question.literal))

const value = ref(props.done ? answer.value : '')
const right = (text: string) =>
  acceptsAnswer(
    { answers: answers.value, task: props.asked, literal: props.question.literal },
    text,
  )
const wrong = computed(() => props.done && !right(value.value))

function check() {
  if (props.done || !value.value.trim()) return
  if (right(value.value)) return emit('solve')
  const almost = !props.question.literal && remark(answers.value, value.value, props.asked)
  if (almost) emit('say', almost)
  else emit('miss', replyTo(props.question, value.value) ?? widthHint(answers.value, value.value))
}
</script>

<template>
  <form @submit.prevent="check">
    <input
      v-if="!wrong || value"
      :value="value"
      type="text"
      maxlength="120"
      :aria-labelledby="label"
      :inputmode="keyboard(answers)"
      :readonly="done"
      :class="{ right: done && !wrong, wrong }"
      autocomplete="off"
      autocorrect="off"
      autocapitalize="off"
      spellcheck="false"
      @input="((value = ($event.target as HTMLInputElement).value), emit('go'))"
    />
    <button v-if="!done" class="ui-button primary" :disabled="!value.trim()">
      {{ t('Check') }}
    </button>
    <p v-if="wrong" class="answer">
      {{ t('The answer is:') }} <strong>{{ answer }}</strong>
    </p>
  </form>
</template>

<style scoped>
form {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
input {
  flex: 1 1 150px;
  min-width: 0;
  min-height: 48px;
  padding: 10px 14px;
  border: 1.5px solid var(--color-border);
  border-radius: 14px;
  background: var(--color-surface);
  color: inherit;
  font: inherit;
  font-size: 17px;
}
input.right {
  border-color: #2f8f63;
  background: #e2f5ea;
}
input.wrong {
  border-color: #e5b48f;
  background: #fff3ea;
  color: #8d401c;
}
.answer {
  flex: 1 1 100%;
}
</style>
