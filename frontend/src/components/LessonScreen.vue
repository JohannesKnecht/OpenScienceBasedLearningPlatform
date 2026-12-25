<script setup lang="ts">
import { computed, nextTick, ref, useId } from 'vue'
import type { Screen } from '../content/model'
import { acceptsAnswer, misspelled } from '../lib/answers'
import { t } from '../lib/language'
import type { Marks } from '../lib/screens'
import LessonFigure from './LessonFigure.vue'
import StudyText from './StudyText.vue'

const props = defineProps<{
  screen: Screen
  words?: Record<string, string>
  marks: Marks
  /** The order in which choices, items and right halves appear. */
  mix: number[]
  current: boolean
  /** The learner solved this step before the page was loaded again. */
  solved?: boolean
}>()
const emit = defineEmits<{ next: []; miss: [] }>()

const id = useId()
const done = ref(!props.screen.ask || props.solved)
const missed = ref(new Set<number>())
const note = ref('')
const word = ref('')
const button = ref<HTMLButtonElement>()
const reply = ref<HTMLElement>()
const why = computed(() => props.screen.why ?? props.screen.choices?.[0]?.[1] ?? '')

/** The reason must not stay below the edge of the page or behind the button. */
async function reveal() {
  await nextTick()
  reply.value?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })
}
async function solve() {
  done.value = true
  note.value = ''
  await reveal()
  button.value?.focus({ preventScroll: true })
}
function miss(text: string) {
  note.value = text
  emit('miss')
  void reveal()
}

function choose(index: number) {
  if (done.value) return
  if (!index) return void solve()
  missed.value.add(index)
  miss(props.screen.choices![index]![1])
}

const value = ref((props.solved && props.screen.answers?.[0]) || '')
const keyboard = computed(() => {
  const answers = props.screen.answers ?? []
  if (answers.some((a) => /^[0-9]+$/.test(a))) return 'numeric'
  return answers.some((a) => /^[0-9]+[.,][0-9]+$/.test(a)) ? 'decimal' : 'text'
})
function check() {
  if (done.value || !value.value.trim()) return
  const { text = '', ask = '', answers = [] } = props.screen
  if (acceptsAnswer({ task: text + ' ' + ask, solution: '', answers }, value.value))
    return void solve()
  miss(
    misspelled(answers, value.value)
      ? t('Almost. Look at the spelling.')
      : t('Not yet. Look at the step again and try once more.'),
  )
}
function show() {
  value.value = props.screen.answers![0]!
  void solve()
}

/** Items to sort. The learner taps them one after the other. */
const sorted = ref<number[]>(props.solved ? [...(props.screen.order ?? []).keys()] : [])
function sort(index: number) {
  if (done.value || sorted.value.includes(index)) return
  if (index !== sorted.value.length) {
    missed.value.add(index)
    return miss(
      sorted.value.length ? t('Not this one. What comes next?') : t('Not this one. What is first?'),
    )
  }
  missed.value.clear()
  note.value = ''
  sorted.value.push(index)
  if (sorted.value.length === props.screen.order!.length) void solve()
}

/** Pairs. The learner taps one half, then the other. */
const matched = ref(new Set<number>(props.solved ? (props.screen.pairs ?? []).keys() : []))
const half = ref<{ side: 0 | 1; index: number }>()
function match(side: 0 | 1, index: number) {
  if (done.value || matched.value.has(index)) return
  const first = half.value
  if (!first || first.side === side) {
    half.value = { side, index }
    return
  }
  half.value = undefined
  if (first.index !== index) return miss(t('These two do not belong together. Try again.'))
  note.value = ''
  matched.value.add(index)
  if (matched.value.size === props.screen.pairs!.length) void solve()
}

const tapped = ref<string[]>([])
function tap(name: string) {
  if (done.value) return
  if (name === props.screen.tap) return void solve()
  tapped.value.push(name)
  miss(t('Not this one. Look again.'))
}
function toggleWord(name: string) {
  word.value = word.value === name ? '' : name
}
</script>

