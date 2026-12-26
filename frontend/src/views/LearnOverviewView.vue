<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import JourneyArt from '../components/JourneyArt.vue'
import NeededFor from '../components/NeededFor.vue'
import StudyText from '../components/StudyText.vue'
import { canOf } from '../lib/abilities'
import { t } from '../lib/language'
import { useLearningClock } from '../lib/useLearningClock'
import LearningSummary from '../components/LearningSummary.vue'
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

const now = useLearningClock()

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
    <article class="hero start">
      <div class="landscape"><JourneyArt /></div>
      <div class="lesson">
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
        </template>
        <template v-else-if="next">
          <p class="eyebrow">{{ next.topic }}</p>
          <h1><StudyText :text="next.title || t('Next lesson')" /></h1>
          <p v-if="ahead.again">{{ t('The last questions about it were hard.') }}</p>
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
        <p v-if="!finished && next?.minutes" class="duration">
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v5l3 2" /></svg
          >{{ t('About {n} minutes', { n: next.minutes }) }}
        </p>
        <!-- An advanced course that somebody has chosen does not begin at zero, and neither does a later start. -->
        <p v-if="fresh && !progress.hasExplicitSelection.value" class="promise">
          {{ t('Learn a few minutes a day, from zero. You need no knowledge from school.') }}
        </p>

        <div v-if="next" class="actions">
          <button type="button" class="ui-button" :class="{ primary: !finished }" @click="start()">
            {{
              finished
                ? ahead.lesson
                  ? t('One more lesson')
                  : t('A few more questions')
                : begun
                  ? t('Go on')
                  : t('Start')
            }}
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 12h16m-7-7 7 7-7 7" /></svg>
          </button>
          <!-- Once a lesson is complete, the tabs give direct access to the catalog. -->
          <RouterLink v-if="!learned" class="ui-button course-choice" to="/courses">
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
        </div>
      </div>
    </article>
    <div class="extras">
      <p v-if="change" class="goal">
        {{ t('You have finished “{before}”. Now comes “{title}”.', change) }}
      </p>
      <div v-if="(ahead.needed || mayFind) && !ahead.back" class="goal">
        <NeededFor :course="ahead.needed" />
        <RouterLink
          v-if="mayFind"
          class="text-action"
          :to="{ name: 'find', params: { course: courseOf(ahead.lesson!) } }"
          ><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 5 13 12 4 19zm14 0v14" /></svg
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
      <RouterLink v-if="fresh && hasBackup" class="others" to="/backup"
        ><svg aria-hidden="true" viewBox="0 0 24 24">
          <path d="M4 10a8 8 0 1 1 1.8 7M4 4v6h6m2-3v5l3 2" /></svg
        >{{ t('I was here before') }}</RouterLink
      >
    </div>
    <LearningSummary :now="now" :lessons="learned" />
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
  max-width: 60rem;
  margin: clamp(0px, 2.5vh, 30px) auto 0;
  overflow-wrap: anywhere;
}
.start {
  background: #0b3933;
  color: #e2efe9;
  border-radius: 28px;
  position: relative;
  isolation: isolate;
  overflow: hidden;
  box-shadow: 0 8px 22px #143f3320;
}
.landscape {
  position: absolute;
  inset: 0 0 0 35%;
  z-index: -1;
  mask-image: linear-gradient(to right, transparent 3%, #0003 24%, black 57%);
}
.landscape svg {
  display: block;
  width: 100%;
  height: 100%;
}
.lesson {
  display: grid;
  align-content: center;
  justify-items: start;
  gap: 14px;
  padding: clamp(34px, 4vw, 52px);
  padding-right: 0;
  width: 52%;
  min-height: clamp(335px, 36vw, 380px);
}
.start .eyebrow {
  color: #c4eea4;
  font-size: 12px;
  font-weight: 780;
  letter-spacing: 0.12em;
  max-width: 95%;
}
.start h1 {
  font-size: clamp(36px, 4vw, 48px);
  letter-spacing: -0.05em;
  line-height: 1.12;
  font-weight: 780;
  color: white;
  text-wrap: balance;
  max-width: 100%;
}
.duration,
.text-action,
.others {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.duration {
  color: #e5f3ed;
  font-weight: 600;
  font-size: 14px;
}
.lesson svg,
.extras a svg {
  width: 19px;
  height: 19px;
  flex: none;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.9;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.promise {
  max-width: 34ch;
  line-height: 1.55;
  color: #d3e6df;
}
.actions {
  display: flex;
  gap: 12px;
  align-items: stretch;
  flex-wrap: wrap;
  margin-top: 12px;
  max-width: 100%;
}
.start .ui-button {
  padding: 14px clamp(16px, 2.1vw, 27px);
  min-height: 54px;
  font-weight: 730;
  font-size: 16px;
  line-height: 1.35;
  border-radius: 15px;
}
.start .course-choice {
  gap: 9px;
  color: white;
  border: 1px solid #90baae;
  background: #0b3933aa;
}
.start .course-choice:hover {
  background: #286057;
}
.start .ui-button:focus-visible {
  outline: 3px solid white;
  outline-offset: 3px;
}
.start .primary {
  min-width: 10rem;
  border: 0;
  color: #163d30;
  background: #cbf89a;
  box-shadow: 0 3px 0 #91c768;
  font-weight: 800;
}
.start .primary svg {
  width: 22px;
  height: 22px;
}
.start .primary:hover {
  background: white;
}
.start .primary:active {
  transform: translateY(2px);
  box-shadow: none;
}
.extras {
  margin: 12px 0 24px;
  display: flex;
  align-items: center;
  gap: 4px 26px;
  flex-wrap: wrap;
  color: var(--color-text-soft);
}
.goal strong {
  color: var(--color-heading);
}
.text-action,
.others {
  min-height: 44px;
  padding: 5px 0;
  border: 0;
  background: none;
  color: var(--color-accent);
  text-align: left;
  text-decoration: none;
  font-weight: 650;
  font-size: 14px;
}
.text-action:hover,
.others:hover {
  text-decoration: underline;
}
.others {
  margin-left: auto;
  color: var(--color-text-soft);
}
.settings {
  margin-top: 24px;
  color: var(--color-text-soft);
}
@media (max-width: 925px) {
  .start .primary {
    min-width: 8rem;
  }
  .lesson {
    width: 52%;
    padding-left: 30px;
  }
  .start .ui-button {
    padding-inline: 16px;
  }
}
@media (max-width: 760px) {
  .today {
    max-width: 34rem;
    margin-top: 0;
  }
  .start {
    border-radius: 22px;
  }
  .landscape {
    position: relative;
    inset: auto;
    height: clamp(130px, 41vw, 212px);
    mask-image: linear-gradient(to bottom, black 76%, transparent 100%);
  }
  .lesson {
    padding: 6px clamp(18px, 5vw, 28px) 25px;
    min-height: auto;
    width: 100%;
    gap: 9px;
  }
  .start h1 {
    font-size: clamp(26px, 6.9vw, 38px);
  }
  .start .eyebrow {
    font-size: 10.5px;
    letter-spacing: 0.095em;
  }
  .promise {
    font-size: 14px;
    max-width: none;
  }
  .actions {
    margin-top: 8px;
    width: 100%;
  }
  .start .ui-button {
    padding: 12px;
    min-height: 50px;
  }
  .actions .ui-button {
    flex: 1 1 auto;
  }
  .start .primary {
    min-width: 7rem;
  }
  .extras {
    margin: 8px 0 15px;
    gap: 0 12px;
  }
  .extras a {
    font-size: 13px;
    gap: 6px;
  }
  .extras a svg {
    width: 16px;
    height: 16px;
  }
}
@media (max-width: 440px) {
  .actions {
    flex-direction: column;
  }
  .extras {
    justify-content: space-around;
  }
  .extras a {
    font-size: 13px;
  }
  .others {
    margin-left: 0;
  }
}
</style>
