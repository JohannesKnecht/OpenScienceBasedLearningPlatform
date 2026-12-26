<script setup lang="ts">
import { computed, nextTick, ref, useId } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import BackLink from '../components/BackLink.vue'
import EnglishNote from '../components/EnglishNote.vue'
import FocusBar from '../components/FocusBar.vue'
import { partOf } from '../components/questionPart'
import StudyText from '../components/StudyText.vue'
import { abilityOf } from '../lib/abilities'
import { goBack, keepHere, keptHere } from '../lib/goBack'
import { courseOf } from '../lib/goals'
import { t } from '../lib/language'
import { lookAgain, practiceOf, type After } from '../lib/round'
import { useLearningWorkspace } from '../lib/workspace'

/** The learner tries something again that they can do. They ask for one question after the other and stop when they like. */
const workspace = useLearningWorkspace()
const { progress, rounds } = workspace
const route = useRoute()
const router = useRouter()
const { course, row, step } = route.params
const key = `${course}:${row}${step ? '/' + step : ''}`
const list = { name: 'can' }

const { text } = abilityOf(workspace, key)
const questions = practiceOf(workspace, key)
/** Whoever comes back from a look at the lesson goes on with the next question. */
const kept = keptHere<{ order: string[]; place: number }>('practice')
if (kept) questions.sort((a, b) => kept.order.indexOf(a.id) - kept.order.indexOf(b.id))
const place = ref(kept && kept.place < questions.length ? kept.place : 0)
const asked = computed(() => questions[place.value])
const isLast = computed(() => place.value + 1 >= questions.length)
/** A card that somebody knew goes on at once, but the last one says that it is the end. */
const part = computed(() => asked.value && partOf(asked.value.question, isLast.value))

const note = useId()
const area = ref<HTMLElement>()
const right = ref<boolean>()
const after = ref<After>()
/** One sentence says what follows a miss. */
const sentences: Partial<Record<After, string>> = {
  tomorrow: t('Tomorrow you get a new question about it.'),
  again: t('Soon we go through this lesson once more.'),
  rest: t('This one rests for two weeks now. Some things need time.'),
}
function answer(correct: boolean) {
  // The problems of a small lesson can belong to a topic that has a single date.
  const lesson = progress.progressState.ideas?.[asked.value!.key] ? asked.value!.key : key
  if (correct && right.value === false) rounds.takeBack()
  after.value = rounds.practise(lesson, correct)
  right.value = correct
  // After the last question a new practice begins.
  const next = { order: questions.map((row) => row.id), place: place.value + 1 }
  keepHere('practice', isLast.value ? undefined : next)
}
async function go() {
  if (isLast.value) return goBack(router, list)
  place.value++
  right.value = undefined
  after.value = undefined
  await nextTick()
  area.value?.focus({ preventScroll: true })
  window.scrollTo({ top: 0 })
}
</script>

<template>
  <article class="again">
    <FocusBar :to="list" />
    <section :key="place" ref="area" class="body" tabindex="-1">
      <EnglishNote :course="courseOf(key)" />
      <p v-if="text" class="eyebrow"><StudyText :text="text" /></p>
      <component
        :is="part.part"
        v-if="part"
        v-bind="part.props"
        :note="note"
        :onward="isLast ? t('Back to my list') : t('Another question')"
        @reviewed="answer"
        @next="go"
      >
        <div :id="note" class="source">
          <p v-if="after">{{ sentences[after] }}</p>
          <p v-else-if="right && isLast">{{ t('That was the last question for now.') }}</p>
          <RouterLink v-if="right === false" :to="lookAgain(workspace, asked!.key, 'again')">
            {{ t('Look at it again') }}
          </RouterLink>
          <BackLink v-if="!isLast" :to="list">{{ t('Back to my list') }}</BackLink>
        </div>
      </component>
      <template v-else>
        <p>{{ t('There is no question about this yet.') }}</p>
        <BackLink class="ui-button" :to="list">{{ t('Back to my list') }}</BackLink>
      </template>
    </section>
  </article>
</template>

<style scoped>
.again {
  max-width: 40rem;
  margin: 0 auto;
}
.body {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 14px;
  padding: 12px 0 40px;
  outline: none;
  overflow-wrap: anywhere;
}
.source {
  display: grid;
  gap: 6px;
  color: var(--color-text-soft);
  font-size: 15px;
}
.source a {
  justify-self: start;
  padding: 8px 0;
}
.ui-button {
  justify-self: start;
}
</style>
