<script setup lang="ts">
import CourseExercise from '../components/CourseExercise.vue'
import { t } from '../lib/language'
import { maxDailyLessons } from '../lib/learningEngine'
import { courseStatus } from '../lib/programCourse'
import JourneyArt from '../components/JourneyArt.vue'
import SubjectArt, { fieldArt } from '../components/SubjectArt.vue'
import RecallEvidence from '../components/RecallEvidence.vue'
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import ActivityChart from '../components/ActivityChart.vue'
import StudyLayout from '../components/StudyLayout.vue'
import AssessmentRunner from '../components/AssessmentRunner.vue'
import FlashcardPrompt from '../components/FlashcardPrompt.vue'
import InlineReview from '../components/InlineReview.vue'
import { rateFlashcard, type CardRating } from '../lib/flashcardEngine'
import { ratingLabels } from '../lib/ratingLabels'
import { playRoute, rowKey } from '../lib/smallLessons'
import { selectStudyStep, stepTexts, studyPlan, type StudyStep } from '../lib/studySession'
import { useLearningWorkspace } from '../lib/workspace'

const workspace = useLearningWorkspace()
const { catalog, deck, progress, warmupIntro, progressDescription, allowReset, session } = workspace
const route = useRoute()
const router = useRouter()
const schedule = shallowRef(deck?.persistence.load() ?? {})
const clock = ref(Date.now())
let timer: number | undefined
let unsubscribe: (() => void) | undefined
onMounted(() => {
  timer = window.setInterval(() => {
    clock.value = Date.now()
  }, 15000)
  const texts = stepTexts(workspace, selectStudyStep(workspace, schedule.value, clock.value))
  const next = today.value.nextModule?.id
  workspace.content?.warm(next ? [...texts, next] : texts)
  unsubscribe = deck?.persistence.subscribe?.(() => {
    if (!saveFailed.value) schedule.value = deck.persistence.load()
  })
})
onUnmounted(() => {
  window.clearInterval(timer)
  unsubscribe?.()
})
const today = computed(() => {
  void workspace.content?.state.loaded // Small lessons and their cards arrive with the texts of their course.
  return studyPlan(workspace, schedule.value, clock.value)
})
const nextTitle = computed(() => {
  void workspace.content?.state.loaded // The title of a lesson arrives with the texts of its course.
  const course = today.value.nextModule
  const next = course && courseStatus(course, progress.progressState).next
  return next ? (next.title ?? t('Next lesson')) : course && (course.caseTitle ?? t('Case study'))
})
const planSelection = computed(() => {
  const unrestricted = !progress.hasExplicitSelection.value
  const programs = catalog.allTracks.filter((field) => field.tags.includes('first-semester'))
  const completePrograms = programs.filter((field) => {
    const selection = progress.programSelection(field.id)
    return selection.total > 0 && (unrestricted || selection.all)
  })
  const coveredCourses = new Set(completePrograms.flatMap((field) => field.courseIds))
  const coveredModules = new Set(
    completePrograms.flatMap((field) => progress.programSelection(field.id).modules),
  )
  const courses = unrestricted
    ? catalog.allCourses
    : progress.selectedPaths.value.flatMap((path) => catalog.getCourse(path.courseId) ?? [])
  const modules = unrestricted
    ? (catalog.curriculum.degreeModules ?? [])
    : progress.selectedModules.value
  const programEntries = completePrograms.map((field) => ({
    id: field.id,
    title: field.title,
    subject: fieldArt(field),
    kind: 'program',
  }))
  const courseEntries = [
    ...courses
      .filter((course) => !coveredCourses.has(course.id))
      .map((course) => ({
        id: course.id,
        title: course.title,
        subject: course.id,
        kind: 'course',
      })),
    ...modules
      .filter((course) => !coveredModules.has(course.id))
      .map((course) => {
        const field = catalog.getTrack(course.fieldId)
        return {
          id: course.id,
          title: course.title,
          subject: field ? fieldArt(field) : course.id,
          kind: 'course',
        }
      }),
  ]
  const allSelected =
    unrestricted ||
    (catalog.allCourses.every((course) =>
      catalog
        .getOrderedCourseLessons(course.id)
        .every((lesson) => progress.isTargetLesson(lesson.id)),
    ) &&
      (catalog.curriculum.degreeModules ?? []).every((module) =>
        progress.selectedModules.value.some((selected) => selected.id === module.id),
      ))
  return {
    entries: [...programEntries, ...courseEntries],
    title: programEntries.length
      ? courseEntries.length
        ? t('Selected programs and courses')
        : t('Selected programs')
      : t('Selected courses'),
    allLabel: allSelected
      ? programEntries.length
        ? t('All study programs selected')
        : t('All courses selected')
      : '',
  }
})
const step = shallowRef<StudyStep>()
const currentHeading = ref<HTMLElement>()
const warmupChecked = ref(false)
const saveFailed = ref(false)
const confirmReset = ref(false)
let advancing = false

