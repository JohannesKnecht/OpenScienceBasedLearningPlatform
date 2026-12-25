<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import CourseExercise from '../components/CourseExercise.vue'
import LessonCheck from '../components/LessonCheck.vue'
import LessonPlayer from '../components/LessonPlayer.vue'
import StudyText from '../components/StudyText.vue'
import { t } from '../lib/language'
import { keepPlace, place } from '../lib/place'
import { lessonAfter, playable, playRoute, rowKey, solvedRows } from '../lib/smallLessons'
import { useLearningWorkspace } from '../lib/workspace'

/**
 * One small lesson fills the page: steps to act on, one problem without help and the gained skill. The lesson at the end
 * of a row puts the pieces together. A learner who knows a topic can go straight to the problem of that last lesson.
 */
const { catalog, progress, session } = useLearningWorkspace()
const route = useRoute()
const router = useRouter()

const key = computed(() => {
  const { course, row, step } = route.params
  return `${course}:${row}${step ? '/' + step : ''}`
})
const course = computed(() => key.value.split(':')[0]!)
const row = computed(() => catalog.getRow(rowKey(key.value)))
const lesson = computed(() => playable(catalog, key.value))
/** The last lesson of a base course checks its skills with several questions. */
const base = computed(() =>
  key.value === rowKey(key.value) ? catalog.getLesson(String(route.params.row)) : undefined,
)
const inSession = computed(() => route.query.session === 'active')
const known = computed(() => route.query.known === 'yes')
const list = computed(() => [...(row.value?.steps ?? []), ...(row.value ? [row.value] : [])])

const stage = ref<'steps' | 'problem' | 'end'>('steps')
const start = ref(0)
const solved = ref(0)
const looking = ref(false)
const missed = ref(false)
const area = ref<HTMLElement>()
const steps = computed(() => lesson.value?.screens?.length ?? 0)
const reached = computed(() => (stage.value === 'end' ? steps.value + 1 : solved.value))
watch(
  () => route.fullPath,
  () => {
    if (route.name !== 'play') return
    stage.value = known.value || !steps.value ? 'problem' : 'steps'
    solved.value = start.value = known.value ? 0 : Math.min(place(key.value), steps.value)
    looking.value = missed.value = false
    const id = String(route.params.row)
    if (catalog.getLesson(id) && progress.isLessonUnlocked(id)) progress.touchLesson(id)
  },
  { immediate: true },
)
const first = computed(() => course.value + ':' + (row.value?.steps?.[0]?.id ?? row.value?.id))
const mayKnow = computed(
  () => stage.value === 'steps' && !solved.value && key.value === first.value && !!row.value?.steps,
)

const done = computed(() => {
  const record = solvedRows(progress.progressState.solvedUnits).get(rowKey(key.value))
  const all = progress.isUnitSolved(rowKey(key.value))
  return new Set(list.value.filter((item) => all || record?.steps.has(item.id)).map((x) => x.id))
})
const home = computed(() =>
  inSession.value
    ? { name: 'learn' }
    : base.value || catalog.getCourse(course.value)
      ? { name: 'course', params: { courseId: course.value } }
      : { name: 'module', params: { id: course.value } },
)

function reach(step: number) {
  solved.value = step
  keepPlace(key.value, step)
}
async function show(next: typeof stage.value) {
  stage.value = next
  looking.value = false
  await nextTick()
  area.value?.focus({ preventScroll: true })
  window.scrollTo({ top: 0 })
}
function finish(assisted: boolean) {
  if (stage.value === 'end') return
  keepPlace(key.value, 0)
  if (!base.value && lesson.value) progress.solveUnit(course.value, lesson.value.id, assisted)
  void show('end')
}
function answered(correct: boolean) {
  missed.value = !correct
}
/** After a miss the topic starts with its first small step. */
function afterKnown() {
  if (missed.value) void router.replace(playRoute(first.value, inSession.value))
  else finish(false)
}

let leaving = false
async function goOn() {
  if (leaving) return
  leaving = true
  try {
    if (inSession.value) {
      session.complete()
      await router.replace({ name: 'learn', query: { session: 'active' } })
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
    <header>
      <RouterLink class="close" :to="home" :aria-label="t('Close')">
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15" /></svg>
      </RouterLink>
      <progress :value="reached" :max="steps + 1" :aria-label="t('Steps of this lesson')" />
    </header>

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
        <p v-if="row !== lesson && lesson.title !== row.title" class="eyebrow">{{ row.title }}</p>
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
        <LessonCheck v-if="base" :lesson="base" @next="finish(false)" />
        <CourseExercise
          v-else-if="known"
          :unit="lesson"
          active
          review
          :miss="t('Not quite. We go through this topic step by step.')"
          @reviewed="answered"
          @next="afterKnown"
        />
        <CourseExercise v-else :unit="lesson" active @solved="finish" />
        <RouterLink v-if="known" class="quiet" :to="playRoute(first, inSession)" replace>
          {{ t('Start with the first step') }}
        </RouterLink>
      </section>

      <section v-if="stage === 'end'" class="end">
        <svg class="tick" viewBox="0 0 80 80" aria-hidden="true">
          <circle cx="40" cy="40" r="34" />
          <path d="m25 41 11 11 20-23" />
        </svg>
        <p class="eyebrow">{{ t('Now you can') }}</p>
        <h1><StudyText :text="lesson.can ?? lesson.title" /></h1>
        <template v-if="list.length > 1">
          <ol class="path" aria-hidden="true">
            <li v-for="item in list" :key="item.id" :class="{ done: done.has(item.id) }" />
          </ol>
          <p class="muted">
            {{ row.title }} ·
            {{ t('{done} of {total} lessons', { done: done.size, total: list.length }) }}
          </p>
        </template>
        <button type="button" class="ui-button primary go" @click="goOn">
          {{ t('Continue') }}
        </button>
        <RouterLink v-if="!inSession" class="quiet" :to="home">{{
          t('Back to the course')
        }}</RouterLink>
      </section>

      <RouterLink
        v-if="mayKnow"
        class="quiet"
        :to="{
          ...playRoute(rowKey(key), inSession),
          query: { ...playRoute(rowKey(key), inSession).query, known: 'yes' },
        }"
        replace
      >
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
header {
  position: sticky;
  top: 0;
  z-index: 5;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: calc(10px + env(safe-area-inset-top)) 0 10px;
  background: var(--color-background);
}
.close {
  flex: none;
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  margin-left: -10px;
  border-radius: 50%;
  color: var(--color-text-soft);
}
.close:hover {
  background: var(--color-surface-strong);
}
.close svg {
  width: 22px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2.2;
  stroke-linecap: round;
}
progress {
  flex: 1;
  height: 12px;
  appearance: none;
  border: 0;
  border-radius: 99px;
  overflow: hidden;
  background: var(--color-surface-strong);
}
progress::-webkit-progress-bar {
  background: var(--color-surface-strong);
}
progress::-webkit-progress-value {
  border-radius: 99px;
  background: var(--color-accent);
  transition: inline-size 0.35s ease-out;
}
progress::-moz-progress-bar {
  border-radius: 99px;
  background: var(--color-accent);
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
