<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import StudyText from '../components/StudyText.vue'
import { abilitiesOf, abilityOf } from '../lib/abilities'
import { countDays } from '../lib/days'
import { keepHere, keptHere } from '../lib/goBack'
import { courseOf } from '../lib/goals'
import { t } from '../lib/language'
import { practicePage, textsOf } from '../lib/round'
import { lessonsLearned, rowKey } from '../lib/smallLessons'
import { useLearningWorkspace } from '../lib/workspace'

/** Not points but things that somebody can do. A tap lets the learner try one again. */
const workspace = useLearningWorkspace()
const { content, progress } = workspace

/** A step back finds the list as long as it was. */
const most = ref(keptHere<number>('most') ?? 20)
const all = computed(() => abilitiesOf(workspace))
const keys = computed(() => all.value.slice(0, most.value))
/** The text of a finished topic stands with its course, the one of a small lesson with its topic. */
const load = () =>
  content?.load(keys.value.flatMap((key) => (rowKey(key) === key ? courseOf(key) : textsOf(key))))
watch(keys, load, { immediate: true })
const lines = computed(() => {
  void content?.state.loaded
  return keys.value.map((key) => abilityOf(workspace, key)).filter((line) => line.text)
})

/** Somebody who uses a keyboard goes on at the line that they have opened, or at the first new one. */
const list = ref<HTMLElement>()
async function goOnAt(key?: string) {
  if (!key) return
  const before = document.activeElement
  await load()
  await nextTick()
  // The texts can take a while. Whoever has gone on by then stays there.
  const { activeElement } = document
  if (activeElement !== before && activeElement?.matches('a, button')) return
  const line = lines.value.findIndex((row) => row.key === key)
  list.value?.children[line]?.querySelector('a')?.focus({ preventScroll: true })
}
onMounted(() => goOnAt(keptHere('line')))
function showMore() {
  const next = all.value[most.value]
  most.value += 20
  keepHere('most', most.value)
  void goOnAt(next)
}

const lessons = computed(() => lessonsLearned(progress.progressState))
const days = computed(() => countDays(progress.progressState.days))
</script>

<template>
  <div class="can">
    <h1 class="page-title">{{ t('What I can do') }}</h1>
    <template v-if="all.length">
      <p class="sum">
        <strong>{{
          lessons === 1 ? t('1 lesson learned') : t('{n} lessons learned', { n: lessons })
        }}</strong>
        <!-- A very old record has no days. -->
        <strong v-if="days">{{
          days === 1 ? t('1 day with learning') : t('{n} days with learning', { n: days })
        }}</strong>
      </p>
      <p class="muted">{{ t('Tap a line to try it again.') }}</p>
      <ul ref="list">
        <li v-for="line in lines" :key="line.key">
          <RouterLink :to="practicePage(line.key)" @click="keepHere('line', line.key)">
            <span>
              <strong><StudyText :text="line.text" /></strong>
              <small>{{ line.from }}</small>
            </span>
            <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m7 4 6 6-6 6" /></svg>
          </RouterLink>
        </li>
      </ul>
      <button v-if="all.length > most" type="button" class="ui-button" @click="showMore">
        {{ t('Show more') }}
      </button>
    </template>
    <template v-else>
      <p>{{ t('After your first lesson you see here what you can do.') }}</p>
      <RouterLink class="ui-button primary" to="/learn">{{ t('To the first lesson') }}</RouterLink>
    </template>
  </div>
</template>

<style scoped>
.can {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  justify-items: start;
  gap: 14px;
  max-width: 40rem;
  margin: 0 auto;
}
.can h1,
.can p {
  margin: 0;
}
.sum {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.sum strong {
  padding: 5px 12px;
  border-radius: 99px;
  background: #e2f5eb;
  color: #125541;
  font-size: 14px;
}
ul {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 8px;
  width: 100%;
  margin: 0;
  padding: 0;
  list-style: none;
}
li a {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 60px;
  padding: 11px 14px;
  border: 1px solid var(--color-border);
  border-radius: 14px;
  background: #fff;
  color: inherit;
  text-decoration: none;
  overflow-wrap: anywhere;
}
li a:hover {
  background: var(--color-surface-subtle);
}
li span {
  min-width: 0;
}
li strong {
  color: var(--color-heading);
  font-weight: 640;
}
li small {
  display: block;
  margin-top: 2px;
  color: var(--color-text-soft);
  font-size: 13px;
}
li svg {
  flex: none;
  width: 18px;
  fill: none;
  stroke: var(--color-text-muted);
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
</style>
