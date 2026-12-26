<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import type { Question } from '../content/model'
import { howTo, learned } from '../lib/firstTimes'
import { t } from '../lib/language'
import { firstLines, kindOf } from '../lib/questions'
import AskFigure from './AskFigure.vue'
import AskPairs from './AskPairs.vue'
import AskTable from './AskTable.vue'
import AskTiles from './AskTiles.vue'
import AskTyped from './AskTyped.vue'
import LessonFigure from './LessonFigure.vue'
import StudyText from './StudyText.vue'

/**
 * One question of any kind, on a screen of a lesson or as a problem. The learner acts, and every miss brings a next step: the
 * reply to this mistake or the first line of the way. After the second miss the app offers to show the whole way.
 */
const props = defineProps<{
  question: Question
  /** The ID of the text that asks. */
  label: string
  /** The words of the question. */
  asked: string
  /** The way to the answer, line by line. */
  way?: string
  /** The order in which choices, items and tiles appear. */
  mix: number[]
  /** Explanations of words that a reply uses. */
  words?: Record<string, string>
  /** The learner solved it before the page was loaded again. */
  solved?: boolean
  /** Only one try counts, for example on a card. The question then ends with the first miss. */
  once?: boolean
  /** The page has its own way on for somebody who does not know the answer. */
  hideOffer?: boolean
}>()
/** `alone` says that the first try was right, `shown` that the learner saw the way instead of finding the answer. */
const emit = defineEmits<{
  miss: []
  done: [alone: boolean, shown: boolean]
  word: [word: string]
}>()

const kind = computed(() => kindOf(props.question))
const onFigure = computed(() => ['tap', 'switch', 'place'].includes(kind.value ?? ''))
const done = ref(!!props.solved)
const misses = ref(0)
const note = ref<{ lead?: string; text: string }>()
const said = new Set<string>()
const reply = ref<HTMLElement>()
const how = props.solved ? '' : howTo(props.question)

/** The reply must not stay below the edge of the page or behind a button. */
async function reveal() {
  await nextTick()
  reply.value?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })
}
function finish(alone: boolean) {
  if (done.value) return
  done.value = true
  note.value = undefined
  if (alone) learned(props.question)
  emit('done', alone && !misses.value, !alone)
}
function miss(text?: string, lead?: string) {
  misses.value++
  emit('miss')
  if (props.once) return finish(false)
  const lines = firstLines(props.way, misses.value)
  if (text && !said.has(text)) note.value = { lead, text }
  else if (lines) note.value = { lead: lead ?? t('Not yet. A first step:'), text: lines }
  else note.value = { lead, text: t('Not yet. Look at the question again and try once more.') }
  said.add(text ?? '')
  void reveal()
}
function say(text: string) {
  note.value = { text }
  void reveal()
}

const tried = ref(new Set<number>())
function choose(index: number) {
  if (!index) return finish(true)
  tried.value.add(index)
  miss(props.question.choices![index]![1])
}
/** Among choices the last one that is left is the answer. In all other kinds nobody has to guess to go on. */
const offer = computed(() => {
  if (props.hideOffer || done.value || kind.value === 'choices') return ''
  const enough = misses.value > 1 || (misses.value && !firstLines(props.way))
  return enough ? t('Show me how') : t('I don’t know yet')
})
</script>

<template>
  <div class="question">
    <AskFigure
      v-if="onFigure"
      :question="question"
      :done="done"
      :misses="misses"
      @solve="finish(true)"
      @miss="miss"
    >
      <slot />
      <p v-if="how && !done" class="how">{{ how }}</p>
    </AskFigure>
    <template v-else>
      <LessonFigure v-if="question.figure" :figure="question.figure" />
      <slot />
      <p v-if="how && !done" class="how">{{ how }}</p>
      <div v-if="question.choices" class="options" role="group" :aria-labelledby="label">
        <button
          v-for="index in mix"
          :key="index"
          type="button"
          class="option"
          :class="{ right: done && !index, wrong: tried.has(index) }"
          :disabled="done || tried.has(index)"
          @click="choose(index)"
        >
          <StudyText :text="question.choices[index]![0]" />
          <span v-if="done && !index" class="sign" role="img" :aria-label="t('Right')">✓</span>
          <span v-else-if="tried.has(index)" class="sign" role="img" :aria-label="t('Wrong')"
            >✗</span
          >
        </button>
      </div>
      <AskTyped
        v-else-if="question.answers"
        :question="question"
        :label="label"
        :asked="asked"
        :done="done"
        @solve="finish(true)"
        @miss="miss"
        @say="say"
        @go="note = undefined"
      />
      <AskPairs
        v-else-if="question.pairs"
        :question="question"
        :mix="mix"
        :label="label"
        :done="done"
        @solve="finish(true)"
        @miss="miss"
        @go="note = undefined"
      />
      <AskTable
        v-else-if="question.fill"
        :question="question"
        :label="label"
        :done="done"
        @solve="finish(true)"
        @miss="miss"
        @say="say"
        @go="note = undefined"
      />
      <AskTiles
        v-else-if="question.build || question.order"
        :question="question"
        :mix="mix"
        :label="label"
        :done="done"
        :misses="misses"
        @solve="finish(true)"
        @miss="miss"
      />
    </template>
    <div ref="reply" class="reply" aria-live="polite">
      <p v-if="note" class="feedback">
        <strong v-if="note.lead">{{ note.lead + ' ' }}</strong>
        <StudyText :text="note.text" :words="words" @word="emit('word', $event)" />
      </p>
    </div>
    <button v-if="offer" type="button" class="offer" @click="finish(false)">{{ offer }}</button>
  </div>
</template>

<style scoped>
.question {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 14px;
}
.how {
  color: var(--color-text-soft);
  font-size: 14px;
}
.options {
  display: grid;
  gap: 8px;
}
.question :deep(.option) {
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
.question :deep(.option:enabled:hover) {
  border-color: var(--color-progress);
}
.question :deep(.option:enabled:active) {
  box-shadow: none;
  transform: translateY(2px);
}
.question :deep(.option[aria-pressed='true']) {
  border-color: var(--color-accent);
  background: var(--color-surface-strong);
}
.question :deep(.option.right) {
  border-color: #2f8f63;
  background: #e2f5ea;
  color: #14523a;
  opacity: 1;
}
.question :deep(.option.wrong) {
  border-color: #e5b48f;
  background: #fff3ea;
  color: #8d401c;
}
.options .right,
.options .wrong {
  padding-right: 40px;
}
.sign {
  position: absolute;
  top: 50%;
  right: 14px;
  font-weight: 800;
  transform: translateY(-50%);
}
.reply {
  scroll-margin: 72px 0 calc(80px + env(safe-area-inset-bottom));
}
.reply:empty {
  display: none;
}
.feedback {
  padding: 11px 14px;
  border-radius: 14px;
  background: #fff3ea;
  color: #7a3a18;
  animation: rise 0.22s ease-out;
}
.offer {
  justify-self: start;
  min-height: 44px;
  padding: 6px 4px;
  border: 0;
  background: none;
  color: var(--color-text-soft);
  font-size: 15px;
  text-decoration: underline;
  text-underline-offset: 3px;
}
@keyframes rise {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .feedback {
    animation: none;
  }
}
</style>
