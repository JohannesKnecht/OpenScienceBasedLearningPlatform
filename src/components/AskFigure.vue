<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Question } from '../runtime/model'
import type { Setting } from '../lib/circuit'
import { partsOf, show } from '../lib/figure'
import { t } from '../lib/language'
import {
  allOff,
  astray,
  attempts,
  axesOf,
  fits,
  patience,
  reached,
  replyTo,
  result,
  rightState,
  snapped,
  solution,
} from '../lib/questions'
import LessonFigure from './LessonFigure.vue'

const props = defineProps<{ question: Question; done: boolean; misses: number }>()
const emit = defineEmits<{ solve: []; miss: [reply?: string, lead?: string] }>()
const figure = computed(() => props.question.figure!)

const goal = computed(() => [props.question.tap ?? []].flat())
const several = computed(() => Array.isArray(props.question.tap))
const pool = computed(() => props.question.from ?? partsOf(figure.value))
const chosen = ref<string[]>([])
const missed = ref<string[]>([])
const found = ref<string[]>([])
function tap(name: string) {
  if (props.done || found.value.includes(name)) return
  if (several.value) {
    const at = chosen.value.indexOf(name)
    if (at < 0) chosen.value.push(name)
    else chosen.value.splice(at, 1)
    missed.value = missed.value.filter((other) => other !== name)
  } else if (goal.value.includes(name)) emit('solve')
  else {
    missed.value.push(name)
    emit('miss', replyTo(props.question, name))
  }
}
function checkParts() {
  const wrong = chosen.value.filter((name) => !goal.value.includes(name))
  found.value.push(...chosen.value.filter((name) => goal.value.includes(name)))
  chosen.value = []
  missed.value = wrong
  if (wrong.length) emit('miss', wrong.map((name) => replyTo(props.question, name)).find(Boolean))
  else if (found.value.length < goal.value.length)
    emit('miss', t('These fit. Something is missing.'))
  else emit('solve')
}

const switching = computed(() => props.question.switch !== undefined)
const on = ref(switching.value ? allOff(figure.value) : [])
const seen = ref<string>()
const state = computed(() => {
  if (!switching.value) return undefined
  return props.done && !reached(props.question, on.value) ? rightState(props.question) : on.value
})
function toggle(at: number) {
  if (props.done) return
  on.value[at] = !on.value[at]
  seen.value = undefined
}
function checkSwitches() {
  seen.value = result(figure.value, on.value)
  if (reached(props.question, on.value)) emit('solve')
  else emit('miss', undefined, t('This is {value} now.', { value: seen.value }))
}

const axes = computed(() => (props.question.place ? axesOf(props.question) : []))
const moved = ref(false)
const marker = ref(axes.value.map(({ from }) => from))
const place = computed(() => {
  if (!axes.value.length) return undefined
  return props.done && astray(props.question, marker.value).some(Boolean)
    ? [props.question.place!.at].flat()
    : marker.value
})
function move(at: number[]) {
  if (props.done) return
  marker.value = snapped(props.question, at)
  moved.value = true
}
function slide(i: number, value: string) {
  move(marker.value.map((old, k) => (k === i ? Number(value) : old)))
}
function checkPlace() {
  const off = astray(props.question, marker.value)
  if (!off.some(Boolean)) return emit('solve')
  const reply = replyTo(props.question, marker.value.join(', '))
  const [across, up] = off

  const direction = across
    ? across < 0
      ? t('Further to the right.')
      : t('Further to the left.')
    : up! < 0
      ? t('Further up.')
      : t('Further down.')
  emit('miss', reply, props.misses ? direction : undefined)
}

const making = computed(() => props.question.make !== undefined)
const reachedIt = ref(false)
// The search for the shortest way is worth its time only once.
const limit = computed(() => patience(props.question))
let tried = attempts(props.question)
function change(setting: Setting, settled: boolean) {
  if (!making.value || props.done || !settled) return
  reachedIt.value = fits(props.question, setting)
  if (reachedIt.value) emit('solve')
  else if (tried(setting) >= limit.value) {
    tried = attempts(props.question, setting)
    emit('miss')
  }
}
const shown = computed(() =>
  making.value && props.done && !reachedIt.value ? solution(props.question) : undefined,
)

const ready = computed(
  () => chosen.value.length > 0 || (switching.value && on.value.includes(true)) || moved.value,
)
function check() {
  if (switching.value) checkSwitches()
  else if (axes.value.length) checkPlace()
  else checkParts()
}
</script>

<template>
  <LessonFigure
    :figure="figure"
    :tapping="goal.length && !done ? pool : undefined"
    :touch="goal.length > 0"
    :chosen="several ? chosen : undefined"
    :missed="missed"
    :found="done ? goal : found"
    :on="state"
    :result="done && state ? result(figure, state) : seen"
    :switching="switching && !done"
    :marker="place"
    :moving="!!place && !done"
    :open="!done"
    :shown="shown"
    @tap="tap"
    @toggle="toggle"
    @move="move"
    @change="change"
  />
  <slot />
  <div v-if="place && !done" class="sliders">
    <label v-for="(axis, i) in axes" :key="i">
      <span>{{ axis.name || t('Your mark') }}</span>
      <input
        type="range"
        :min="axis.from"
        :max="axis.to"
        :step="axis.step"
        :value="marker[i]"
        :aria-valuetext="show(marker[i]!)"
        @input="slide(i, ($event.target as HTMLInputElement).value)"
      />
    </label>
  </div>
  <p v-if="several && !done" class="hint">{{ t('Several may fit.') }}</p>
  <button
    v-if="!done && (several || switching || place)"
    type="button"
    class="ui-button primary"
    :disabled="!ready"
    @click="check"
  >
    {{ t('Check') }}
  </button>
</template>

<style scoped>
.sliders {
  display: grid;
  gap: 6px;
}
label {
  display: grid;
  grid-template-columns: minmax(70px, auto) minmax(0, 1fr);
  align-items: center;
  gap: 12px;
  color: var(--color-text-soft);
  font-size: 14px;
}
input {
  width: 100%;
  min-height: 44px;
  accent-color: var(--color-accent);
}
.hint {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 14px;
}
.ui-button {
  justify-self: start;
  min-width: 130px;
  min-height: 48px;
}
</style>
