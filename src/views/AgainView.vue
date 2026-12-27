<script setup lang="ts">
import { computed, nextTick, ref, useId } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import BackLink from '../components/BackLink.vue'
import CountHint from '../components/CountHint.vue'
import EnglishNote from '../components/EnglishNote.vue'
import FocusBar from '../components/FocusBar.vue'
import { partOf } from '../components/questionPart'
import StudyText from '../components/StudyText.vue'
import { abilityOf } from '../lib/abilities'
import { goBack, keepHere, keptHere } from '../lib/goBack'
import { courseOf } from '../lib/goals'
import { t } from '../lib/language'
import { learnPage, lookAgain, practiceOf, type After } from '../lib/round'
import { useLearningWorkspace } from '../lib/workspace'

const workspace = useLearningWorkspace()
const { progress, rounds } = workspace
const route = useRoute()
const router = useRouter()
const { course, row, step } = route.params
const key = `${course}:${row}${step ? '/' + step : ''}`
const fromCourse = route.query.from === 'course'
const back = fromCourse ? t('Back to course') : t('Back to my list')
const list = !fromCourse
  ? { name: 'can' }
  : workspace.catalog.getCourse(String(course))
    ? { name: 'course', params: { courseId: course } }
    : { name: 'module', params: { id: course } }

const { text } = abilityOf(workspace, key)
const questions = practiceOf(workspace, key)

const kept = keptHere<{ order: string[]; place: number }>('practice')
if (kept) questions.sort((a, b) => kept.order.indexOf(a.id) - kept.order.indexOf(b.id))
const place = ref(kept && kept.place < questions.length ? kept.place : 0)
const asked = computed(() => questions[place.value])
const isLast = computed(() => place.value + 1 >= questions.length)

const part = computed(() => asked.value && partOf(asked.value.question, isLast.value))

const isTry = computed(() => {
  const { ideas = {} } = progress.progressState
  const lesson = asked.value?.key ?? key
  return !ideas[lesson] && !ideas[key] && !progress.isUnitSolved(lesson)
})
const lesson = computed(() => learnPage(workspace, asked.value!.key))

const note = useId()
const area = ref<HTMLElement>()
const right = ref<boolean>()

const isNew = ref(false)
const after = ref<After>()

const sentences: Partial<Record<After, string>> = {
  tomorrow: t('Tomorrow you get a new question about it.'),
  later: t('This card comes again tomorrow.'),
  again: t('Soon we go through this lesson once more.'),
  rest: t('This one rests for two weeks now. Some things need time.'),
}
function answer(correct: boolean) {

  const lesson = progress.progressState.ideas?.[asked.value!.key] ? asked.value!.key : key
  if (correct && right.value === false) rounds.takeBack()
  const known = progress.progressState.ideas?.[lesson]?.assumed
  after.value = rounds.practise({ key: lesson, card: asked.value!.card }, correct)
  isNew.value = !!known && !progress.progressState.ideas?.[lesson]
  right.value = correct

  const next = { order: questions.map((row) => row.id), place: place.value + 1 }
  keepHere('practice', isLast.value ? undefined : next)
}
async function go() {
  if (isLast.value) return goBack(router, list)
  place.value++
  right.value = undefined
  after.value = undefined
  isNew.value = false
  await nextTick()
  area.value?.focus({ preventScroll: true })
  window.scrollTo({ top: 0 })
}
</script>

<template>
  <article class="again">
    <FocusBar :to="list" />
    <section :key="place" ref="area" class="body just-asked" tabindex="-1">
      <EnglishNote :course="courseOf(key)" />
      <p v-if="text" class="eyebrow"><StudyText :text="text" /></p>
      <component
        :is="part.part"
        v-if="part"
        v-bind="part.props"
        :note="note"
        :onward="isLast ? back : t('Another question')"
        @reviewed="answer"
        @next="go"
      >
        <div :id="note" class="result-note">
          <p v-if="after">{{ sentences[after] }}</p>
          <p v-else-if="right && isLast">{{ t('That was the last question for now.') }}</p>
          <template v-if="isTry && right !== undefined">
            <p>
              {{
                isNew
                  ? t('This topic is new to you after all. So it no longer counts as known.')
                  : t(
                      'This was only a try. Once you have learned this, the app asks you about it on later days.',
                    )
              }}
            </p>

            <RouterLink v-if="lesson" :to="lesson" replace>{{
              t('Learn this step by step')
            }}</RouterLink>
            <template v-else>
              <CountHint :course="courseOf(key)" />
              <RouterLink :to="lookAgain(workspace, asked!.key, 'again', fromCourse)">{{
                t('Read this')
              }}</RouterLink>
            </template>
          </template>
          <RouterLink
            v-else-if="right === false"
            :to="lookAgain(workspace, asked!.key, 'again', fromCourse)"
          >
            {{ t('Look at it again') }}
          </RouterLink>
          <BackLink v-if="!isLast" :to="list">{{ back }}</BackLink>
        </div>
      </component>
      <template v-else>
        <p>{{ t('There is no question about this yet.') }}</p>
        <BackLink class="ui-button" :to="list">{{ back }}</BackLink>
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
.result-note {
  display: grid;
  gap: 6px;
  color: var(--color-text-soft);
  font-size: 15px;
}
.result-note a {
  justify-self: start;
  padding: 8px 0;
}
.ui-button {
  justify-self: start;
}
</style>
