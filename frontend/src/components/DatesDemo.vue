<script setup lang="ts">
import { computed, ref } from 'vue'
import { t } from '../lib/language'
import { answered, learned, morning } from '../lib/memory'

/** Only the clock is made up. The dates come from the rule that plans the rounds. */
const DAY = 86_400_000
const NOON = DAY / 3
const start = Date.now()
const days = (from: number, to: number) => Math.round((morning(to) - morning(from)) / DAY)

const idea = ref(learned(undefined, start))
const past = ref<{ day: number; right: boolean }[]>([])
const wait = computed(() => days(idea.value.last, idea.value.due))
const again = ref(false)
function answer(right: boolean) {
  const at = idea.value.due + NOON
  past.value.push({ day: days(start, at), right })
  const next = answered(idea.value, right, at)
  again.value = !!next.again
  // The lesson comes once more at once, so the next question is about a fresh memory.
  idea.value = next.again ? learned(next, at) : next
}
function restart() {
  idea.value = learned(undefined, start)
  past.value = []
  again.value = false
}
</script>

<template>
  <div class="panel demo">
    <p>
      <strong>{{ t('Try it.') }}</strong>
      {{ t('You learned a lesson today. When does the app ask you about it again?') }}
    </p>
    <ol>
      <li>{{ t('Today') }}</li>
      <li v-for="row in past" :key="row.day" :class="{ right: row.right }">
        {{ t('Day {n}', { n: row.day }) }}
        <span aria-hidden="true">{{ row.right ? '✓' : '✗' }}</span>
        <span class="visually-hidden">{{ row.right ? t('right') : t('wrong') }}</span>
      </li>
    </ol>
    <p role="status">
      <template v-if="again">{{ t('You go through the lesson once more.') }}</template>
      {{
        wait === 1
          ? t('The next question comes one day later.')
          : t('The next question comes {n} days later.', { n: wait })
      }}
    </p>
    <div v-if="past.length < 6" class="buttons">
      <button type="button" class="ui-button" @click="answer(true)">{{ t('I know it') }}</button>
      <button type="button" class="ui-button" @click="answer(false)">
        {{ t('I have forgotten it') }}
      </button>
    </div>
    <button v-else type="button" class="ui-button" @click="restart">{{ t('Start again') }}</button>
  </div>
</template>

<style scoped>
.demo {
  display: grid;
  gap: 14px;
  padding: clamp(16px, 3vw, 24px);
}
.demo p {
  margin: 0;
}
ol {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}
li {
  padding: 5px 11px;
  border-radius: 99px;
  background: #f7e9e4;
  font-size: 14px;
  font-variant-numeric: tabular-nums;
}
li:first-child {
  background: var(--color-surface-strong);
}
.right {
  background: #dcf3e4;
}
.buttons {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
  gap: 10px;
}
.ui-button {
  min-height: 48px;
}
.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}
</style>
