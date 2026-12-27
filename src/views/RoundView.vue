<script setup lang="ts">
import { nextTick, onUnmounted, ref, shallowRef, useId } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import EnglishNote from '../components/EnglishNote.vue'
import FocusBar from '../components/FocusBar.vue'
import NewToMe from '../components/NewToMe.vue'
import { partOf, type Part } from '../components/questionPart'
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
  type RoundStep,
  type Shown,
} from '../lib/round'
import { knownRoute } from '../lib/smallLessons'
import { useLearningWorkspace } from '../lib/workspace'

const workspace = useLearningWorkspace()
const { catalog, progress, rounds, content } = workspace
const route = useRoute()
const router = useRouter()

const note = useId()
interface Asked extends Part, Shown {
  title: string
  since: string

  long: boolean

  guess: boolean
  welcome?: string
}
const names = {
  repeat: t('Another try'),
  check: t('From a topic that we take as known'),
}
const asked = shallowRef<Asked>()
const right = ref<boolean>()

const held = ref('')

const said = ref('')
const after = ref<After>()
const over = ref(false)
const area = ref<HTMLElement>()
let gone = false
onUnmounted(() => {
  gone = true
})

const daysTo = (at: number) => Math.round((morning(at) - morning(Date.now())) / 86_400_000)

function praise(passed: number, next: number) {
  const known =
    passed < 60
      ? t('You still knew this after {n} weeks.', { n: Math.round(passed / 7) })
      : t('You still knew this after {n} months.', { n: Math.round(passed / 30) })

  if (next < passed) return known + ' ' + t('We ask once more soon, so that it stays.')
  return (
    known +
    ' ' +
    (next < 60
      ? t('The next question comes in about {n} weeks.', { n: Math.round(next / 7) })
      : t('The next question comes in about {n} months.', { n: Math.round(next / 30) }))
  )
}
const toGo = (cards: number) =>
  cards > 1 ? t('Quick cards: {n} to go', { n: cards }) : t('Quick cards: the last one')
function since(last: number) {
  const days = -daysTo(last)
  if (days < 2) return t('Last seen yesterday')
  if (days < 14) return t('Last seen a few days ago')
  return days < 90 ? t('Last seen some weeks ago') : t('Last seen some months ago')
}

function pageOf(key: string) {
  const { known } = route.query
  const skip =
    known === courseOf(key) && !progress.isUnitSolved(key) && knownRoute(catalog, key, true)
  return skip || lessonPage(workspace, key, true)
}
async function open() {
  const isQuick = !!asked.value?.card && right.value && !held.value && !after.value
  right.value = undefined
  after.value = undefined
  held.value = ''
  for (;;) {
    const step = rounds.open()
    if (!step) {
      asked.value = undefined
      over.value = true
      break
    }
    const toDeal = rounds.toDeal()
    if (content && step.kind !== 'lesson' && !toDeal.length &&
        (!progress.hasOpened(step.key) || !await content.load(textsOf(step.key)))) {
      if (!content.state.failed && !gone) await router.replace({ name: 'courses', query: { locked: '1' } })
      return
    }

    if (gone) return
    if (toDeal.length) {
      rounds.deal()
      continue
    }
    if (step.kind === 'lesson') {

      if (rounds.open()?.key !== step.key) continue
      await router.replace(pageOf(step.key))
      return
    }
    const { ideas = {}, round, tries = '' } = progress.progressState
    const idea = ideas[step.key]
    const question = questionOf(workspace, step)
    if (!idea || !question) {
      // A changed bank is never evidence of a correct answer.
      await router.replace({ name: 'learn' })
      return
    }
    const { at, done, steps } = round!
    const { key, card, kind } = step
    const moves = rounds.decides() && idea.due <= Date.now()
    asked.value = {
      key,
      card,
      at,
      done,
      long: moves && !idea.assumed && daysTo(idea.last) <= -14,

      guess:
        kind === 'check' &&
        (question.kind === 'check' || (question.kind === 'problem' && !!question.problem.choices)),
      ...partOf(question),
      title: titleOf(workspace, key),
      since: kind !== 'ask' ? names[kind] : card ? toGo(rounds.run()) : since(idea.last),
      welcome:
        kind === 'repeat'
          ? card
            ? undefined
            : t('This went wrong earlier. Here is another try.')
          : done || kind === 'check'
            ? undefined
            : welcome(steps, tries),
    }
    break
  }
  said.value = isQuick && asked.value ? t('Correct') + '. ' + asked.value.since : ''
  await nextTick()
  area.value?.focus({ preventScroll: true })
  window.scrollTo({ top: 0 })
}
void open()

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

const sentences: Record<After, string> = {
  soon: t('Later in this round you get another try.'),
  hard: t('This one is still hard. Look at the lesson again when you have time.'),
  now: t('We go through this lesson once more now.'),
  again: t('Soon we go through this lesson once more.'),
  rest: t('This one rests for two weeks now. Some things need time.'),
  tomorrow: t('That’s enough for today. This topic is scheduled for review.'),
  card: t('This card comes again in this round.'),
  later: t('That is fine for today. This card comes again another day.'),
  open: t('Now we go through this topic step by step.'),
  below: t('This builds on something else that is new to you. We start there.'),
}
function answer(correct: boolean) {
  const { key, long } = asked.value!
  if (correct && right.value === false) rounds.takeBack()
  const { last = 0 } = progress.progressState.ideas?.[key] ?? {}
  after.value = rounds.answer(correct, asked.value)
  right.value = correct
  const { due = 0, misses, open } = progress.progressState.ideas?.[key] ?? {}

  const isCalm = !misses && !open && !after.value
  held.value = correct && long && isCalm ? praise(-daysTo(last), daysTo(due)) : ''
}
let leaving = false
async function go() {
  if (leaving) return
  leaving = true
  await open()
  leaving = false
}

function giveUp() {
  answer(false)
  void go()
}
</script>

<template>
  <article class="round">
    <FocusBar :to="{ name: 'learn' }" :value="rounds.share()" :label="t('This round')" />
    <p class="visually-hidden" role="status">{{ said }}</p>
    <section
      v-if="asked"
      :key="asked.at + ' ' + asked.done"
      ref="area"
      class="body just-asked"
      tabindex="-1"
    >
      <EnglishNote :course="courseOf(asked.key)" />
      <p v-if="asked.welcome" class="welcome">{{ asked.welcome }}</p>
      <p class="eyebrow">{{ asked.since }}</p>
      <component
        :is="asked.part"
        v-bind="{ ...asked.props, ...(asked.card && { quick: true, stay: !!held || !!after }) }"
        :note="note"
        @reviewed="answer"
        @next="go"
      >
        <div :id="note" class="result-note">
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
.over {
  justify-items: center;
  padding-top: clamp(20px, 14vh, 130px);
  text-align: center;
}
.over h1 {
  font-size: clamp(22px, 5.4vw, 29px);
}
</style>