const warmupAssessment = computed(() => {
  const item = catalog.curriculum.warmup
  return item
    ? {
        id: 'workspace-warmup',
        type: 'lesson-check' as const,
        title: t('Warm-up'),
        description: t('Try one question before opening the lesson.'),
        skillIds: [item.skillId],
        items: [item],
        passRule: { minCorrect: 1 },
        metadata: { difficulty: 1, calculatorAllowed: false },
      }
    : null
})

async function advance() {
  if (advancing) return
  advancing = true
  try {
    if (!session.state.active && deck && !saveFailed.value) schedule.value = deck.persistence.load()
    clock.value = Date.now()
    session.start(today.value.daily.remaining)
    warmupChecked.value = false
    let next = selectStudyStep(workspace, schedule.value, clock.value)
    // The texts of a course can name an earlier small lesson or cards that the learner has not seen.
    for (let texts = ''; workspace.content;) {
      const needed = stepTexts(workspace, next)
      if (needed.join() === texts) break
      texts = needed.join()
      await workspace.content.load(needed)
      // The learner may have left while a slow connection was loading.
      if (route.name !== 'learn' || route.query.session !== 'active') return
      next = selectStudyStep(workspace, schedule.value, clock.value)
    }
    if (next.kind === 'module' || next.kind === 'lesson' || next.kind === 'small') {
      const key = today.value.key
      if (key) progress.startDailyLesson(key, clock.value, today.value.replacePinned)
    }
    const plan = today.value
    session.plan({
      lesson:
        next.kind === 'done' ? 0 : plan.nextLesson || plan.nextModule ? plan.daily.remaining : 0,
      review: plan.reviewCount,
      newCards:
        next.kind === 'lesson' || next.kind === 'module' || next.kind === 'small'
          ? plan.plannedFresh.length
          : plan.taughtFresh.length,
    })
    step.value = next
    if (next.kind === 'done') session.select(null, t('Session complete'))
    if (next.kind === 'exercise') session.select('review', t('Problem review'))
    if (next.kind === 'review') session.select('review', t('Review'))
    if (next.kind === 'card') {
      if (next.newCard) session.select('newCards', t('Daily card'))
      else session.select('review', t('Card review'))
    }
    if (next.kind === 'small') {
      session.select('lesson', t('Lesson'), 'play:' + rowKey(next.key))
      await router.replace(playRoute(next.key, true))
      return
    }
    if (next.kind === 'lesson')
      session.select('lesson', next.warmup ? t('Warm-up') : t('Lesson'), next.lesson.id)
    if (next.kind === 'module') {
      session.select(
        'lesson',
        next.module.units ? t('Course lesson') : t('Case study'),
        'module:' + next.module.id,
      )
      await router.replace({
        name: 'module',
        params: { id: next.module.id },
        query: { session: 'active' },
      })
      return
    }
    if (next.kind === 'lesson' && !next.warmup) {
      await router.replace({ name: 'lesson', params: { lessonSlug: next.lesson.id } })
      return
    }
    await nextTick()
    // Inline steps share a route, so the router cannot reset the previous step's scroll.
    currentHeading.value?.focus({ preventScroll: true })
    window.scrollTo({ top: 0 })
  } finally {
    advancing = false
  }
}

