<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import type { AssessmentItemResult, AssessmentRunResult, Lesson } from '../content/model'
import { t } from '../lib/language'
import { useLearningProgress, useLearningWorkspace } from '../lib/workspace'
import AssessmentRunner from './AssessmentRunner.vue'

/** Unaided questions that complete a lesson of a base course. */
const props = defineProps<{ lesson: Lesson }>()
const emit = defineEmits<{ next: []; miss: [] }>()

const { catalog } = useLearningWorkspace()
const { recordEvidence, completeAssessment, isLessonUnlocked } = useLearningProgress()
const assessment = computed(() => catalog.getAssessment(props.lesson.assessmentId))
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
function handleComplete(result: AssessmentRunResult): void {
  if (
    !assessment.value ||
    !isLessonUnlocked(props.lesson.id) ||
    feedback.value ||
    passed.value ||
    !result.itemResults[0]
  )
    return
  const answer = result.itemResults[0]
  recordEvidence(answer, 'practice')
  attempts.value.push(answer)
  streak.value = answer.correct ? streak.value + 1 : 0
  feedback.value = answer.correct ? 'right' : 'wrong'
  if (!answer.correct) emit('miss')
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
  <section v-if="!isLessonUnlocked(lesson.id)" class="check">
    <h2>{{ t('This check is locked') }}</h2>
    <p>{{ t('Learn its prerequisites before you start.') }}</p>
    <RouterLink class="ui-button" :to="{ name: 'graph', query: { lesson: lesson.id } }">{{
      t('See prerequisites →')
    }}</RouterLink>
  </section>
  <section v-else-if="question && assessment" ref="questionArea" class="check" tabindex="-1">
    <p class="eyebrow" aria-live="polite">
      {{
        t('{streak} of {total} correct in a row', { streak, total: assessment.passRule.minCorrect })
      }}
    </p>
    <AssessmentRunner
      :assessment="question"
      single-attempt
      :submit-label="t('Check answer')"
      hide-score
      @complete="handleComplete"
    />
    <div v-if="passed" class="practice-actions" role="status">
      <p>{{ t('Practice complete. This skill will come back as a spaced review.') }}</p>
      <button type="button" class="ui-button primary" @click="emit('next')">
        {{ t('Continue learning →') }}
      </button>
    </div>
    <div v-else-if="feedback" class="practice-actions">
      <button class="ui-button primary" type="button" @click="nextQuestion">
        {{ t('Next question →') }}
      </button>
    </div>
  </section>
</template>

<style scoped>
.check {
  display: grid;
  gap: 12px;
  outline: none;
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
.check > .ui-button {
  justify-self: start;
}
</style>
