<script setup lang="ts">
import { nextTick, onUnmounted, ref, shallowRef, useId, type Component } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import CourseExercise from '../components/CourseExercise.vue'
import EnglishNote from '../components/EnglishNote.vue'
import FlashcardPrompt from '../components/FlashcardPrompt.vue'
import FocusBar from '../components/FocusBar.vue'
import InlineReview from '../components/InlineReview.vue'
import NewToMe from '../components/NewToMe.vue'
import RoundEnd from '../components/RoundEnd.vue'
import StudyText from '../components/StudyText.vue'
import { courseOf } from '../lib/goals'
import { t } from '../lib/language'
import { morning } from '../lib/memory'
import {
  lessonPage,
  lookAgain,
  nextLesson,
  questionOf,
  textsOf,
  titleOf,
  type After,
  type Recall,
  type RoundStep,
  type Shown,
} from '../lib/round'
import { knownRoute } from '../lib/smallLessons'
import { useLearningWorkspace } from '../lib/workspace'

/** The questions of a round about earlier lessons. The new lesson plays on its own page, then the round goes on here. */
const workspace = useLearningWorkspace()
const { catalog, progress, rounds, content } = workspace
const route = useRoute()
const router = useRouter()

const note = useId()
/** Each part tells how the first try went and shows its slot at the end. */
function partOf(question: Recall, long: boolean): { part: Component; props: object } {
  if (question.kind === 'problem')
    return { part: CourseExercise, props: { unit: question.problem, active: true, review: true } }
  if (question.kind === 'card')
    return { part: FlashcardPrompt, props: { card: question.card, stay: long } }
  return { part: InlineReview, props: { assessment: question.assessment } }
}
interface Asked extends ReturnType<typeof partOf>, Shown {
  title: string
  since: string
  /** The last question about it was asked two weeks ago or earlier. */
  long: boolean
  /** The question has nothing for somebody who does not know the topic. */
  guess: boolean
  welcome?: string
}
const names = {
  repeat: t('Second try'),
  check: t('From a topic that we take as known'),
}
const asked = shallowRef<Asked>()
const right = ref<boolean>()
/** What a right answer after a long time means. */
const held = ref('')
const over = ref(false)
const area = ref<HTMLElement>()
let gone = false
onUnmounted(() => {
  gone = true
})

const daysTo = (at: number) => Math.round((morning(at) - morning(Date.now())) / 86_400_000)
/** The learner sees that the memory grows. */
function praise(passed: number, next: number) {
  const known =
    passed < 60
      ? t('You still knew this after {n} weeks.', { n: Math.round(passed / 7) })
      : t('You still knew this after {n} months.', { n: Math.round(passed / 30) })
  // After a break the next gap is shorter than the break. A number would sound like a punishment.
  if (next < passed) return known + ' ' + t('We ask once more soon, so that it stays.')
  return (
    known +
    ' ' +
    (next < 60
      ? t('The next question comes in about {n} weeks.', { n: Math.round(next / 7) })
      : t('The next question comes in about {n} months.', { n: Math.round(next / 30) }))
  )
}
function since(last: number) {
  const days = -daysTo(last)
  if (days < 2) return t('Last seen yesterday')
  if (days < 14) return t('Last seen a few days ago')
  return days < 90 ? t('Last seen some weeks ago') : t('Last seen some months ago')
}

/** The page of a lesson. A learner who has just shown that they know a topic can do the same with the next one. */
function pageOf(key: string) {
  const { known } = route.query
  const skip =
    known === courseOf(key) && !progress.isUnitSolved(key) && knownRoute(catalog, key, true)
  return skip || lessonPage(workspace, key, true)
}
async function open() {
  right.value = undefined
  for (;;) {
    const step = rounds.open()
    if (!step) {
      asked.value = undefined
      over.value = true
      break
    }
    await content?.load(textsOf(step.key))
    // The learner may have left while a slow connection was loading.
    if (gone) return
    if (step.kind === 'lesson') {
      // Only the texts tell which small lesson of a topic comes next.
      if (rounds.open()?.key !== step.key) continue
      await router.replace(pageOf(step.key))
      return
    }
    const { ideas = {}, round, tries = '' } = progress.progressState
    const idea = ideas[step.key]
    const question = questionOf(workspace, step)
    if (!idea || !question) {
      // A lesson can lose its questions when a course changes.
      rounds.answer(true)
      continue
    }
    const { at, done, steps } = round!
    const long = !idea.assumed && idea.due <= Date.now() && daysTo(idea.last) <= -14
    asked.value = {
      key: step.key,
      at,
      done,
      long,
      // Nobody has taught this topic yet, so a learner without an idea must not have to guess.
      guess:
        step.kind === 'check' &&
        (question.kind === 'check' || (question.kind === 'problem' && !!question.problem.choices)),
      ...partOf(question, long),
      title: titleOf(workspace, step.key),
      since: step.kind === 'ask' ? since(idea.last) : names[step.kind],
      welcome:
        step.kind === 'repeat'
          ? t('This went wrong earlier. Here is another question about it.')
          : done || step.kind === 'check'
            ? undefined
            : welcome(steps, tries),
    }
    break
  }
  await nextTick()
  area.value?.focus({ preventScroll: true })
  window.scrollTo({ top: 0 })
}
void open()