function grade(rating: CardRating) {
  const active = step.value
  if (advancing || !deck || active?.kind !== 'card') return
  clock.value = Date.now()
  const saved = deck.persistence.load()
  if (!saveFailed.value) schedule.value = saved
  if (active.newCard && schedule.value[active.card.id]) {
    void advance()
    return
  }
  schedule.value = rateFlashcard(schedule.value, active.card.id, rating, Date.now(), [active.card])
  saveFailed.value = !deck.persistence.save(schedule.value)
  if (!saveFailed.value) {
    progress.recordCardRating(clock.value)
    session.record(active.newCard ? 'newCards' : 'review')
  }

  void advance()
}

watch(
  () => [route.name, route.query.session] as const,
  ([name, phase]) => {
    if (name !== 'learn') return
    if (phase === 'active') void advance()
    else {
      step.value = undefined
      session.stop()
    }
  },
  { immediate: true },
)

function finishReview() {
  if (advancing || step.value?.kind !== 'review') return
  session.record('review')
  void advance()
}

function finishExercise() {
  if (advancing || step.value?.kind !== 'exercise') return
  session.record('review')
  void advance()
}

function changeGoal(event: Event) {
  clock.value = Date.now()
  progress.setDailyLessonGoal(Number((event.target as HTMLSelectElement).value))
}

function reset() {
  progress.resetProgress()
  confirmReset.value = false
}
</script>

