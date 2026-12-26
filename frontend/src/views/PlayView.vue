<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import CourseExercise from '../components/CourseExercise.vue'
import EnglishNote from '../components/EnglishNote.vue'
import FocusBar from '../components/FocusBar.vue'
import LessonCheck from '../components/LessonCheck.vue'
import LessonPlayer from '../components/LessonPlayer.vue'
import RoundEnd from '../components/RoundEnd.vue'
import StudyText from '../components/StudyText.vue'
import { t } from '../lib/language'
import { morning } from '../lib/memory'
import { keepPlace, place } from '../lib/place'
import {
  knownRoute,
  lessonAfter,
  playable,
  playRoute,
  rowKey,
  solvedRows,
} from '../lib/smallLessons'
import { useLearningWorkspace } from '../lib/workspace'

/**
 * One small lesson fills the page: steps to act on, one problem without help and the gained skill. The lesson at the end
 * of a row puts the pieces together. A learner who knows a topic can go straight to the problem of that last lesson.
 */
const { catalog, progress, rounds } = useLearningWorkspace()
const route = useRoute()
const router = useRouter()

const key = computed(() => {
  const { course, row, step } = route.params
  return `${course}:${row}${step ? '/' + step : ''}`
})
const course = computed(() => key.value.split(':')[0]!)
const row = computed(() => catalog.getRow(rowKey(key.value)))
const lesson = computed(() => playable(catalog, key.value))
/** The topic, if it belongs to a base course. Some topics of other courses have the same ID. */
const baseTopic = computed(() => {
  const id = String(route.params.row)
  return catalog.getLessonModule(id)?.courseId === course.value ? catalog.getLesson(id) : undefined
})
/** The last lesson of such a topic checks its skills with several questions. */
const base = computed(() => (key.value === rowKey(key.value) ? baseTopic.value : undefined))
const inRound = computed(() => route.query.session === 'active')
/** The learner looks at a lesson again in the middle of a round and then goes back to its questions. */
const visiting = computed(() => route.query.from === 'round')
const again = computed(() => inRound.value && progress.progressState.ideas?.[key.value]?.again)
const known = computed(() => route.query.known === 'yes')
const list = computed(() => [...(row.value?.steps ?? []), ...(row.value ? [row.value] : [])])

const stage = ref<'steps' | 'problem' | 'end'>('steps')
const start = ref(0)
const solved = ref(0)
const looking = ref(false)
const missed = ref(false)
/** The learner saw the solution of the last problem before they had an answer. */
const shown = ref(false)
const area = ref<HTMLElement>()
const steps = computed(() => lesson.value?.screens?.length ?? 0)
/** How far the bar goes. A round counts its questions and this lesson together. */
const reached = computed(() => {
  const share = solved.value / (steps.value + 1)
  if (!inRound.value) return stage.value === 'end' ? 1 : share
  return rounds.share(stage.value === 'end' ? 0 : share)
})
const done = computed(() => {
  const record = solvedRows(progress.progressState.solvedUnits).get(rowKey(key.value))
  const all = progress.isUnitSolved(rowKey(key.value))
  return new Set(list.value.filter((item) => all || record?.steps.has(item.id)).map((x) => x.id))
})
let wasWhole = false
watch(
  () => route.fullPath,
  () => {
    if (route.name !== 'play') return
    stage.value = known.value || !steps.value ? 'problem' : 'steps'
    solved.value = start.value = known.value ? 0 : Math.min(place(key.value), steps.value)
    looking.value = missed.value = shown.value = false
    wasWhole = done.value.size === list.value.length
    const id = baseTopic.value?.id
    if (id && progress.isLessonUnlocked(id)) progress.touchLesson(id)
    void nextTick(() => area.value?.focus({ preventScroll: true }))
  },
  { immediate: true },
)
const first = computed(() => course.value + ':' + (row.value?.steps?.[0]?.id ?? row.value?.id))
const skip = computed(() =>
  stage.value === 'steps' && !solved.value && !visiting.value
    ? knownRoute(catalog, key.value, inRound.value)
    : undefined,
)
/** This lesson was the last open one of its topic. */
const whole = computed(
  () => list.value.length > 1 && !wasWhole && done.value.size === list.value.length,
)
/** The first question about a new lesson comes on the next day. A lesson that somebody opens again keeps its date. */
const tomorrow = computed(
  () => progress.progressState.ideas?.[key.value]?.due === morning(Date.now(), 1),
)
const home = computed(() =>
  inRound.value || visiting.value
    ? { name: visiting.value ? 'round' : 'learn' }
    : base.value || catalog.getCourse(course.value)
      ? { name: 'course', params: { courseId: course.value } }
      : { name: 'module', params: { id: course.value } },
)

