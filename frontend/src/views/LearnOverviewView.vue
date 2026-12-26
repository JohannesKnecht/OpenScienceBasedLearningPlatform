<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import JourneyArt from '../components/JourneyArt.vue'
import NeededFor from '../components/NeededFor.vue'
import StudyText from '../components/StudyText.vue'
import { canOf } from '../lib/abilities'
import { t } from '../lib/language'
import { place } from '../lib/place'
import { courseOf, isFinished, titleOfCourse } from '../lib/goals'
import { canFindPlace, daysToQuestion, textsOf } from '../lib/round'
import { lessonMinutes } from '../lib/screens'
import { knownRoute, lessonsLearned, rowKey, solvedInRow, solvedRows } from '../lib/smallLessons'
import { useLearningWorkspace } from '../lib/workspace'

/** The first page answers one question: what comes now? */
const workspace = useLearningWorkspace()
const { catalog, content, progress, rounds, progressDescription, allowReset } = workspace
const router = useRouter()
const hasBackup = router.hasRoute('backup')

/** A phone keeps this page open over night. In the morning it has to show the new day. */
const now = ref(Date.now())
function look() {
  now.value = Date.now()
}
let clock = 0
onMounted(() => {
  clock = window.setInterval(look, 60_000)
  window.addEventListener('pageshow', look)
  document.addEventListener('visibilitychange', look)
})
onUnmounted(() => {
  window.clearInterval(clock)
  window.removeEventListener('pageshow', look)
  document.removeEventListener('visibilitychange', look)
})

const ahead = computed(() => {
  void content?.state.loaded // The titles arrive with the texts of the course.
  return rounds.ahead(now.value)
})
watch(
  () => ahead.value.lesson,
  (key) => key && content?.warm(textsOf(key)),
  { immediate: true },
)
const nameOf = (id: string) => titleOfCourse(workspace, id) ?? ''
const next = computed(() => {
  const { lesson, questions, title, again } = ahead.value
  const minutes = (all: number) => Math.max(2, Math.ceil(all + questions / 2))
  if (!lesson) return questions ? { title, topic: t('Practice'), minutes: minutes(0) } : undefined
  const course = nameOf(courseOf(lesson))
  const row = catalog.getRow(rowKey(lesson))
  // Without its texts nobody knows how long an older lesson is. A case study has no row at all.
  if (!row?.size)
    return {
      title,
      topic: course,
      minutes:
        row && 'estimatedMinutes' in row
          ? minutes(row.estimatedMinutes)
          : row && title
            ? minutes(lessonMinutes(row))
            : undefined,
    }
  const solved = solvedRows(progress.progressState.solvedUnits).get(rowKey(lesson))
  return {
    title,
    topic: again ? t('Once more from the start') : row.title === title ? course : row.title,
    minutes: minutes(5),
    left: row.size - solvedInRow(row, solved),
    can: again ? undefined : canOf(row),
  }
})
/** The learner has finished a round today. */
const finished = computed(() => !!rounds.current(now.value) && !rounds.step(now.value))
const begun = computed(() => {
  const step = rounds.step(now.value)
  return !!step && (!!rounds.current(now.value)!.done || place(step.key) > 0)
})
const learned = computed(() => lessonsLearned(progress.progressState))
const fresh = computed(
  () => !learned.value && !Object.keys(progress.progressState.ideas ?? {}).length,
)

/** Somebody who has chosen nothing gets another subject only after the present one is finished. */
const change = computed(() => {
  const { lesson, needed, again } = ahead.value
  const [present] = progress.progressState.homes?.slice(-1) ?? []
  if (!lesson || again || !present || progress.hasExplicitSelection.value) return undefined
  if (!isFinished(workspace, present.course)) return undefined
  return { before: nameOf(present.course), title: nameOf(needed ?? courseOf(lesson)) }
})
/** The learner may know a part of the course, or what a detour teaches. */
const mayFind = computed(() => {
  const { lesson } = ahead.value
  return !!lesson && !finished.value && canFindPlace(workspace, lesson)
})
const mayKnow = computed(() => {
  const { lesson, needed } = ahead.value
  return !!lesson && !!needed && !!knownRoute(catalog, lesson)
})

const wait = computed(() => daysToQuestion(workspace, now.value))

async function start(known?: string) {
  rounds.begin()
  await router.push({ name: 'round', query: { known } })
}

const confirmReset = ref(false)
function reset() {
  progress.resetProgress()
  confirmReset.value = false
}
</script>

