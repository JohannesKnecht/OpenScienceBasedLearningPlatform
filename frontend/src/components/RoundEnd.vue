<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { t } from '../lib/language'
import { textsOf, titleOf } from '../lib/round'
import { useLearningWorkspace } from '../lib/workspace'
import NeededFor from './NeededFor.vue'
import StudyText from './StudyText.vue'

/** After each round the learner sees what stuck and decides. The app suggests a second round and then a rest. */
defineProps<{
  /** Name the new lesson of the round. The page of the lesson itself has just done it. */
  namesLesson?: boolean
}>()
const emit = defineEmits<{ more: [] }>()
const workspace = useLearningWorkspace()
const { rounds, content } = workspace
const router = useRouter()

const { asked, right, repaired, lesson: taught } = rounds.result()
/** A single miss needs no summary. */
const result =
  asked < 2 && !right
    ? ''
    : right === asked
      ? t('You still knew everything.')
      : 2 * right < asked
        ? t('Today was hard. Mistakes show what we practise next.')
        : t('You still knew {n} of {m} things.', { n: right, m: asked })
const { lesson, questions, needed } = rounds.ahead()
if (lesson) content?.warm(textsOf(lesson))
const title = computed(() => {
  void content?.state.loaded // The title arrives with the texts of its course.
  return rounds.ahead().title
})
const fresh = computed(() => {
  void content?.state.loaded
  return taught ? titleOf(workspace, taught) : ''
})
const ways = [
  {
    label: lesson ? t('One more lesson') : t('A few more questions'),
    go() {
      rounds.begin()
      emit('more')
    },
  },
  { label: t('Done for today'), go: () => router.replace({ name: 'learn' }) },
]
if ((rounds.current()?.count ?? 1) > 1) ways.reverse()
// At the very end of all lessons nothing may be left to ask.
if (!lesson && !questions) ways.splice(ways[0]!.label === t('Done for today') ? 1 : 0, 1)
</script>

<template>
  <div class="round-end">
    <p v-if="namesLesson && fresh">
      {{ t('New today:') }} <strong><StudyText :text="fresh" /></strong>
    </p>
    <p v-if="repaired">
      {{
        repaired === 1
          ? t('One thing went wrong at first and then worked.')
          : t('{n} things went wrong at first and then worked.', { n: repaired })
      }}
    </p>
    <p v-if="result">{{ result }}</p>
    <div v-if="title" class="muted next">
      <p>
        {{ t('Next:') }} <strong><StudyText :text="title" /></strong>
      </p>
      <NeededFor :course="needed" />
    </div>
    <button
      v-for="(way, n) in ways"
      :key="way.label"
      type="button"
      class="ui-button"
      :class="{ primary: !n }"
      @click="way.go"
    >
      {{ way.label }}
    </button>
  </div>
</template>

<style scoped>
.round-end {
  display: grid;
  gap: 12px;
  width: min(100%, 22rem);
  margin-top: 10px;
}
.round-end strong {
  color: var(--color-heading);
}
.next {
  display: grid;
  gap: 4px;
}
.ui-button {
  min-height: 52px;
  font-size: 16px;
}
</style>