function reach(step: number) {
  solved.value = step
  // A look back in the middle of a round must not take the place in the new lesson.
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
  if (!visiting.value) keepPlace(key.value, 0)
  if (!base.value && lesson.value) progress.solveUnit(course.value, lesson.value.id)
}
function finish() {
  if (stage.value === 'end') return
  save()
  if (inRound.value) rounds.taught(key.value)
  void show('end')
}
function solve(sawSolution: boolean) {
  shown.value = sawSolution
  finish()
}
/**
 * After a miss the topic starts with its first small step. In a round nobody has learned anything new with a known topic. So
 * the round goes on with the next one, and the learner can show at once that they know this one too.
 */
function afterKnown() {
  if (missed.value) return void router.replace(playRoute(first.value, inRound.value))
  if (!inRound.value) return finish()
  save()
  void router.replace({ name: 'round', query: { known: course.value } })
}

const wrong = t('Not quite. We go through this topic step by step.')

let leaving = false
async function goOn() {
  if (leaving) return
  leaving = true
  try {
    if (inRound.value || visiting.value) {
      await router.replace({ name: 'round' })
      return
    }
    const next = lessonAfter(catalog, key.value)
    await router.replace(next ? playRoute(next) : home.value)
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
    <EnglishNote :course="course" />

    <div v-if="!lesson || !row" class="body">
      <h1>{{ t('Course unavailable') }}</h1>
      <RouterLink to="/courses">{{ t('Browse courses') }}</RouterLink>
    </div>

    <div
      v-else
      :key="key"
      ref="area"
      class="body"
      :class="{ playing: stage === 'steps' }"
      tabindex="-1"
    >
      <div v-if="stage !== 'end'" class="title">
        <p v-if="again" class="eyebrow">{{ t('Once more from the start') }}</p>
        <p v-else-if="row !== lesson && lesson.title !== row.title" class="eyebrow">
          {{ row.title }}
        </p>
        <h1><StudyText :text="lesson.title" /></h1>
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
        <LessonPlayer
          v-show="stage === 'steps' || looking"
          :course-id="course"
          :unit="lesson"
          :start="start"
          @solved="reach"
        />
        <button
          v-if="stage === 'steps' && solved >= steps"
          type="button"
          class="ui-button primary go"
          @click="show('problem')"
        >
          {{ t('Now without help') }}
        </button>
      </template>

      <section v-if="stage === 'problem'" class="problem">
        <p v-if="known" class="muted">
          {{ t('Solve this without help. Then the whole topic counts as known.') }}
        </p>
        <LessonCheck
          v-if="base"
          :lesson="base"
          :miss="known ? wrong : undefined"
          @miss="missed = true"
          @passed="inRound && rounds.taught(key)"
          @next="known ? afterKnown() : finish()"
        />
        <CourseExercise
          v-else-if="known"
          :unit="lesson"
          active
          review
          :miss="wrong"
          @reviewed="missed = !$event"
          @next="afterKnown"
        />
        <CourseExercise v-else :unit="lesson" active @solved="solve" />
        <RouterLink v-if="known" class="quiet" :to="playRoute(first, inRound)" replace>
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
        <h1><StudyText :text="lesson.can ?? lesson.title" /></h1>
        <p v-if="shown && tomorrow && !visiting">
          {{ t('Tomorrow you try it with another example.') }}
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
          {{ visiting ? t('Go on with the round') : t('Continue') }}
        </button>
        <RouterLink v-if="!inRound && !visiting" class="quiet" :to="home">{{
          t('Back to the course')
        }}</RouterLink>
      </section>

      <RouterLink v-if="skip" class="quiet" :to="skip" replace>
        {{ t('I know this topic already') }}
      </RouterLink>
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
.go {
  min-height: 52px;
  font-size: 16px;
}
.problem :deep(.save) {
  width: 100%;
  min-height: 50px;
  font-size: 16px;
}
.problem {
  display: grid;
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
