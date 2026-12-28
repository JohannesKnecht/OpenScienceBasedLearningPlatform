<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import AiNote from '../components/AiNote.vue'
import CourseGallery from '../components/CourseGallery.vue'
import JourneyArt from '../components/JourneyArt.vue'
import NeededFor from '../components/NeededFor.vue'
import StudyText from '../components/StudyText.vue'
import { canOf } from '../lib/abilities'
import { t } from '../lib/language'
import { useLearningClock } from '../lib/useLearningClock'
import LearningSummary from '../components/LearningSummary.vue'
import { place } from '../lib/place'
import { courseOf, isFinished, titleOfCourse } from '../lib/goals'
import { canFindPlace, daysToQuestion } from '../lib/round'
import { lessonMinutes } from '../lib/screens'
import { knownRoute, rowKey, solvedInRow, solvedRows } from '../lib/smallLessons'
import { useLearningWorkspace } from '../lib/workspace'

const workspace = useLearningWorkspace()
const { catalog, content, progress, rounds, session, lessonCount: learned } = workspace
const router = useRouter()
const hasBackup = router.hasRoute('backup')

const empty = !catalog.allCourses.length && !catalog.curriculum.degreeModules?.length
const now = useLearningClock()

const ahead = computed(() => {
  void content?.state.loaded // The titles arrive with the texts of the course.
  return rounds.ahead(now.value)
})
const nameOf = (id: string) => titleOfCourse(workspace, id) ?? ''
const next = computed(() => {
  const { lesson, questions, title, again } = ahead.value
  const minutes = (all: number) => Math.max(2, Math.ceil(all + ahead.value.minutes))
  if (!lesson) return questions ? { title, topic: t('Practice'), minutes: minutes(0) } : undefined
  const course = nameOf(courseOf(lesson))
  const row = catalog.getRow(rowKey(lesson))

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

  const isLast = solvedInRow(row, solved) + 1 === row.size
  const name = row.steps || isLast ? title : ''
  return {
    title: name,
    topic: again ? t('Once more from the start') : row.title === name ? course : row.title,
    minutes: minutes('estimatedMinutes' in row ? row.estimatedMinutes : 5),
    left: row.size - solvedInRow(row, solved),
    can: again ? undefined : canOf(row),
  }
})

const finished = computed(() => !!rounds.current(now.value) && !rounds.step(now.value))
const begun = computed(() => {
  if (!session.active) return false
  const step = rounds.step(now.value)
  return !!step && (!!rounds.current(now.value)!.done || place(step.key) > 0)
})
const fresh = computed(
  () => !learned.value && !Object.keys(progress.progressState.ideas ?? {}).length,
)

const fromZero = computed(() => fresh.value && !progress.hasExplicitSelection.value)

const change = computed(() => {
  const { lesson, needed, again } = ahead.value
  const [present] = progress.progressState.homes?.slice(-1) ?? []
  if (!lesson || again || !present || progress.hasExplicitSelection.value) return undefined
  const before = nameOf(present.course)
  if (!before || !isFinished(workspace, present.course)) return undefined
  return { before, title: nameOf(needed ?? courseOf(lesson)) }
})

const mayFind = computed(() => {
  if (content) return false
  const { lesson } = ahead.value
  return !!lesson && !finished.value && canFindPlace(workspace, lesson)
})
const mayKnow = computed(() => {
  const { lesson, needed } = ahead.value
  return !!lesson && !!needed && !!knownRoute(catalog, lesson)
})

const wait = computed(() => daysToQuestion(workspace, now.value))

async function start(known?: string) {
  const suggested = ahead.value.lesson
  session.begin()
  // A restored plan may point to a different course. Show the restored plan before starting.
  if (suggested !== ahead.value.lesson || !next.value) return
  rounds.begin()
  await router.push({ name: 'round', query: { known } })
}

</script>

