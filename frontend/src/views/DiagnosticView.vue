<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import AcademyShell from '../components/AcademyShell.vue'
import AssessmentRunner from '../components/AssessmentRunner.vue'
import { primaryEntryAssessment } from '../content'
import type { AssessmentItemResult, AssessmentRunResult } from '../content/model'
import { useLearningProgress } from '../lib/progress'

const bank = primaryEntryAssessment
const router = useRouter()
const { completeAssessment, skipDiagnostic } = useLearningProgress()
const index = ref(0)
const answers = ref<AssessmentItemResult[]>([])
const submitted = ref(false)
const correct = computed(() => answers.value.filter((answer) => answer.correct).length)
const question = computed(() => {
  const item = bank?.items[index.value]
  return bank && item ? { ...bank, id: `placement-${item.id}`, items: [item] } : undefined
})

function finish(): void {
  if (submitted.value || !bank) return
  submitted.value = true
  if (!answers.value.length) {
    skipDiagnostic()
    void router.replace('/learn')
    return
  }
  completeAssessment(bank.id, {
    passed: correct.value > 0,
    correctCount: correct.value,
    totalCount: answers.value.length,
    itemResults: answers.value.slice(),
  })
}
function advance(result?: AssessmentRunResult): void {
  const current = question.value?.items[0]
  if (!bank || !current || submitted.value) return
  const answer = result?.itemResults[0]
  if (answer?.itemId === current.id) answers.value.push(answer)
  index.value++
  if (index.value >= bank.items.length) finish()
}
</script>
<template>
  <AcademyShell
    eyebrow="Optional placement"
    title="Entry diagnostic"
    subtitle="Answer familiar questions, skip the rest, and stop whenever you like."
  >
    <article v-if="bank" class="panel placement-card">
      <template v-if="!submitted && question">
        <p class="eyebrow">Question {{ index + 1 }} of {{ bank.items.length }}</p>
        <AssessmentRunner
          :assessment="question"
          submit-label="Save and continue →"
          hide-score
          hide-feedback
          single-attempt
          @complete="advance"
        />
        <footer>
          <button type="button" class="ui-button" @click="advance()">Skip question</button>
          <button type="button" class="ui-button" @click="finish">
            {{ answers.length ? 'Finish placement' : 'Back to Learn' }}
          </button>
        </footer>
      </template>
      <template v-else-if="submitted">
        <h2>{{ correct }} of {{ answers.length }} answered correctly</h2>
        <p class="muted">
          Only directly correct responses count. Skipping a question does not change that skill.
        </p>
        <RouterLink class="ui-button primary" to="/learn">Back to Learn →</RouterLink>
      </template>
    </article>
  </AcademyShell>
</template>
<style scoped>
.placement-card {
  display: grid;
  gap: 14px;
  max-width: 720px;
  padding: clamp(16px, 3vw, 26px);
}
.placement-card footer {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.placement-card > .ui-button {
  justify-self: start;
}
</style>
