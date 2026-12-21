<script setup lang="ts">
import { computed, ref } from 'vue'
import type { WorkedExample } from '../content/model'
const props = defineProps<{ example: WorkedExample }>()
const emit = defineEmits<{ prediction: [step: number, correct: boolean, assisted: boolean] }>()
const helped = ref(false)
function onHint(event: Event) {
  if ((event.target as HTMLDetailsElement).open) helped.value = true
}
function choose(choice: string) {
  if (selected.value || !frame.value) return
  selected.value = choice
  emit('prediction', index.value, choice === frame.value.result, helped.value)
}
const index = ref(0)
const selected = ref('')
const frames = computed(() => props.example.trace ?? [])
const frame = computed(() => frames.value[index.value])
const choices = computed(() => {
  const f = frame.value
  if (!f) return []
  return [f.result, f.alternative].sort()
})
function advance() {
  index.value = (index.value + 1) % frames.value.length
  selected.value = ''
  helped.value = false
}
</script>
<template>
  <div v-if="frame" class="trace">
    <ol aria-label="Instructions">
      <li v-for="(line, i) in frames" :key="i" :aria-current="i === index ? 'step' : undefined">
        <span>{{ i + 1 }}</span
        ><code>{{ line.instruction }}</code>
        <b v-if="i < index || (i === index && selected)">{{ line.result }}</b>
      </li>
    </ol>
    <div aria-live="polite">
      <p class="question">{{ frame.label }} after step {{ index + 1 }}?</p>
      <div class="choices">
        <button
          v-for="choice in choices"
          :key="choice"
          type="button"
          class="ui-button"
          :class="{
            correct: selected && choice === frame.result,
            miss: selected === choice && choice !== frame.result,
          }"
          :disabled="!!selected"
          @click="choose(choice)"
        >
          {{ choice }}
        </button>
      </div>
      <template v-if="selected">
        <p>
          <strong>{{
            selected === frame.result ? 'Correct.' : 'The result is ' + frame.result + '.'
          }}</strong>
          {{ example.steps[index] }}
        </p>
        <button type="button" class="ui-button" @click="advance">
          {{ index + 1 === frames.length ? 'Try again' : 'Next step →' }}
        </button>
      </template>
      <details v-else @toggle="onHint">
        <summary>Show this step</summary>
        {{ example.steps[index] }}
      </details>
    </div>
  </div>
</template>
<style scoped>
.trace {
  display: grid;
  gap: 14px;
}
ol {
  list-style: none;
  padding: 6px;
  margin: 0;
  background: #f1f5f0;
  border-radius: 12px;
}
li {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 6px;
  color: #51665a;
  border-left: 3px solid transparent;
  overflow-wrap: anywhere;
}
li[aria-current] {
  background: white;
  border-color: #29563f;
  color: #163b2a;
}
li span {
  font-size: 12px;
}
code {
  font-size: 14px;
  white-space: pre-wrap;
}
b {
  margin-left: auto;
}
.question {
  font-weight: 650;
}
.choices {
  display: flex;
  gap: 8px;
  margin: 10px 0;
}
.choices button {
  flex: 1;
  min-width: 0;
  white-space: normal;
  overflow-wrap: anywhere;
}
.choices .correct {
  background: #d3ebd7;
  color: #16462c;
  opacity: 1;
}
.choices .miss {
  background: #ffead8;
  color: #793a18;
  opacity: 1;
}
summary {
  cursor: pointer;
  color: var(--color-accent-strong);
}
p + button {
  margin-top: 12px;
}
</style>
