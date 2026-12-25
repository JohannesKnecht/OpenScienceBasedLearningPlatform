<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import type { Question } from '../content/model'
import { t } from '../lib/language'
import { fitting, itemsOf, replyTo, tex } from '../lib/questions'
import StudyText from './StudyText.vue'

/** Put tiles or steps into their order. A tap adds one to the line, a second tap takes it back. The fitting start stays. */
const props = defineProps<{
  question: Question
  mix: number[]
  label: string
  done: boolean
  misses: number
}>()
const emit = defineEmits<{ solve: []; miss: [reply?: string] }>()

const items = computed(() => itemsOf(props.question))
const own = computed(() => (props.question.build ?? props.question.order!).length)
const placed = ref<number[]>([])
const kept = ref(0)
const area = ref<HTMLElement>()
const names = (row: number[]) => row.map((index) => items.value[index]!)
/** Whole lines and steps stand below each other, the tiles of a formula side by side. */
const tall = computed(() => !!props.question.order || props.question.as === 'lines')
const line = computed(() =>
  props.done && !fitting(props.question, names(placed.value)).done
    ? [...Array(own.value).keys()]
    : placed.value,
)
/** After two misses only tiles that belong to the line are left. */
const pool = computed(() =>
  props.mix.filter(
    (index) => !placed.value.includes(index) && (props.misses < 2 || index < own.value),
  ),
)

function take(place: number) {
  if (!props.done && place >= kept.value) placed.value.splice(place, 1)
}
async function check() {
  const row = names(placed.value)
  const { fits, done } = fitting(props.question, row)
  if (done) return emit('solve')
  const rest = row.slice(fits)
  const spare = props.question.spare?.find(([item]) => rest.includes(item))?.[1]
  kept.value = fits
  placed.value.splice(fits)
  emit(
    'miss',
    rest.length
      ? (replyTo(props.question, row.join(' ')) ?? spare)
      : t('These fit. Something is missing.'),
  )
  await nextTick()
  area.value?.querySelector<HTMLElement>('.pool button')?.focus({ preventScroll: true })
}
</script>

<template>
  <div ref="area" class="tiles" :class="{ tall }">
    <div class="line" :class="{ right: done }" role="group" :aria-label="t('Your line')">
      <button
        v-for="(index, place) in line"
        :key="index"
        type="button"
        class="option"
        :class="{ right: done || place < kept }"
        :disabled="done || place < kept"
        @click="take(place)"
      >
        <code v-if="question.as && question.as !== 'math'">{{ items[index] }}</code>
        <StudyText v-else :text="question.as ? tex(items[index]!) : items[index]!" />
      </button>
    </div>
    <div v-if="!done" class="pool" role="group" :aria-labelledby="label">
      <button
        v-for="index in pool"
        :key="index"
        type="button"
        class="option"
        @click="placed.push(index)"
      >
        <code v-if="question.as && question.as !== 'math'">{{ items[index] }}</code>
        <StudyText v-else :text="question.as ? tex(items[index]!) : items[index]!" />
      </button>
    </div>
    <button
      v-if="!done"
      type="button"
      class="ui-button primary"
      :disabled="placed.length <= kept"
      @click="check"
    >
      {{ t('Check') }}
    </button>
  </div>
</template>

<style scoped>
.tiles {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
}
.line,
.pool {
  display: flex;
  flex-wrap: wrap;
  align-content: flex-start;
  gap: 8px;
}
.line {
  min-height: 66px;
  padding: 8px;
  border: 2px dashed var(--color-border);
  border-radius: 16px;
  background: var(--color-surface-subtle);
}
.line.right {
  border: 2px solid #2f8f63;
}
.tiles:not(.tall) .option {
  width: auto;
  min-width: 48px;
  text-align: center;
}
.tall .line,
.tall .pool {
  flex-direction: column;
  flex-wrap: nowrap;
  gap: 6px;
}
code {
  padding: 0;
  background: none;
  white-space: pre-wrap;
  font-size: 15px;
}
.ui-button {
  justify-self: start;
  min-width: 130px;
  min-height: 48px;
}
</style>