<template>
  <section class="screen" :class="{ past: !current }">
    <div v-if="screen.text" class="text">
      <StudyText :text="screen.text" :words="marks.text" @word="toggleWord" />
    </div>
    <p v-if="word" class="meaning" role="status">
      <StudyText :text="words?.[word] ?? ''" />
      <button type="button" class="close" :aria-label="t('Close')" @click="word = ''">×</button>
    </p>
    <LessonFigure
      v-if="screen.figure"
      :figure="screen.figure"
      :tapping="!!screen.tap && !done"
      :missed="tapped"
      :found="done ? screen.tap : undefined"
      @tap="tap"
    />
    <p v-if="screen.ask" :id="id" class="ask">
      <StudyText :text="screen.ask" :words="marks.ask" @word="toggleWord" />
    </p>

    <div v-if="screen.choices" class="options" role="group" :aria-labelledby="id">
      <button
        v-for="index in mix"
        :key="index"
        type="button"
        class="option"
        :class="{ right: done && !index, wrong: missed.has(index) }"
        :disabled="done || missed.has(index)"
        @click="choose(index)"
      >
        <StudyText :text="screen.choices[index]![0]" />
      </button>
    </div>

    <form v-else-if="screen.answers" @submit.prevent="check">
      <input
        v-model="value"
        type="text"
        maxlength="80"
        :aria-labelledby="id"
        :inputmode="keyboard"
        :readonly="done"
        :class="{ right: done }"
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
        @input="note = ''"
      />
      <button v-if="!done" class="ui-button primary" :disabled="!value.trim()">
        {{ t('Check') }}
      </button>
      <button v-if="!done && note" type="button" class="ui-button" @click="show">
        {{ t('Show the answer') }}
      </button>
    </form>

    <template v-else-if="screen.order">
      <ol v-if="sorted.length" class="sorted">
        <li v-for="index in sorted" :key="index"><StudyText :text="screen.order[index]!" /></li>
      </ol>
      <div v-if="!done" class="options" role="group" :aria-labelledby="id">
        <button
          v-for="index in mix.filter((i) => !sorted.includes(i))"
          :key="index"
          type="button"
          class="option"
          :class="{ wrong: missed.has(index) }"
          @click="sort(index)"
        >
          <StudyText :text="screen.order[index]!" />
        </button>
      </div>
    </template>

    <div v-else-if="screen.pairs" class="pairs" role="group" :aria-labelledby="id">
      <div v-for="side in [0, 1] as const" :key="side">
        <button
          v-for="index in side ? mix : screen.pairs.keys()"
          :key="index"
          type="button"
          class="option"
          :class="{ right: matched.has(index) }"
          :data-pair="matched.has(index) ? [...matched].indexOf(index) + 1 : undefined"
          :aria-pressed="half?.side === side && half.index === index"
          :disabled="matched.has(index)"
          @click="match(side, index)"
        >
          <StudyText :text="screen.pairs[index]![side]" />
        </button>
      </div>
    </div>

    <div ref="reply" class="reply" aria-live="polite">
      <p v-if="note" class="feedback">
        <StudyText :text="note" :words="marks.reply" @word="toggleWord" />
      </p>
      <p v-if="done && screen.ask" class="feedback good">
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m4 10.5 4 4 8-9" /></svg>
        <span
          ><span class="visually-hidden">{{ t('Correct.') }} </span
          ><StudyText :text="why" :words="marks.reply" @word="toggleWord"
        /></span>
      </p>
    </div>
    <button
      v-if="done && current"
      ref="button"
      type="button"
      class="ui-button primary next"
      @click="emit('next')"
    >
      {{ t('Continue') }}
    </button>
  </section>
</template>

<style scoped>
.screen {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 14px;
  line-height: 1.6;
}
.text {
  font-size: 17px;
}
.ask {
  color: var(--color-heading);
  font-size: 17px;
  font-weight: 700;
}
.options {
  display: grid;
  gap: 8px;
}
.option {
  position: relative;
  width: 100%;
  min-height: 48px;
  padding: 10px 14px;
  border: 1.5px solid var(--color-border);
  border-radius: 14px;
  background: var(--color-surface);
  box-shadow: 0 2px 0 #152b2214;
  color: var(--color-heading);
  font-size: 16px;
  text-align: left;
  transition:
    background 0.15s,
    border-color 0.15s,
    transform 0.1s;
}
.option:enabled:hover {
  border-color: var(--color-progress);
}
.option:enabled:active {
  box-shadow: none;
  transform: translateY(2px);
}
.option[aria-pressed='true'] {
  border-color: var(--color-accent);
  background: var(--color-surface-strong);
}
.option.right {
  border-color: #2f8f63;
  background: #e2f5ea;
  color: #14523a;
  opacity: 1;
}
.option.wrong {
  border-color: #e5b48f;
  background: #fff3ea;
  color: #8d401c;
}
.pairs {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.pairs > div {
  display: grid;
  gap: 8px;
}
.pairs .option {
  padding: 8px 10px;
  font-size: 15px;
  line-height: 1.4;
}
.option[data-pair]::after {
  content: attr(data-pair);
  position: absolute;
  top: -7px;
  right: -5px;
  display: grid;
  place-items: center;
  width: 21px;
  height: 21px;
  border-radius: 50%;
  background: #2f8f63;
  color: white;
  font-size: 12px;
  font-weight: 700;
}
.sorted {
  display: grid;
  gap: 6px;
  padding: 0;
  list-style: none;
  counter-reset: place;
}
.sorted li {
  display: flex;
  gap: 10px;
  padding: 9px 12px;
  border-radius: 14px;
  background: #e2f5ea;
  color: #14523a;
  counter-increment: place;
}
.sorted li::before {
  content: counter(place);
  font-weight: 750;
}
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
  font-size: 17px;
}
input.right {
  border-color: #2f8f63;
  background: #e2f5ea;
}
.reply {
  scroll-margin: 72px 0 calc(80px + env(safe-area-inset-bottom));
}
.feedback {
  padding: 11px 14px;
  border-radius: 14px;
  background: #fff3ea;
  color: #7a3a18;
  animation: rise 0.22s ease-out;
}
.feedback.good {
  display: flex;
  gap: 10px;
  background: #e2f5ea;
  color: #14523a;
}
.feedback svg {
  flex: none;
  width: 22px;
  height: 22px;
  margin-top: 1px;
  fill: none;
  stroke: #2f8f63;
  stroke-width: 2.6;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.feedback.good path {
  stroke-dasharray: 20;
  animation: draw 0.3s ease-out;
}
.meaning {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 14px;
  border-radius: 14px;
  background: var(--color-surface-strong);
  font-size: 15px;
}
.close {
  flex: none;
  width: 32px;
  height: 32px;
  margin: -4px -6px;
  border: 0;
  background: none;
  color: inherit;
  font-size: 20px;
  line-height: 1;
}
.next {
  position: sticky;
  bottom: calc(12px + env(safe-area-inset-bottom));
  min-height: 50px;
  font-size: 16px;
}
.past {
  opacity: 0.75;
}
.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
@keyframes rise {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
}
@keyframes draw {
  from {
    stroke-dashoffset: 20;
  }
}
@media (prefers-reduced-motion: reduce) {
  .feedback,
  .feedback.good path {
    animation: none;
  }
}
</style>
