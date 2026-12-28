<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import type { Question } from '../runtime/model'
import { acceptsAnswer, shownAnswer } from '../lib/answers'
import { t } from '../lib/language'
import { boxesOf, keyboard, replyTo } from '../lib/questions'
import { remark, widthHint } from '../lib/remarks'
import StudyText from './StudyText.vue'

const props = defineProps<{
  question: Question
  label: string
  done: boolean

  asked: string
}>()
const emit = defineEmits<{ solve: []; miss: [reply?: string]; say: [text: string]; go: [] }>()

const right = computed(() => boxesOf(props.question))
const rows = computed(() => {
  let box = 0
  return props.question.fill!.rows.map((cells) =>
    cells.map((cell) => (Array.isArray(cell) ? { box: box++, text: '' } : { box: -1, text: cell })),
  )
})

const tasks = computed(() =>
  rows.value.flatMap((cells) =>
    cells.flatMap(({ box }, x) =>
      box < 0 ? [] : `${props.asked} (in ${props.question.fill!.head?.[x] ?? ''})`,
    ),
  ),
)

const shown = (box: number) => {
  const answers = right.value[box]!
  return props.question.from ? answers[0]! : shownAnswer(answers, tasks.value[box])
}
const entries = ref<string[]>([])
const now = computed(() => entries.value.length)
const value = ref('')
const failed = ref(0)
const form = ref<HTMLFormElement>()

function check(entry = value.value) {
  if (props.done || !entry.trim()) return
  const answers = right.value[now.value]!
  const task = tasks.value[now.value]
  if (acceptsAnswer({ answers, task }, entry)) {
    emit('go')
    return void put(entry.trim())
  }
  const almost = !props.question.from && remark(answers, entry, task)
  if (almost) return emit('say', almost)
  emit('miss', replyTo(props.question, entry) ?? widthHint(answers, entry))

  if (failed.value++) void put(shown(now.value))
}
async function put(entry: string) {
  entries.value.push(entry)
  value.value = ''
  failed.value = 0
  if (now.value === right.value.length) return emit('solve')
  await nextTick()
  form.value?.querySelector('input')?.focus({ preventScroll: true })
}
</script>

<template>
  <form ref="form" @submit.prevent="check()">
    <table :aria-labelledby="label">
      <thead v-if="question.fill!.head">
        <tr>
          <th v-for="(name, x) in question.fill!.head" :key="x" scope="col">
            <StudyText :text="name" />
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(cells, y) in rows" :key="y">
          <td v-for="({ box, text }, x) in cells" :key="x" :class="{ box: box >= 0 }">
            <StudyText v-if="box < 0" :text="text" />
            <strong v-else-if="done || box < now">{{ entries[box] ?? shown(box) }}</strong>
            <input
              v-else-if="box === now && !question.from"
              v-model="value"
              type="text"
              maxlength="20"
              :aria-label="t('Box {n} of {total}', { n: box + 1, total: right.length })"
              :inputmode="keyboard(right[box]!)"
              autocomplete="off"
              autocapitalize="off"
              spellcheck="false"
            />
            <span v-else class="empty" :class="{ now: box === now }" aria-hidden="true">{{
              box === now ? '?' : ''
            }}</span>
          </td>
        </tr>
      </tbody>
    </table>
    <template v-if="!done">
      <div v-if="question.from" class="pool" role="group" :aria-labelledby="label">
        <button
          v-for="tile in question.from"
          :key="tile"
          type="button"
          class="option"
          @click="check(tile)"
        >
          <StudyText :text="tile" />
        </button>
      </div>
      <button v-else class="ui-button primary" :disabled="!value.trim()">{{ t('Check') }}</button>
    </template>
  </form>
</template>

<style scoped>
form {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  justify-items: start;
  gap: 12px;
}
table {
  --code-space: pre-wrap;
  max-width: 100%;
  border-collapse: separate;
  border-spacing: 4px;
  margin: 0 -4px;
  font-size: 16px;
}
th,
td {
  min-width: 48px;
  height: 46px;
  padding: 6px 10px;
  border-radius: 10px;
  background: var(--color-surface-subtle);
  text-align: center;
}
th {
  height: 34px;
  background: none;
  color: var(--color-text-soft);
  font-size: 14px;
  font-weight: 700;
}
td:first-child,
th:first-child {
  text-align: left;
}
td.box {
  padding: 0;
  background: none;
}
strong,
.empty,
input {
  display: grid;
  place-items: center;
  width: 100%;
  min-width: 56px;
  height: 46px;
  padding: 0 6px;
  border: 1.5px solid #2f8f63;
  border-radius: 10px;
  background: #e2f5ea;
  color: #14523a;
}
input {
  width: 84px;
  border: 2px solid var(--color-accent);
  background: var(--color-surface);
  color: inherit;
  font-size: 17px;
  text-align: center;
}
.empty {
  border: 1.5px dashed var(--color-border);
  background: var(--color-surface-subtle);
  color: var(--color-text-soft);
}
.empty.now {
  border: 2px solid var(--color-accent);
  background: var(--color-surface);
}
.pool {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
form .pool .option {
  width: auto;
  min-width: 56px;
  text-align: center;
}
.ui-button {
  min-width: 130px;
  min-height: 48px;
}
</style>
