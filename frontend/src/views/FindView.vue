<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, shallowRef, type Component } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import CourseExercise from '../components/CourseExercise.vue'
import EnglishNote from '../components/EnglishNote.vue'
import FocusBar from '../components/FocusBar.vue'
import InlineReview from '../components/InlineReview.vue'
import NewToMe from '../components/NewToMe.vue'
import StudyText from '../components/StudyText.vue'
import type { Assessment, CourseProblem } from '../content/model'
import { t } from '../lib/language'
import { rules, search, type Try } from '../lib/placement'
import { courseOf, neededFor } from '../lib/goals'
import { problemsOf, startAfter, textsOf, topicsAhead } from '../lib/round'
import { useLearningWorkspace } from '../lib/workspace'

/**
 * Somebody who knows a part of a course finds the topic where the new things begin. A few problems show the app where to
 * look, and the learner decides. Nothing is stored before that, so a reload starts the search again.
 */
const workspace = useLearningWorkspace()
const { catalog, content, progress, rounds } = workspace
const route = useRoute()
const router = useRouter()

const course = String(route.params.course)
const titleOf = (id: string) =>
  (catalog.getCourse(id) ?? catalog.curriculum.degreeModules?.find((row) => row.id === id))
    ?.title ?? ''
const topics = topicsAhead(workspace, course)
if (topics.length < 2) void router.replace({ name: 'learn' })

const tries = ref<Try[]>([])
const asked = shallowRef<{ topic: number; luck: number; part: Component; props: object }>()
const right = ref<boolean>()
const found = ref<number>()
const place = ref(0)
const area = ref<HTMLElement>()
let gone = false
onUnmounted(() => {
  gone = true
})

/** How often somebody finds the answer who knows nothing about the topic. */
const guess = (choices?: readonly unknown[]) => (choices ? 1 / choices.length : 0.07)
function ofProblem(problem: CourseProblem) {
  // One try counts, and a miss shows no solution. The learner takes the topic later or has another problem about it.
  const props = { unit: problem, active: true, review: true, miss: t('We will get to this.') }
  return { part: CourseExercise, props, luck: guess(problem.choices) }
}
function ofCheck(assessment: Assessment) {
  const lucks = assessment.items.map((item) => guess('options' in item ? item.options : undefined))
  return {
    part: InlineReview,
    props: { assessment, trial: true },
    luck: lucks.reduce((a, b) => a * b, 1),
  }
}

async function go() {
  if (asked.value)
    tries.value.push({ topic: asked.value.topic, luck: asked.value.luck, right: !!right.value })
  // On a slow connection the old problem must not come back, and a second tap is no second answer.
  asked.value = undefined
  const next = search(topics.length, tries.value)
  if ('place' in next) {
    await loadTexts(next.place)
    place.value = found.value = next.place
  } else {
    const key = topics[next.ask]!
    await content?.load(textsOf(key))
    // The learner may have left while a slow connection was loading.
    if (gone) return
    const [question] = problemsOf(workspace, key).flatMap((row) => {
      if (row.kind === 'problem') return ofProblem(row.problem)
      return row.kind === 'check' ? ofCheck(row.assessment) : []
    })
    right.value = undefined
    asked.value = question && { topic: next.ask, ...question }
  }
  await nextTick()
  area.value?.focus({ preventScroll: true })
  window.scrollTo({ top: 0 })
}
if (topics.length > 1) void go()

const start = computed(() => startAfter(workspace, topics, place.value))
const topic = computed(() => {
  const row = start.value.key ? catalog.getRow(start.value.key) : undefined
  return row && { title: row.title ?? '', can: row.can }
})
/** The learner knows enough of this course until the one that needs it has gone on. */
const enough = computed(() => !!start.value.key && courseOf(start.value.key) !== course)
/** One of the solved problems was about a later topic. */
const ahead = computed(() => tries.value.some((one) => one.right && one.topic >= place.value))
/** What the app takes as known, and what other subjects have to teach first. */
const notes = computed(() => {
  const { detour, known } = start.value
  const own = known.filter((key) => courseOf(key) === course).length
  const others = known.filter((key) => courseOf(key) !== course)
  const [also = '', ...more] = [...new Set(others.map(courseOf))].map(titleOf)
  const [before = ''] = detour.map(courseOf)
  const first = detour.filter((key) => courseOf(key) === before).length
  return [
    own > 1 && t('We take {n} topics as known and check one of them now and then.', { n: own }),
    own === 1 && t('We take one topic as known and ask you a question about it on another day.'),
    others.length === 1 && t('We also take one topic from “{title}” as known.', { title: also }),
    others.length > 1 &&
      (more.length
        ? t('We also take {n} topics from other subjects as known.', { n: others.length })
        : t('We also take {n} topics from “{title}” as known.', {
            n: others.length,
            title: also,
          })),
    first === 1 && t('First comes one topic from “{title}”.', { title: titleOf(before) }),
    first > 1 && t('First come {n} topics from “{title}”.', { n: first, title: titleOf(before) }),
    // Only small lessons offer that.
    catalog.getRow(detour[0] ?? '')?.size && t('You can skip what you know.'),
  ].flatMap((text) => text || [])
})
const share = computed(() => (found.value === undefined ? tries.value.length / rules.most : 1))
/** The start after so many topics can lie in another course. The page shows it as soon as its texts are there. */
async function loadTexts(at: number) {
  await content?.load([courseOf(startAfter(workspace, topics, at).key ?? topics[0]!)])
}
const ways = computed(() => [
  { label: t('One topic earlier'), by: -1, open: place.value > 0 },
  { label: t('One topic later'), by: 1, open: !!start.value.key && !enough.value },
])
/** Move the place until the learner would start at another topic. */
async function move(by: number) {
  const { key } = start.value
  let to = place.value
  do to += by
  while (startAfter(workspace, topics, to).key === key && topics[to + by])
  await loadTexts(to)
  place.value = to
}

