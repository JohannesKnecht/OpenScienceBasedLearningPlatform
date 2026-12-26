<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Question } from '../content/model'
import { acceptsAnswer } from '../lib/answers'
import { t } from '../lib/language'
import { keyboard, replyTo } from '../lib/questions'
import { remark, widthHint } from '../lib/remarks'

/** Type a number, a sign or one word. */
const props = defineProps<{
  question: Question
  label: string
  done: boolean
  /** The words of the question. A reply may repeat a unit from it. */
  asked: string
}>()
const emit = defineEmits<{ solve: []; miss: [reply?: string]; say: [text: string]; go: [] }>()

const answers = computed(() => props.question.answers!)
// A step that was solved before the page was loaded again shows its answer.
const value = ref(props.done ? answers.value[0]! : '')
const right = (text: string) => acceptsAnswer({ answers: answers.value, task: props.asked }, text)
const wrong = computed(() => props.done && !right(value.value))

function check() {
  if (props.done || !value.value.trim()) return
  if (right(value.value)) return emit('solve')
  const almost = remark(answers.value, value.value, props.asked)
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
      autocapitalize="off"
      spellcheck="false"
      @input="((value = ($event.target as HTMLInputElement).value), emit('go'))"
    />
    <button v-if="!done" class="ui-button primary" :disabled="!value.trim()">
      {{ t('Check') }}
    </button>
    <p v-if="wrong" class="answer">
      {{ t('The answer is:') }} <strong>{{ answers[0] }}</strong>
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
