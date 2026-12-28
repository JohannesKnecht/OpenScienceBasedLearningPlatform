<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import AiNote from '../components/AiNote.vue'
import BackLink from '../components/BackLink.vue'
import CourseExercise from '../components/CourseExercise.vue'
import EnglishNote from '../components/EnglishNote.vue'
import FocusBar from '../components/FocusBar.vue'
import LessonCheck from '../components/LessonCheck.vue'
import LessonPlayer from '../components/LessonPlayer.vue'
import LessonReading from '../components/LessonReading.vue'
import RoundEnd from '../components/RoundEnd.vue'
import StudyText from '../components/StudyText.vue'
import { canOf } from '../lib/abilities'
import { goBack } from '../lib/goBack'
import { t } from '../lib/language'
import { morning } from '../lib/memory'
import { keepPlace, place } from '../lib/place'
import { canFindPlace, wayBack } from '../lib/round'
import { explains } from '../lib/screens'
import {
  knownRoute,
  lessonAfter,
  playable,
  playRoute,
  rowKey,
  solvedLessons,
} from '../lib/smallLessons'
import { useLearningWorkspace } from '../lib/workspace'

const workspace = useLearningWorkspace()
const { catalog, progress, rounds } = workspace
const route = useRoute()
const router = useRouter()

const key = computed(() => {
  const { course, row, step } = route.params
  return `${course}:${row}${step ? '/' + step : ''}`
})
const course = computed(() => key.value.split(':')[0]!)
const row = computed(() => catalog.getRow(rowKey(key.value)))
const lesson = computed(() => playable(catalog, key.value))

const baseTopic = computed(() => {
  const id = String(route.params.row)
  return catalog.getLessonModule(id)?.courseId === course.value ? catalog.getLesson(id) : undefined
})

const base = computed(() => (key.value === rowKey(key.value) ? baseTopic.value : undefined))
const inRound = computed(() => route.query.session === 'active')

const visiting = computed(() => wayBack(route))
const again = computed(() => inRound.value && progress.progressState.ideas?.[key.value]?.again)
const known = computed(() => route.query.known === 'yes')
const list = computed(() => [...(row.value?.steps ?? []), ...(row.value ? [row.value] : [])])

const stage = ref<'steps' | 'problem' | 'end'>('steps')
const start = ref(0)
const solved = ref(0)
const looking = ref(false)
const missed = ref(false)

const shown = ref(false)

const kept = ref(false)
const area = ref<HTMLElement>()
const reading = computed(() =>
  !lesson.value?.screens?.length && base.value?.sections.length ? base.value : undefined,
)
const steps = computed(() => reading.value ? 1 : (lesson.value?.screens?.length ?? 0))

const explanation = computed(() =>
  workspace.content && !reading.value && base.value && explains(base.value) ? base.value : undefined,
)
const explaining = ref(false)

const reached = computed(() => {
  const share = reading.value && stage.value === 'problem' ? 0.5 : solved.value / (steps.value + 1)
  if (!inRound.value) return stage.value === 'end' ? 1 : share
  return rounds.share(stage.value === 'end' || kept.value ? 0 : share)
})
const done = computed(() =>
  row.value ? solvedLessons(progress, rowKey(key.value), row.value) : new Set<string>(),
)
let wasWhole = false
let wasSolved = false
watch(
  () => route.fullPath,
  () => {
    if (route.name !== 'play') return
    stage.value = known.value || !steps.value ? 'problem' : 'steps'
    solved.value = start.value = known.value ? 0 : Math.min(place(key.value), steps.value)
    looking.value = missed.value = shown.value = kept.value = explaining.value = false
    wasWhole = done.value.size === list.value.length
    wasSolved =
      progress.isUnitSolved(key.value) && !progress.progressState.ideas?.[key.value]?.assumed
    void nextTick(() => area.value?.focus({ preventScroll: true }))
  },
  { immediate: true },
)
const first = computed(() => course.value + ':' + (row.value?.steps?.[0]?.id ?? row.value?.id))
const ofTopic = computed(() => key.value === rowKey(key.value))

const skip = computed(() => {
  if (stage.value !== 'steps' || solved.value || visiting.value || route.query.known)
    return undefined
  if (!workspace.content && inRound.value && canFindPlace(workspace, key.value))
    return {
      to: { name: 'find', params: { course: course.value } },
      label: t('I know some of this'),
    }
  const topic = knownRoute(catalog, key.value, inRound.value)
  if (topic) return { to: topic, label: t('I know this topic already') }
  if (ofTopic.value || progress.isUnitSolved(key.value)) return undefined
  return { to: withKnown(key.value, 'yes'), label: t('I can do this already') }
})
function withKnown(lesson: string, known: 'yes' | 'no') {
  const page = playRoute(lesson, inRound.value)
  return { ...page, query: { ...page.query, known } }
}

const stepsAfter = computed(() => withKnown(ofTopic.value ? first.value : key.value, 'no'))

const whole = computed(
  () => list.value.length > 1 && !wasWhole && done.value.size === list.value.length,
)