/** The learner starts here. The app remembers what they have solved on the way. */
async function begin() {
  const tried = new Map(tries.value.map((one) => [topics[one.topic]!, one.right]))
  const goal = neededFor(workspace, topics[0]!)
  progress.startAt(course, topics.slice(0, place.value), tried, start.value.key, goal)
  rounds.begin()
  await router.replace({ name: 'round' })
}
</script>

<template>
  <article class="find">
    <FocusBar :to="{ name: 'learn' }" :value="share" :label="t('Find your place')" />
    <section v-if="asked" :key="tries.length" ref="area" class="body" tabindex="-1">
      <EnglishNote :course="course" />
      <p v-if="!tries.length" class="welcome">
        {{
          t('At most {n} problems. The first one is easy, then we jump ahead.', { n: rules.most }) +
          ' ' +
          t('If something is new to you, just say so.')
        }}
      </p>
      <component :is="asked.part" v-bind="asked.props" @reviewed="right = $event" @next="go" />
      <NewToMe v-if="right === undefined" @click="go" />
    </section>
    <section v-else-if="found !== undefined" ref="area" class="body over" tabindex="-1">
      <template v-if="topic">
        <p v-if="enough">
          {{ t('You know enough from “{title}” for now.', { title: titleOf(course) }) }}
        </p>
        <p v-else-if="ahead">
          {{ t('You already know some of what comes. That part will be quick.') }}
        </p>
        <p v-else-if="!found && !place">
          {{ t('Good that we looked. We build it up step by step.') }}
        </p>
        <header class="start" aria-live="polite">
          <p class="eyebrow">
            {{
              enough
                ? t('We go on with “{title}”', { title: titleOf(courseOf(start.key!)) })
                : place === found
                  ? t('We would start here')
                  : t('You start here')
            }}
          </p>
          <h1><StudyText :text="topic.title" /></h1>
        </header>
        <p v-if="topic.can">
          {{ t('After this topic you can:') }} <strong><StudyText :text="topic.can" /></strong>
        </p>
      </template>
      <h1 v-else>{{ t('You know all of this already.') }}</h1>
      <p v-for="note in notes" :key="note" class="muted">{{ note }}</p>
      <!-- These buttons keep their places whatever stands above them, so a quick second tap never hits another one. -->
      <div class="ways">
        <button type="button" class="ui-button primary" @click="begin">
          {{ topic && !enough ? t('Start here') : t('Go on') }}
        </button>
        <button
          v-for="way in ways"
          :key="way.label"
          type="button"
          class="quiet"
          :aria-disabled="!way.open || undefined"
          @click="way.open && move(way.by)"
        >
          {{ way.label }}
        </button>
      </div>
    </section>
  </article>
</template>

<style scoped>
.find {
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
.quiet {
  min-height: 44px;
  padding: 10px 4px;
  border: 0;
  background: none;
  color: var(--color-accent);
  font: inherit;
  text-decoration: underline;
  text-underline-offset: 3px;
}
/* The page fills the screen under the bar of 64 pixels, so the buttons stand at its lower edge. */
.over {
  --below: calc(24px + env(safe-area-inset-bottom));
  display: flex;
  flex-direction: column;
  align-items: center;
  min-height: calc(100svh - 64px - env(safe-area-inset-top) - var(--below));
  padding: clamp(12px, 7vh, 70px) 0 0;
  text-align: center;
}
.over h1 {
  font-size: clamp(24px, 5.8vw, 31px);
  line-height: 1.25;
}
.over strong {
  color: var(--color-heading);
}
.over .ui-button {
  grid-column: 1 / -1;
  min-height: 52px;
  font-size: 16px;
}
.ways {
  position: sticky;
  bottom: var(--below);
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 11rem));
  justify-content: center;
  gap: 4px 0;
  width: 100%;
  margin-top: auto;
  padding-top: 14px;
  background: var(--color-background);
  box-shadow: 0 var(--below) var(--color-background);
}
.ways [aria-disabled] {
  color: var(--color-text-muted);
  text-decoration: none;
  cursor: default;
}
.start {
  display: grid;
  gap: 14px;
}
@media (min-width: 761px) {
  .over {
    min-height: 30rem;
  }
}
</style>
