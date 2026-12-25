<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import type { WorkedExample } from '../content/model'
import { t } from '../lib/language'
import StudyText from './StudyText.vue'

const props = defineProps<{ example: WorkedExample }>()
const emit = defineEmits<{ prediction: [step: number, correct: boolean, assisted: boolean] }>()
const index = ref(0)
const selected = ref('')
const helped = ref(false)
const question = ref<HTMLElement>()
const frames = computed(() => props.example.trace ?? [])
const frame = computed(() => frames.value[index.value])
const visibleFrames = computed(() => frames.value.slice(0, index.value + 1))
const explanation = computed(() => props.example.steps[index.value] ?? '')
const choices = computed(() => {
  const f = frame.value
  if (!f) return []
  return [f.result, f.alternative].sort()
})
function choose(choice: string) {
  if (selected.value || !frame.value) return
  selected.value = choice
  emit('prediction', index.value, choice === frame.value.result, helped.value)
}

function showStep(step: number) {
  index.value = step
  selected.value = ''
  helped.value = false
}

watch(
  () => props.example.id,
  () => showStep(0),
)

async function advance() {
  showStep((index.value + 1) % frames.value.length)
  await nextTick()
  question.value?.focus({ preventScroll: true })
}
</script>
<template>
  <div v-if="frame" class="trace">
    <div class="step-count">
      {{ t('Step {n} of {total}', { n: index + 1, total: frames.length }) }}
      <progress :aria-label="t('Worked example step')" :value="index + 1" :max="frames.length" />
    </div>
    <ol :aria-label="t('Instructions')">
      <li
        v-for="(line, i) in visibleFrames"
        :key="i"
        :aria-current="i === index ? 'step' : undefined"
        :aria-posinset="i + 1"
        :aria-setsize="frames.length"
      >
        <span class="number">{{ i + 1 }}</span>
        <StudyText class="instruction" :text="line.instruction" />
        <b v-if="i < index || selected"><StudyText :text="line.result" /></b>
      </li>
    </ol>
    <div aria-live="polite">
      <p ref="question" tabindex="-1" class="question">
        <StudyText :text="frame.label" /> {{ t('after step {n}?', { n: index + 1 }) }}
      </p>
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
          <StudyText :text="choice" />
        </button>
      </div>
      <template v-if="selected">
        <p>
          <strong v-if="selected === frame.result">{{ t('Correct.') }}</strong>
          <strong v-else>{{ t('The result is') }} <StudyText :text="frame.result" />.</strong>
          <StudyText :text="' ' + explanation" />
        </p>
        <button type="button" class="ui-button" @click="advance">
          {{ index + 1 === frames.length ? t('Try again') : t('Next step →') }}
        </button>
      </template>
      <details v-else :key="example.id">
        <summary @click="helped = true">{{ t('Show this step') }}</summary>
        <StudyText v-if="helped" :text="explanation" />
      </details>
    </div>
  </div>
</template>
<style scoped>
.trace {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 14px;
  min-width: 0;
  overflow-wrap: anywhere;
}
.step-count {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 13px;
  font-weight: 650;
  color: var(--color-text-soft);
}
progress {
  flex: 1;
  min-width: 0;
  height: 8px;
  accent-color: var(--color-progress);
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
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 10px 6px;
  color: #51665a;
  border-left: 3px solid transparent;
}
li[aria-current] {
  background: white;
  border-color: #29563f;
  color: #163b2a;
}
.number {
  font-size: 12px;
}
.instruction {
  flex: 1 1 12ch;
  min-width: 0;
  font-size: 14px;
  font-family: ui-monospace, monospace;
}
b {
  margin-left: auto;
}
.question {
  font-weight: 650;
}
.choices {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 10px 0;
}
.choices button {
  flex: 1 1 auto;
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