const tomorrow = computed(
  () => progress.progressState.ideas?.[key.value]?.due === morning(Date.now(), 1),
)
const home = computed(() => {
  if (visiting.value) return visiting.value.to
  if (inRound.value) return { name: 'learn' }
  return base.value || catalog.getCourse(course.value)
    ? { name: 'course', params: { courseId: course.value } }
    : { name: 'module', params: { id: course.value } }
})

function reach(step: number) {
  solved.value = step

  if (!visiting.value) keepPlace(key.value, step)
}
async function show(next: typeof stage.value) {
  stage.value = next
  looking.value = false
  await nextTick()
  area.value?.focus({ preventScroll: true })
  window.scrollTo({ top: 0 })
}

function save() {
  if (kept.value) return
  kept.value = true
  if (!visiting.value) keepPlace(key.value, 0)
  if (!base.value && lesson.value) {
    progress.solveUnit(course.value, lesson.value.id)
    if (known.value && !wasSolved) progress.knew(key.value)
  }
}
function finish() {
  if (stage.value === 'end') return
  save()
  if (inRound.value) rounds.taught(key.value)
  void show('end')
}
function solve(sawSolution: boolean) {
  shown.value = sawSolution
  save()
  if (inRound.value) rounds.taught(key.value)
}

function tried(correct: boolean) {
  missed.value = !correct
  if (correct) save()
}

function afterKnown() {
  if (missed.value) return void router.replace(stepsAfter.value)
  if (!inRound.value) return finish()
  save()
  void router.replace({ name: 'round', query: ofTopic.value ? { known: course.value } : {} })
}

function passed() {
  save()
  if (known.value && !wasSolved) progress.knew(key.value)
  if (inRound.value) rounds.taught(key.value)
}

const wrong = computed(() =>
  ofTopic.value
    ? t('Not quite. We go through this topic step by step.')
    : t('Not quite. We go through it step by step.'),
)

let leaving = false
async function goOn() {
  if (visiting.value) return goBack(router, visiting.value.to)
  if (leaving) return
  leaving = true
  try {
    if (inRound.value) {
      await router.replace({ name: 'round' })
      return
    }
    const next = lessonAfter(catalog, key.value)
    if (!next || (workspace.content && !workspace.content.canOpen(next))) return goBack(router, home.value)
    await router.replace(playRoute(next))
  } finally {
    leaving = false
  }
}
</script>

<template>
  <article class="play">
    <FocusBar
      :to="home"
      :value="reached"
      :label="inRound ? t('This round') : t('Steps of this lesson')"
    />
    <EnglishNote :entry="key" />

    <div v-if="!lesson || !row" class="body">
      <h1>{{ t('Course unavailable') }}</h1>
      <RouterLink to="/courses">{{ t('Browse courses') }}</RouterLink>
    </div>

    <div
      v-else
      :key="key"
      ref="area"
      class="body"
      :class="{ playing: stage === 'steps' && !reading }"
      tabindex="-1"
    >
      <div v-if="stage !== 'end'" class="title">
        <p v-if="again" class="eyebrow">{{ t('Once more from the start') }}</p>
        <p v-else-if="row !== lesson && lesson.title !== row.title" class="eyebrow">
          {{ row.title }}
        </p>
        <h1><StudyText :text="lesson.title" /></h1>
        <AiNote v-if="stage === 'steps' || known || !steps" lesson />
      </div>

      <template v-if="steps && !known">
        <button
          v-if="stage === 'problem'"
          type="button"
          class="look"
          :aria-expanded="looking"
          @click="looking = !looking"
        >
          {{ looking ? t('Hide the steps') : t('Look at the steps again') }}
        </button>
        <template v-if="explanation && stage === 'steps'">
          <button
            type="button"
            class="look explain"
            :aria-expanded="explaining"
            @click="explaining = !explaining"
          >
            {{ explaining ? t('Hide the explanation') : t('Read the explanation first') }}
          </button>
          <LessonReading v-show="explaining" class="explanation" :lesson="explanation" explanation />
        </template>
        <LessonReading
          v-if="reading"
          v-show="stage === 'steps' || looking"
          :lesson="reading"
        />
        <LessonPlayer
          v-else
          v-show="stage === 'steps' || looking"
          :course-id="course"
          :unit="lesson"
          :start="start"
          @solved="reach"
        />
        <LessonReading
          v-if="base && !reading && solved >= steps && base.definitions.length"
          v-show="stage === 'steps' || looking"
          :lesson="base"
        />
        <button
          v-if="stage === 'steps' && (reading || solved >= steps)"
          type="button"
          class="ui-button primary go"
          @click="show('problem')"
        >
          {{ t('Now without help') }}
        </button>
      </template>

      <section v-if="stage === 'problem'" class="problem">
        <p v-if="known" class="muted">
          {{
            ofTopic
              ? t('Solve this without help. Then the whole topic counts as known.')
              : t('Solve this without help. Then you can skip this lesson.')
          }}
        </p>
        <LessonCheck
          v-if="base"
          :lesson="base"
          :miss="known ? wrong : undefined"
          @miss="missed = true"
          @passed="passed"
          @next="known ? afterKnown() : finish()"
        />
        <CourseExercise
          v-else-if="known"
          :unit="lesson"
          active
          review
          :miss="wrong"
          @reviewed="tried"
          @next="afterKnown"
        />
        <CourseExercise v-else :unit="lesson" active @answered="solve" @solved="show('end')" />
        <RouterLink v-if="known" class="quiet" :to="stepsAfter" replace>
          {{ t('Start with the first step') }}
        </RouterLink>
      </section>

      <section v-if="stage === 'end'" class="end">
        <svg v-if="!shown" class="tick" viewBox="0 0 80 80" aria-hidden="true">
          <circle cx="40" cy="40" r="34" />
          <path d="m25 41 11 11 20-23" />
        </svg>
        <p class="eyebrow">
          {{
            shown
              ? t('You have seen how it works')
              : whole
                ? t('Topic finished. Now you can')
                : t('Now you can')
          }}
        </p>
        <h1><StudyText :text="canOf(lesson) ?? lesson.title" /></h1>
        <p v-if="shown && tomorrow && !visiting">
          {{ t('Come back later to practise this again.') }}
        </p>
        <template v-if="list.length > 1">
          <ol class="path" aria-hidden="true">
            <li v-for="item in list" :key="item.id" :class="{ done: done.has(item.id) }" />
          </ol>
          <p class="muted">
            {{ row.title }} ·
            {{ t('{done} of {total} lessons', { done: done.size, total: list.length }) }}
          </p>
        </template>
        <RoundEnd v-if="inRound && !rounds.step()" @more="router.replace({ name: 'round' })" />
        <button v-else type="button" class="ui-button primary go" @click="goOn">
          {{ visiting?.says ?? t('Continue') }}
        </button>
        <BackLink v-if="!inRound && !visiting" class="quiet" :to="home">{{
          t('Back to the course')
        }}</BackLink>
      </section>

      <RouterLink v-if="skip" class="quiet" :to="skip.to" replace>{{ skip.label }}</RouterLink>
    </div>
  </article>