<template>
  <div class="today">
    <article class="hero start">
      <div class="landscape"><JourneyArt /></div>
      <div class="lesson">
        <template v-if="empty">
          <p class="eyebrow">{{ t('Your learning space') }}</p>
          <h1>Open Science Based Learning Platform</h1>
          <p class="promise" role="status">
            {{ content?.state.unavailable
              ? t('The course list could not be loaded.')
              : t('No courses are available right now.') }}
            {{ t('Explore the study methods, view your stats or save a backup.') }}
          </p>
        </template>
        <template v-else-if="!next && content && progress.hasExplicitSelection.value && !progress.targetLessons.value.some(lesson => lesson.metadata.status !== 'unpublished')">
          <h1>{{ t('Your plan contains outlines only.') }}</h1>
          <p>{{ t('Choose a course with available lessons.') }}</p>
        </template>
        <template v-else-if="!next && content">
          <p class="eyebrow">{{ t('Done for today') }}</p>
          <h1>{{ t('You’re caught up.') }}</h1>
          <p>{{ t('You’ve reached the last available lesson in your plan. Explore other courses or revisit a lesson.') }}</p>
          <p v-if="wait === 1">{{ t('The next question comes tomorrow.') }}</p>
          <p v-else-if="wait">{{ t('The next question comes in {n} days.', { n: wait }) }}</p>
        </template>
        <template v-else-if="finished && next && !(content && ahead.lesson)">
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
        </template>
        <p v-if="!finished && next?.minutes" class="duration">
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v5l3 2" /></svg
          >{{ t('About {n} minutes', { n: next.minutes }) }}
        </p>
        <p v-if="!empty && fromZero && next" class="promise">
          {{ content
            ? t('Read any lesson. The knowledge graph shows where you can start.')
            : t('Choose any available lesson and learn at your own pace.') }}
          <span v-if="!session.active">{{ t('This browser saves your progress as you learn.') }}</span>
        </p>

        <!-- Before the button, so that everybody can know it before the first lesson. -->
        <AiNote v-if="!empty" />
        <div class="actions">
          <button v-if="next" type="button" class="ui-button" :class="{ primary: !finished || (content && ahead.lesson) }" @click="start()">
            {{
              finished && !(content && ahead.lesson)
                ? ahead.lesson
                  ? t('One more lesson')
                  : t('A few more questions')
                : begun
                  ? t('Go on')
                  : t('Start')
            }}
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 12h16m-7-7 7 7-7 7" /></svg>
          </button>

          <button v-if="content?.state.unavailable" type="button" class="ui-button primary" @click="content.retry()">{{ t('Try again') }}</button>
          <RouterLink v-if="empty && !content?.state.unavailable" class="ui-button primary method" to="/how">
            {{ t('How you learn here') }}
          </RouterLink>
          <RouterLink class="ui-button course-choice" :class="{ primary: !next && !empty && !content?.state.unavailable }" to="/courses">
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
      <RouterLink v-if="!empty || content?.state.unavailable" class="text-action method" to="/how">
        {{ t('How you learn here') }} <span aria-hidden="true">→</span>
      </RouterLink>
      <RouterLink v-if="content" class="text-action" to="/placement" data-placement-link>
        {{ t('Placement test') }} <span aria-hidden="true">→</span>
      </RouterLink>
      <RouterLink v-if="empty && hasBackup" class="others" to="/backup">
        {{ t('Save a backup') }}
      </RouterLink>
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

      <p v-if="!finished && next?.can && !ahead.back && !fromZero" class="goal can">
        {{
          next.left === 1
            ? t('After this lesson you can:')
            : t('{n} more lessons until you can:', { n: next.left ?? 0 })
        }}
        <strong><StudyText :text="next.can" /></strong>
      </p>
      <RouterLink v-if="session.active && fresh && hasBackup && !empty" class="others" to="/backup"
        ><svg aria-hidden="true" viewBox="0 0 24 24">
          <path d="M4 10a8 8 0 1 1 1.8 7M4 4v6h6m2-3v5l3 2" /></svg
        >{{ t('I was here before') }}</RouterLink
      >
    </div>
    <CourseGallery />
    <LearningSummary :now="now" :lessons="learned" />
  </div>
</template>

<style scoped>
.today {
  max-width: 60rem;
  margin: clamp(-12px, 5vh - 48px, 24px) auto 0;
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
  gap: 11px;
  padding: clamp(26px, 2.7vw, 38px) 0 clamp(26px, 2.7vw, 38px) clamp(34px, 4vw, 52px);
  width: 52%;
  min-height: 330px;
}
.start .eyebrow {
  color: #c4eea4;
  font-size: 12px;
  font-weight: 780;
  letter-spacing: 0.12em;
  max-width: 95%;
}
.start h1 {
  font-size: clamp(34px, 3.6vw, 44px);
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
.promise span {
  display: block;
}
.actions {
  display: flex;
  gap: 12px;
  align-items: stretch;
  flex-wrap: wrap;
  margin-top: 9px;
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
.start .ai-note {
  margin: -8px 0;
  color: #d3e6df;
}
.start .ai-note:focus-visible {
  outline-color: white;
}
.extras {
  margin: 9px 0 17px;
  display: flex;
  align-items: center;
  gap: 4px 26px;
  flex-wrap: wrap;
  color: var(--color-text-soft);
}
/* The line about the lesson stands right below it, and both links share the next line. */
.can {
  order: -1;
  flex-basis: 100%;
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
    height: clamp(96px, 29vw, 200px);
    mask-image: linear-gradient(to bottom, black 76%, transparent 100%);
  }
  /* The low strip shows the sun, and the mask cuts off the shore below it. */
  .landscape svg {
    height: calc(100% + 9vw);
  }
  .lesson {
    padding: 2px clamp(16px, 4.6vw, 28px) clamp(17px, 4.6vw, 25px);
    min-height: auto;
    width: 100%;
    gap: 7px;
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
    gap: 10px;
    margin-top: 6px;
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
    margin: 6px 0 9px;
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