<template>
  <StudyLayout
    :title="step ? t('Study session') : t('Today’s plan')"
    :class="{ studying: step }"
    subtitle=""
  >
    <section v-if="!step" class="selected-courses" :aria-label="planSelection.title">
      <div class="course-selection-heading">
        <h2>{{ planSelection.title }}</h2>
        <RouterLink to="/courses">{{ t('Manage →') }}</RouterLink>
      </div>
      <p v-if="planSelection.allLabel" class="muted">{{ planSelection.allLabel }}</p>
      <div class="course-scroll" tabindex="0" :aria-label="t('Scroll study plan')">
        <span
          v-for="entry in planSelection.entries"
          :key="entry.id"
          class="course-pill"
          :data-selection-id="entry.id"
          :data-selection-kind="entry.kind"
          :data-art="entry.subject"
        >
          <SubjectArt :subject="entry.subject" />
          <span>{{ entry.title }}</span>
        </span>
      </div>
    </section>
    <article v-if="!step" class="hero learn-start">
      <div>
        <JourneyArt class="journey" />
        <p class="eyebrow">
          {{
            today.resumeRecall
              ? t('Continue session')
              : today.nextModule
                ? today.nextModule.title
                : today.nextLesson
                  ? t('Next lesson')
                  : t('Review')
          }}
        </p>
        <h2>
          {{
            (today.resumeRecall ? t('Keep your skills fresh') : undefined) ??
            nextTitle ??
            today.nextLesson?.title ??
            (today.due.length || today.exercises.length || today.reviews.length || today.newCard
              ? t('Keep your skills fresh')
              : t('You’re caught up'))
          }}
        </h2>
        <div class="daily" :aria-label="t('Daily study plan')">
          <div v-if="deck?.cards.length">
            <strong>{{ today.due.length }}</strong
            >{{ t('Cards due') }}
          </div>
          <div v-if="deck?.cards.length">
            <strong>{{ today.fresh.length }}</strong
            >{{ t('New cards') }}
          </div>
          <div>
            <strong>{{ today.reviews.length + today.exercises.length }}</strong
            >{{ t('Skill reviews') }}
          </div>
        </div>
      </div>
      <RouterLink class="ui-button primary" :to="{ name: 'learn', query: { session: 'active' } }">
        {{ t('Start Learning Session') }}
      </RouterLink>
    </article>
    <div v-else ref="currentHeading" tabindex="-1" class="active-step">
      <InlineReview
        v-if="step.kind === 'review'"
        :key="step.skillId"
        :skill-id="step.skillId"
        :due-count="progress.reviewsDueAt(Date.now()).length"
        @next="finishReview"
      />
      <section
        v-else-if="step.kind === 'exercise'"
        :key="step.key"
        class="panel study-card problem-review"
      >
        <p class="eyebrow">{{ t('Problem review') }}</p>
        <CourseExercise
          :unit="step.unit"
          active
          review
          @reviewed="progress.reviewUnit(step.key, $event)"
          @next="finishExercise"
        />
      </section>
      <FlashcardPrompt
        v-else-if="step.kind === 'card'"
        :key="step.card.id"
        :card="step.card"
        :intervals="ratingLabels(schedule, step.card.id, Date.now())"
        @rated="grade"
      />
      <section
        v-else-if="step.kind === 'lesson' && step.warmup && warmupAssessment"
        class="panel study-card"
      >
        <p class="eyebrow">{{ t('One-minute warm-up') }}</p>
        <h2>{{ step.lesson.title }}</h2>
        <component :is="warmupIntro" v-if="warmupIntro" />
        <p v-else>{{ step.lesson.summary }}</p>
        <AssessmentRunner
          :assessment="warmupAssessment"
          single-attempt
          :submit-label="t('Check answer')"
          @complete="warmupChecked = true"
        />
        <RouterLink
          v-if="warmupChecked"
          class="ui-button primary quick-continue"
          :to="{ name: 'lesson', params: { lessonSlug: step.lesson.id } }"
          >{{ t('Continue the lesson →') }}</RouterLink
        >
      </section>
      <article v-else-if="step.kind === 'done'" class="panel study-card">
        <h2>{{ session.completedSteps ? t('Session complete') : t('You’re caught up') }}</h2>
        <p v-if="session.completedSteps" class="muted">
          {{
            session.completedSteps === 1
              ? t('1 step completed.')
              : t('{n} steps completed.', { n: session.completedSteps })
          }}
        </p>
        <p class="muted" v-if="today.daily.goal === 0">
          {{
            t(
              'All due reviews are done. Choose a lesson goal on the Learn page to study new material.',
            )
          }}
        </p>
        <p class="muted" v-else-if="today.daily.remaining === 0">
          {{ t('Daily goal reached. Your next study day starts at local midnight.') }}
        </p>
        <p class="muted" v-else>{{ t('No more work is due right now.') }}</p>
        <RouterLink class="ui-button primary" to="/learn">{{ t('Done') }}</RouterLink>
      </article>
    </div>
    <section v-if="!step" class="lesson-goal" :aria-label="t('Daily goal')">
      <div>
        <label for="lesson-goal">{{ t('Daily goal') }}</label>
        <p aria-live="polite">
          <template v-if="today.daily.goal">{{
            today.daily.goal === 1
              ? t('{done} of 1 lesson done today', { done: today.daily.completed })
              : t('{done} of {total} lessons done today', {
                  done: today.daily.completed,
                  total: today.daily.goal,
                })
          }}</template>
          <template v-else>{{ t('New lessons paused') }}</template>
        </p>
      </div>
      <select id="lesson-goal" :value="today.daily.goal" @change="changeGoal">
        <option value="0">{{ t('Reviews only') }}</option>
        <option v-for="n in maxDailyLessons" :key="n" :value="n">
          {{ n === 1 ? t('1 lesson a day') : t('{n} lessons a day', { n }) }}
        </option>
      </select>
    </section>
    <ActivityChart v-if="!step" :now="clock" />
    <RecallEvidence v-if="!step" />
    <p v-if="saveFailed" class="muted" role="status">
      {{ t('Card progress could not be saved.') }}
    </p>

    <details v-if="!step && allowReset" class="learn-details">
      <summary>{{ t('Progress settings') }}</summary>
      <p v-if="progressDescription" class="muted">{{ progressDescription }}</p>
      <button
        v-if="allowReset && !confirmReset"
        class="text-action"
        type="button"
        @click="confirmReset = true"
      >
        {{ t('Reset lesson progress…') }}
      </button>
      <div v-else-if="allowReset && confirmReset" role="group" :aria-label="t('Confirm reset')">
        <p>{{ t('Delete lesson progress and goals for this workspace?') }}</p>
        <button type="button" class="ui-button" @click="confirmReset = false">
          {{ t('Cancel') }}
        </button>
        <button type="button" class="ui-button" @click="reset">{{ t('Delete progress') }}</button>
      </div>
    </details>
  </StudyLayout>
</template>