</template>

<style scoped>
.play {
  max-width: 40rem;
  margin: 0 auto;
}
.body {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 22px;
  padding: 12px 0 40px;
  outline: none;
  overflow-wrap: anywhere;
}
/* Room below lets every new step start at the top, so the learner sees one thing at a time. */
.playing {
  padding-bottom: 55vh;
}
.title h1 {
  font-size: clamp(22px, 5vw, 28px);
  line-height: 1.25;
}
/* The notice stays low, so that the first task keeps its place on a small phone. */
.title .ai-note {
  display: block;
  margin-bottom: -8px;
  padding: 3px 0 4px;
  font-size: 12px;
  line-height: 1.4;
}
@media (max-height: 700px) {
  .body:has(.ai-note) {
    padding-top: 2px;
  }
}
.go {
  min-height: 52px;
  font-size: 16px;
}
.problem :deep(.next) {
  width: 100%;
  min-height: 50px;
  font-size: 16px;
}
.problem {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 18px;
}
.look,
.quiet {
  justify-self: center;
  min-height: 44px;
  padding: 10px 14px;
  border: 0;
  background: none;
  color: var(--color-text-muted);
  font: inherit;
  font-size: 14px;
  text-decoration: underline;
  text-underline-offset: 3px;
}
.look {
  justify-self: start;
  padding-left: 0;
}
/* The area for the finger reaches into the gaps, so that the first question stays in sight. */
.explain {
  margin-block: -14px -20px;
}
.explanation {
  padding-bottom: 22px;
  border-bottom: 1px solid var(--color-border);
}
.end {
  display: grid;
  justify-items: center;
  gap: 14px;
  padding-top: clamp(20px, 9vh, 90px);
  text-align: center;
}
.end h1 {
  max-width: 30rem;
  font-size: clamp(22px, 5.4vw, 29px);
  line-height: 1.3;
}
.end .go {
  width: min(100%, 22rem);
  margin-top: 14px;
}
.tick {
  width: 88px;
  fill: none;
  stroke: #2f8f63;
  stroke-width: 6;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.tick circle {
  fill: #e2f5ea;
  stroke: none;
  transform-origin: center;
  animation: pop 0.35s ease-out;
}
.tick path {
  stroke-dasharray: 50;
  animation: draw 0.4s 0.2s ease-out backwards;
}
.path {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 6px;
  max-width: 22rem;
  padding: 0;
  margin: 10px 0 0;
  list-style: none;
}
.path li {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: var(--color-surface-strong);
}
.path .done {
  background: #2f8f63;
}
@keyframes pop {
  from {
    transform: scale(0.4);
  }
  70% {
    transform: scale(1.08);
  }
}
@keyframes draw {
  from {
    stroke-dashoffset: 50;
  }
}
@media (prefers-reduced-motion: reduce) {
  .tick circle,
  .tick path {
    animation: none;
  }
}
</style>
