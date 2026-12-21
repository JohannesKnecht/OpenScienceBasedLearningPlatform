<script setup lang="ts">
import { computed, nextTick, ref, watch, watchEffect } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import AssessmentRunner from '../components/AssessmentRunner.vue'
import { getAssessment, getLesson } from '../content'
import type { AssessmentItemResult, AssessmentRunResult } from '../content/model'
import { useLearningProgress } from '../lib/progress'
const route = useRoute()
const router = useRouter()
const { touchLesson, completeAssessment, isLessonUnlocked, nextRecommendedAction } =
  useLearningProgress()
const lessonId = computed(() => String(route.params.lessonSlug ?? ''))
const lesson = computed(() => getLesson(lessonId.value))
const assessment = computed(() =>
  lesson.value ? getAssessment(lesson.value.assessmentId) : undefined,
)
const questionIndex = ref(0)
const questionArea = ref<HTMLElement>()
const streak = ref(0)
const attempts = ref<AssessmentItemResult[]>([])
const feedback = ref<'right' | 'wrong' | null>(null)
const passed = ref(false)
const question = computed(() => {
  const bank = assessment.value
  if (!bank?.items.length) return undefined
  return {
    ...bank,
    id: `${bank.id}-turn-${questionIndex.value}`,
    items: [bank.items[questionIndex.value % bank.items.length]!],
    passRule: { minCorrect: 1 },
  }
})
const nextLessonRoute = computed(() => {
  const action = nextRecommendedAction.value
  return action.type === 'lesson' ? action.route : '/learn'
})
watch(
  () => assessment.value?.id,
  () => {
    questionIndex.value = 0
    streak.value = 0
    attempts.value = []
    feedback.value = null
    passed.value = false
  },
)
watchEffect(() => {
  if (!lesson.value || !assessment.value) {
    void router.replace('/learn')
    return
  }
  if (isLessonUnlocked(lesson.value.id)) touchLesson(lesson.value.id)
})
function handleComplete(result: AssessmentRunResult): void {
  if (
    !assessment.value ||
    !lesson.value ||
    !isLessonUnlocked(lesson.value.id) ||
    feedback.value ||
    passed.value ||
    !result.itemResults[0]
  )
    return
  const answer = result.itemResults[0]
  attempts.value.push(answer)
  streak.value = answer.correct ? streak.value + 1 : 0
  feedback.value = answer.correct ? 'right' : 'wrong'
  if (streak.value < assessment.value.passRule.minCorrect) return
  passed.value = true
  completeAssessment(assessment.value.id, {
    passed: true,
    correctCount: attempts.value.filter((attempt) => attempt.correct).length,
    totalCount: attempts.value.length,
    itemResults: attempts.value.slice(),
  })
}
async function nextQuestion(): Promise<void> {
  if (!feedback.value || passed.value) return
  questionIndex.value++
  feedback.value = null
  await nextTick()
  questionArea.value?.focus()
}
</script>
<template>
  <article v-if="lesson && assessment" class="practice">
    <RouterLink :to="`/learn/${lesson.id}`">← Read the lesson</RouterLink>
    <div>
      <p class="eyebrow">Unaided practice</p>
      <h1 class="page-title">{{ lesson.title }}</h1>
      <p class="muted">
        Answer two different questions correctly in a row to complete this Knowledge Point.
      </p>
    </div>
    <section v-if="!isLessonUnlocked(lesson.id)" class="panel practice-card">
      <h2>This check is locked</h2>
      <p>Learn its prerequisites before you start.</p>
      <RouterLink class="ui-button" :to="{ name: 'graph', query: { lesson: lesson.id } }"
        >See prerequisites →</RouterLink
      >
    </section>
    <section v-else-if="question" ref="questionArea" class="panel practice-card" tabindex="-1">
      <p class="eyebrow" aria-live="polite">
        {{ streak }} of {{ assessment.passRule.minCorrect }} correct in a row
      </p>
      <AssessmentRunner
        :assessment="question"
        single-attempt
        submit-label="Check answer"
        hide-score
        @complete="handleComplete"
      />
      <div v-if="passed" class="practice-actions" role="status">
        <p>Practice complete. This skill will come back as a spaced review.</p>
        <RouterLink class="ui-button primary" :to="nextLessonRoute">Continue learning →</RouterLink>
      </div>
      <div v-else-if="feedback" class="practice-actions">
        <button class="ui-button primary" type="button" @click="nextQuestion">
          Next question →
        </button>
        <RouterLink v-if="feedback === 'wrong'" class="ui-button" :to="`/learn/${lesson.id}`"
          >Revisit worked example</RouterLink
        >
        <RouterLink
          v-if="feedback === 'wrong' && attempts.length >= 5"
          class="ui-button"
          to="/learn"
          >Come back later</RouterLink
        >
      </div>
    </section>
  </article>
</template>
<style scoped>
.practice {
  display: grid;
  gap: 16px;
  max-width: 720px;
  margin: auto;
}
.practice-card {
  display: grid;
  gap: 12px;
  padding: clamp(16px, 3vw, 26px);
}
.practice-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}
.practice-actions p {
  flex: 1 1 100%;
}
.practice-card > .ui-button {
  justify-self: start;
}
</style>