<style scoped>
.selected-courses {
  width: 100%;
  max-width: 46rem;
  min-width: 0;
  margin: 0 auto;
}
.course-selection-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}
.course-selection-heading h2 {
  font-size: 1rem;
  margin: 0;
}
.selected-courses p {
  font-size: 0.82rem;
  margin: 0.25rem 0 0;
}
.course-scroll {
  display: flex;
  gap: 0.5rem;
  overflow-x: auto;
  overscroll-behavior-inline: contain;
  max-width: 100%;
  width: 100%;
  min-width: 0;
  padding: 0.5rem 0;
  scrollbar-width: thin;
}
.course-pill {
  flex: 0 0 auto;
  max-width: 80vw;
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.4rem 0.75rem;
  border: 1px solid var(--color-border);
  border-radius: 999px;
  background: var(--color-surface-subtle);
  font-size: 0.82rem;
}
.course-pill svg {
  flex: none;
  width: 36px;
  height: 28px;
}
.course-pill span {
  overflow-wrap: anywhere;
}

.lesson-goal {
  max-width: 46rem;
  margin: 20px auto 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px 14px;
}
.lesson-goal label {
  font-weight: 750;
  color: var(--color-heading);
}
.lesson-goal p {
  margin: 2px 0 0;
  font-size: 0.9rem;
  color: var(--color-text-soft);
  font-variant-numeric: tabular-nums;
}
.lesson-goal select {
  max-width: 100%;
  min-height: 46px;
  padding: 8px 12px;
  font: inherit;
  font-size: 16px;
  font-weight: 680;
  color: var(--color-heading);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: 12px;
}
@media (max-width: 365px) {
  .lesson-goal select {
    width: 100%;
  }
}

.learn-start,
.study-card {
  max-width: 46rem;
  margin-inline: auto;
}
.learn-start {
  width: 100%;
  display: grid;
  padding: clamp(18px, 4vw, 30px);
  color: white;
  background: linear-gradient(115deg, #0d4036, #195948);
  position: relative;
  overflow: hidden;
  padding-right: 36%;
  border-radius: var(--radius-card);
  gap: 1rem;
  align-items: flex-start;
}
.learn-start .eyebrow {
  color: #c4e7cf;
}
.learn-start h2 {
  color: white;
  font-size: clamp(23px, 3vw, 30px);
  font-weight: 800;
  overflow-wrap: anywhere;
  margin-top: 4px;
}
.daily {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  margin: 20px 0 4px;
  color: #daebdf;
  font-size: 13px;
}
.daily div + div {
  padding-left: clamp(8px, 2vw, 20px);
  border-left: 1px solid #ffffff3b;
}
.daily strong {
  display: block;
  color: white;
  font-size: 21px;
  font-variant-numeric: tabular-nums;
}
.learn-start .ui-button.primary {
  box-shadow: 0 3px 0 #91c768;
  background: #c9f693;
  font-weight: 800;
  color: #183c33;
  border: none;
  min-height: 46px;
}
.learn-start .ui-button.primary:hover {
  background: white;
}
@media (max-width: 540px) {
  .learn-start .ui-button.primary {
    width: 100%;
    justify-content: center;
  }
}
.study-card {
  display: grid;
  gap: 0.75rem;
  padding: clamp(1rem, 3.5vw, 2rem);
}
.study-card h2,
.study-card p {
  margin: 0;
}
.active-step {
  outline: none;
}
.learn-details {
  margin: 1.5rem auto;
  max-width: 46rem;
  color: var(--color-text-soft);
}
.quick-continue,
.learn-start .ui-button {
  justify-self: start;
  width: fit-content;
}
.journey {
  position: absolute;
  right: 4%;
  top: 50%;
  transform: translateY(-50%);
  width: 30%;
}
.studying :deep(> header) {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}
@media (max-width: 620px) {
  .learn-start {
    padding-right: 18px;
  }
  .journey {
    width: 26%;
    transform: none;
    bottom: auto;
    top: 15px;
    right: 12px;
    border-radius: 12px;
  }
  .learn-start h2 {
    max-width: 70%;
    font-size: 21px;
  }
  .daily {
    margin-top: 24px;
  }
}
</style>