<template>
  <div class="today">
    <!-- An advanced course that somebody has chosen does not begin at zero, and neither does a later start. -->
    <p v-if="fresh && !progress.hasExplicitSelection.value" class="promise">
      {{ t('Learn a few minutes a day, from zero. You need no knowledge from school.') }}
    </p>
    <article class="hero start">
      <JourneyArt class="journey" />
      <template v-if="finished && next">
        <p class="eyebrow">{{ t('Done for today') }}</p>
        <h1>{{ t('See you tomorrow.') }}</h1>
        <p v-if="learned">
          {{
            learned === 1
              ? t('You have learned your first lesson.')
              : t('You have learned {n} lessons.', { n: learned })
          }}
          {{ wait === 1 ? t('Tomorrow we see what stuck.') : '' }}
        </p>
        <p v-if="next.title">{{ t('Next:') }} <StudyText :text="next.title" /></p>
      </template>
      <template v-else-if="next && ahead.back">
        <p class="eyebrow">{{ t('Good to see you again') }}</p>
        <h1>{{ t('Nothing is lost.') }}</h1>
        <p>{{ t('We start with a few questions.') }}</p>
        <p v-if="next.minutes">{{ t('About {n} minutes', { n: next.minutes }) }}</p>
      </template>
      <template v-else-if="next">
        <p class="eyebrow">{{ next.topic }}</p>
        <h1><StudyText :text="next.title || t('Next lesson')" /></h1>
        <p v-if="ahead.again">{{ t('The last questions about it were hard.') }}</p>
        <p v-if="next.minutes">{{ t('About {n} minutes', { n: next.minutes }) }}</p>
      </template>
      <template v-else>
        <h1>
          {{
            progress.hasExplicitSelection.value
              ? t('You have finished the courses in your plan.')
              : t('You have finished every lesson.')
          }}
        </h1>
        <p v-if="wait">
          {{
            wait === 1
              ? t('The next question comes tomorrow.')
              : t('The next question comes in {n} days.', { n: wait })
          }}
        </p>
        <RouterLink
          v-if="progress.hasExplicitSelection.value"
          class="ui-button primary"
          to="/courses"
          >{{ t('Choose another subject') }}</RouterLink
        >
      </template>
      <button
        v-if="next"
        type="button"
        class="ui-button"
        :class="{ primary: !finished }"
        @click="start()"
      >
        {{
          finished
            ? ahead.lesson
              ? t('One more lesson')
              : t('A few more questions')
            : begun
              ? t('Go on')
              : t('Start')
        }}
      </button>
      <!-- Once a lesson is complete, the tabs give direct access to the catalog. -->
      <RouterLink v-if="next && !learned" class="ui-button course-choice" to="/courses">
        <svg
          aria-hidden="true"
          width="21"
          height="21"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linejoin="round"
        >
          <path d="M12 6C9 4 5 4 2 5v14c3-1 7-1 10 1 3-2 7-2 10-1V5c-3-1-7-1-10 1v14" />
        </svg>
        {{ t('Choose a course') }}
      </RouterLink>
    </article>
    <p v-if="change" class="goal">
      {{ t('You have finished “{before}”. Now comes “{title}”.', change) }}
    </p>
    <div v-if="(ahead.needed || mayFind) && !ahead.back" class="goal">
      <NeededFor :course="ahead.needed" />
      <RouterLink
        v-if="mayFind"
        class="text-action"
        :to="{ name: 'find', params: { course: courseOf(ahead.lesson!) } }"
        >{{ t('I know some of this') }}</RouterLink
      >
      <button
        v-else-if="mayKnow"
        type="button"
        class="text-action"
        @click="start(courseOf(ahead.lesson!))"
      >
        {{ t('I know this topic already') }}
      </button>
    </div>
    <p v-if="!finished && next?.can && !ahead.back" class="goal">
      {{
        next.left === 1
          ? t('After this lesson you can:')
          : t('{n} more lessons until you can:', { n: next.left ?? 0 })
      }}
      <strong><StudyText :text="next.can" /></strong>
    </p>
    <RouterLink v-if="fresh && hasBackup" class="others" to="/backup">{{
      t('I was here before')
    }}</RouterLink>

    <details v-if="allowReset" class="settings">
      <summary>{{ t('Progress settings') }}</summary>
      <p v-if="progressDescription" class="muted">{{ progressDescription }}</p>
      <button v-if="!confirmReset" class="text-action" type="button" @click="confirmReset = true">
        {{ t('Reset lesson progress…') }}
      </button>
      <div v-else role="group" :aria-label="t('Confirm reset')">
        <p>{{ t('Delete the lesson progress in this workspace?') }}</p>
        <button type="button" class="ui-button" @click="confirmReset = false">
          {{ t('Cancel') }}
        </button>
        <button type="button" class="ui-button" @click="reset">{{ t('Delete progress') }}</button>
      </div>
    </details>
  </div>
</template>

<style scoped>
.today {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 18px;
  max-width: 40rem;
  margin: 0 auto;
}
.start {
  position: relative;
  display: grid;
  justify-items: start;
  gap: 10px;
  padding: clamp(20px, 5vw, 34px);
  border-radius: var(--radius-card);
  color: #daebdf;
  background: linear-gradient(115deg, #0d4036, #195948);
  overflow-wrap: anywhere;
}
.journey {
  width: min(48%, 200px);
  margin-bottom: 6px;
}
.start .eyebrow {
  color: #c4e7cf;
}
.start h1 {
  color: white;
  font-size: clamp(24px, 5.4vw, 32px);
  line-height: 1.22;
}
.start p {
  margin: 0;
}
.start .ui-button {
  width: 100%;
  min-height: 54px;
  margin-top: 12px;
  font-size: 17px;
}
.start .course-choice {
  margin-top: 4px;
  gap: 9px;
  color: white;
  border: 1px solid #a6d6c3;
  background: transparent;
  font-weight: 700;
}
.start .course-choice:hover {
  background: #ffffff19;
}
.start .course-choice:focus-visible {
  outline: 3px solid white;
  outline-offset: 3px;
}
.start .primary {
  border: 0;
  color: #183c33;
  background: #c9f693;
  box-shadow: 0 3px 0 #91c768;
  font-weight: 800;
}
.start .primary:hover {
  background: white;
}
.goal {
  margin: 0;
  color: var(--color-text-soft);
}
.goal strong {
  color: var(--color-heading);
}
.text-action {
  display: block;
  min-height: 44px;
  padding: 6px 0;
  border: 0;
  background: none;
  color: var(--color-accent);
  font: inherit;
  text-align: left;
  text-decoration: underline;
  text-underline-offset: 3px;
}
.others {
  justify-self: center;
  padding: 10px 14px;
  color: var(--color-text-muted);
  font-size: 14px;
}
.settings {
  color: var(--color-text-soft);
}
</style>
