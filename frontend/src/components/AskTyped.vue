<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Question } from '../content/model'
import { acceptsAnswer, misspelled } from '../lib/answers'
import { t } from '../lib/language'
import { keyboard, replyTo } from '../lib/questions'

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
const value = ref('')
const right = (text: string) => acceptsAnswer({ answers: answers.value, task: props.asked }, text)
const shown = computed(() => props.done && !right(value.value))

function check() {
  if (props.done || !value.value.trim()) return
  if (right(value.value)) emit('solve')
  // A slip in the spelling says nothing about the matter, so it costs nothing.
  else if (misspelled(answers.value, value.value)) emit('say', t('Almost. Look at the spelling.'))
  else emit('miss', replyTo(props.question, value.value))
}
</script>

<template>
  <form @submit.prevent="check">
    <input
      :value="shown ? answers[0] : value"
      type="text"
      maxlength="120"
      :aria-labelledby="label"
      :inputmode="keyboard(answers)"
      :readonly="done"
      :class="{ right: done }"
      autocomplete="off"
      autocapitalize="off"
      spellcheck="false"
      @input="((value = ($event.target as HTMLInputElement).value), emit('go'))"
    />
    <button v-if="!done" class="ui-button primary" :disabled="!value.trim()">
      {{ t('Check') }}
    </button>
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
</style>