/** The first question of a round says what this round is for. */
function welcome(steps: RoundStep[], tries: string) {
  if (steps.some((step) => step.back)) return t('We start with something you know.')
  if (steps.every((step) => step.kind !== 'lesson'))
    return (
      t('Today we make the things you have learned stick.') +
      (nextLesson(workspace) ? ' ' + t('That makes the next lesson easier.') : '')
    )
  return tries.length < 3
    ? t('First a warm-up with something you know. Then something new.')
    : undefined
}

/** One sentence says what follows a miss. */
const sentences: Record<After, string> = {
  soon: t('Later in this round you get another question about it.'),
  hard: t('This one is still hard. Look at the lesson again when you have time.'),
  now: t('We go through this lesson once more now.'),
  again: t('Soon we go through this lesson once more.'),
  rest: t('This one rests for two weeks now. Some things need time.'),
  tomorrow: t('That is fine for today. Tomorrow you get a new question about it.'),
  open: t('Now we go through this topic step by step.'),
  below: t('This builds on something else that is new to you. We start there.'),
}
const after = ref<After>()
function answer(correct: boolean) {
  const { key, long } = asked.value!
  if (correct && right.value === false) rounds.takeBack()
  const last = progress.progressState.ideas?.[key]?.last ?? 0
  after.value = rounds.answer(correct, asked.value)
  right.value = correct
  const due = progress.progressState.ideas?.[key]?.due ?? 0
  held.value = correct && long ? praise(-daysTo(last), daysTo(due)) : ''
}
let leaving = false
async function go() {
  if (leaving) return
  leaving = true
  await open()
  leaving = false
}
/** The learner goes straight to the lesson. */
function giveUp() {
  answer(false)
  void go()
}
</script>

<template>
  <article class="round">
    <FocusBar :to="{ name: 'learn' }" :value="rounds.share()" :label="t('This round')" />
    <section v-if="asked" :key="asked.at + ' ' + asked.done" ref="area" class="body" tabindex="-1">
      <EnglishNote :course="courseOf(asked.key)" />
      <p v-if="asked.welcome" class="welcome">{{ asked.welcome }}</p>
      <p class="eyebrow">{{ asked.since }}</p>
      <component :is="asked.part" v-bind="asked.props" :note="note" @reviewed="answer" @next="go">
        <div :id="note" class="source">
          <p>{{ t('This was:') }} <StudyText :text="asked.title" /></p>
          <p v-if="held">{{ held }}</p>
          <p v-if="after">{{ sentences[after] }}</p>
          <RouterLink
            v-if="!right && !['now', 'again', 'rest', 'open', 'below'].includes(after ?? '')"
            :to="lookAgain(workspace, asked.key)"
          >
            {{ t('Look at it again') }}
          </RouterLink>
        </div>
      </component>
      <NewToMe v-if="asked.guess && right === undefined" @click="giveUp" />
    </section>
    <section v-else-if="over" ref="area" class="body over" tabindex="-1">
      <h1>{{ t('Done!') }}</h1>
      <RoundEnd names-lesson @more="open" />
    </section>
  </article>
</template>

<style scoped>
.round {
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
.welcome {
  margin-bottom: 8px;
  color: var(--color-text-soft);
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
.over {
  justify-items: center;
  padding-top: clamp(20px, 14vh, 130px);
  text-align: center;
}
.over h1 {
  font-size: clamp(22px, 5.4vw, 29px);
}
</style>
