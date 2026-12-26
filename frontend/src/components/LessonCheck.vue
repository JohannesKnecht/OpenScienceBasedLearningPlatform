<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import type { AssessmentItemResult, AssessmentRunResult, Lesson } from '../content/model'
import { t } from '../lib/language'
import { morning } from '../lib/memory'
import { useLearningProgress, useLearningWorkspace } from '../lib/workspace'
import AssessmentRunner from './AssessmentRunner.vue'

/**
 * Unaided questions that complete a lesson of a base course. Each right answer counts for good, and a missed question comes
 * back after the others.
 */
const props = defineProps<{
  lesson: Lesson
  /** What to say after a wrong answer if the first one ends the check. */
  miss?: string
}>()
const emit = defineEmits<{ next: []; miss: []; passed: [] }>()

const { catalog } = useLearningWorkspace()
const { progressState, recordEvidence, completeAssessment, isLessonUnlocked } =
  useLearningProgress()
const assessment = computed(() => catalog.getAssessment(props.lesson.assessmentId))
const questionArea = ref<HTMLElement>()
const go = ref<HTMLButtonElement>()
const attempts = ref<AssessmentItemResult[]>([])
/** The answers before the question on the screen. */
const before = ref(0)
const right = computed(
  () =>
    new Set(attempts.value.filter((answer) => answer.correct).map((answer) => answer.itemId)).size,
)
const feedback = ref<'right' | 'wrong' | null>(null)
const passed = ref(false)
const question = computed(() => {
  const bank = assessment.value
  if (!bank) return undefined
  const past = attempts.value.slice(0, before.value)
  const last = (id: string) => past.map((answer) => answer.itemId).lastIndexOf(id)
  const [item] = bank.items
    .filter(({ id }) => !past.some((answer) => answer.itemId === id && answer.correct))
    .sort((a, b) => last(a.id) - last(b.id))
  if (!item) return undefined
  const id = `${bank.id}-turn-${before.value}`
  return { ...bank, id, items: [item], passRule: { minCorrect: 1 } }
})
watch(
  () => assessment.value?.id,
  () => {
    before.value = 0
    attempts.value = []
    feedback.value = null
    passed.value = false
  },
)
async function handleComplete(result: AssessmentRunResult) {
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
  feedback.value = answer.correct ? 'right' : 'wrong'
  if (!answer.correct) emit('miss')
  if (right.value >= assessment.value.passRule.minCorrect) pass()
  await nextTick()
  go.value?.focus({ preventScroll: true })
}
function pass() {
  if (!assessment.value) return
  passed.value = true
  completeAssessment(assessment.value.id, {
    passed: true,
    correctCount: attempts.value.filter((attempt) => attempt.correct).length,
    totalCount: attempts.value.length,
    itemResults: attempts.value.slice(),
  })
  emit('passed')
}
/** The first question about a new lesson comes on the next day. A lesson that somebody knows keeps its date. */
const tomorrow = computed(() => {
  const key = catalog.getLessonModule(props.lesson.id)?.courseId + ':' + props.lesson.id
  return progressState.ideas?.[key]?.due === morning(Date.now(), 1)
})

async function nextQuestion(): Promise<void> {
  if (!feedback.value || passed.value) return
  before.value = attempts.value.length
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
        t('{n} right answers and you are done: {done} of {n}', {
          n: assessment.passRule.minCorrect,
          done: right,
        })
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
      <p>
        <strong>{{ t('Done!') }}</strong>
        <template v-if="tomorrow">
          {{ ' ' + t('Tomorrow the app asks you a short question about it.') }}
        </template>
      </p>
      <button ref="go" type="button" class="ui-button primary" @click="emit('next')">
        {{ t('Continue learning →') }}
      </button>
    </div>
    <div v-else-if="miss && feedback === 'wrong'" class="practice-actions" role="status">
      <p>{{ miss }}</p>
      <button ref="go" class="ui-button primary" type="button" @click="emit('next')">
        {{ t('Continue') }}
      </button>
    </div>
    <div v-else-if="feedback" class="practice-actions">
      <button ref="go" class="ui-button primary" type="button" @click="nextQuestion">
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
