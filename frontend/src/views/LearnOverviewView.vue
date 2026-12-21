<script setup lang="ts">
import RecallEvidence from '../components/RecallEvidence.vue'
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import CourseList from '../components/CourseList.vue'
import AcademyShell from '../components/AcademyShell.vue'
import AssessmentRunner from '../components/AssessmentRunner.vue'
import FlashcardPrompt from '../components/FlashcardPrompt.vue'
import InlineReview from '../components/InlineReview.vue'
import { ratingLabels, localDay, rateFlashcard, type CardRating } from '../lib/flashcardEngine'
import { selectStudyStep, type StudyStep } from '../lib/studySession'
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
  if (!deck) return
  timer = window.setInterval(() => {
    clock.value = Date.now()
  }, 15000)
  unsubscribe = deck.persistence.subscribe?.(() => {
    if (!saveFailed.value) schedule.value = deck.persistence.load()
  })
})
onUnmounted(() => {
  window.clearInterval(timer)
  unsubscribe?.()
})
const today = computed(() => {
  const now = clock.value
  const entries = Object.values(schedule.value)
  return {
    due: entries.filter((e) => e && e.dueAt <= now).length,
    introduced: entries.some((e) => e?.introduced === localDay(now)),
  }
})
const step = shallowRef<StudyStep>()
const currentHeading = ref<HTMLElement>()
const warmupChecked = ref(false)
const saveFailed = ref(false)
const confirmReset = ref(false)
let advancing = false

const scope = computed(() => {
  const targets = progress.targetLessons.value
  if (targets.length === 0) return 'All available topics'
  const ids = new Set(targets.map((lesson) => lesson.id))
  for (const course of catalog.allCourses) {
    const lessons = catalog.getOrderedCourseLessons(course.id)
    if (lessons.length === ids.size && lessons.every((lesson) => ids.has(lesson.id)))
      return course.title
  }
  return targets.length === 1 ? targets[0]!.title : `${targets.length} selected topics`
})
const warmupAssessment = computed(() => {
  const item = catalog.curriculum.warmup
  return item
    ? {
        id: 'workspace-warmup',
        type: 'lesson-check' as const,
        title: 'Warm-up',
        description: 'Try one question before opening the lesson.',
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
    session.start()
    warmupChecked.value = false
    const next: StudyStep =
      session.state.completed >= session.limit
        ? { kind: 'done' }
        : selectStudyStep(workspace, schedule.value, Date.now(), session.state.introducedCard)
    step.value = next
    if (next.kind === 'done') session.select('Session complete')
    if (next.kind === 'review') session.select('Review')
    if (next.kind === 'card') session.select(next.newCard ? 'Daily card' : 'Card review')
    if (next.kind === 'lesson') session.select(next.warmup ? 'Warm-up' : 'Lesson', next.lesson.id)
    if (next.kind === 'lesson' && !next.warmup) {
      await router.replace({ name: 'lesson', params: { lessonSlug: next.lesson.id } })
      return
    }
    await nextTick()
    currentHeading.value?.focus()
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
  if (
    active.newCard &&
    Object.values(schedule.value).some((e) => e?.introduced === localDay(Date.now()))
  ) {
    void advance()
    return
  }
  schedule.value = rateFlashcard(schedule.value, active.card.id, rating, Date.now(), deck.cards)
  saveFailed.value = !deck.persistence.save(schedule.value)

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

  void advance()
}

function reset() {
  progress.resetProgress()
  confirmReset.value = false
}
</script>

<template>
  <AcademyShell
    eyebrow="Learning workspace"
    title="Learn"
    subtitle="One path through lessons, practice, and spaced recall."
  >
    <article v-if="!step" class="hero learn-start">
      <div>
        <p class="eyebrow">Learning goal</p>
        <h2>{{ scope }}</h2>
        <p class="muted">
          <template v-if="deck?.cards.length"
            >Flashcards first · {{ today.due }} due ·
            {{ today.introduced ? 'Daily card done' : '1 new per day' }}</template
          ><template v-else>Continue your learning path.</template>
        </p>
      </div>
      <RouterLink class="ui-button primary" :to="{ name: 'learn', query: { session: 'active' } }">
        Start Learning Session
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
        <p class="eyebrow">One-minute warm-up</p>
        <h2>{{ step.lesson.title }}</h2>
        <component :is="warmupIntro" v-if="warmupIntro" />
        <p v-else>{{ step.lesson.summary }}</p>
        <AssessmentRunner
          :assessment="warmupAssessment"
          single-attempt
          submit-label="Check answer"
          @complete="warmupChecked = true"
        />
        <RouterLink
          v-if="warmupChecked"
          class="ui-button primary quick-continue"
          :to="{ name: 'lesson', params: { lessonSlug: step.lesson.id } }"
          >Continue the lesson →</RouterLink
        >
      </section>
      <article v-else-if="step.kind === 'done'" class="panel study-card">
        <h2>{{ session.state.completed ? 'Session complete' : 'You’re caught up' }}</h2>
        <p v-if="session.state.completed" class="muted">
          {{ session.state.completed }}
          {{ session.state.completed === 1 ? 'step' : 'steps' }} completed.
        </p>
        <p v-if="session.state.completed < session.limit" class="muted">
          No more exercises are due for this goal.
        </p>
        <RouterLink class="ui-button primary" to="/learn">Done</RouterLink>
      </article>
    </div>
    <RecallEvidence v-if="!step" />
    <CourseList v-if="!step" />
    <p v-if="saveFailed" class="muted" role="status">Card progress could not be saved.</p>

    <details v-if="!step && allowReset" class="learn-details">
      <summary>Progress settings</summary>
      <p v-if="progressDescription" class="muted">{{ progressDescription }}</p>
      <button
        v-if="allowReset && !confirmReset"
        class="text-action"
        type="button"
        @click="confirmReset = true"
      >
        Reset lesson progress…
      </button>
      <div v-else-if="allowReset && confirmReset" role="group" aria-label="Confirm reset">
        <p>Delete lesson progress and goals for this workspace?</p>
        <button type="button" class="ui-button" @click="confirmReset = false">Cancel</button>
        <button type="button" class="ui-button" @click="reset">Delete progress</button>
      </div>
    </details>
  </AcademyShell>
</template>

<style scoped>
.learn-start,
.study-card {
  max-width: 46rem;
  margin-inline: auto;
}
.learn-start {
  width: 100%;
  display: grid;
  padding: clamp(18px, 4vw, 30px);
  background: var(--color-surface-strong);
  border-radius: var(--radius-card);
  gap: 1rem;
  align-items: flex-start;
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
</style>
