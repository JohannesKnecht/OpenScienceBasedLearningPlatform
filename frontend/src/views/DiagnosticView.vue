<script setup lang="ts">
import { ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import AcademyShell from '../components/AcademyShell.vue'
import AssessmentRunner from '../components/AssessmentRunner.vue'
import { primaryEntryAssessment } from '../content'
import type { AssessmentRunResult } from '../content/model'
import { useLearningProgress } from '../lib/progress'

const assessment = primaryEntryAssessment
const router = useRouter()
const { completeAssessment, nextRecommendedAction, skipDiagnostic } = useLearningProgress()
const lastResult = ref<AssessmentRunResult | null>(null)

function skip(): void {
  skipDiagnostic()
  void router.push('/learn')
}

function handleComplete(result: AssessmentRunResult): void {
  if (!assessment) {
    return
  }

  lastResult.value = result
  completeAssessment(assessment.id, result)
}
</script>

<template>
  <AcademyShell
    eyebrow="Placement"
    title="Entry diagnostic"
    subtitle="Optional: only skills you answer correctly are marked as mastered."
  >
    <section class="diagnostic-layout">
      <article class="diagnostic-card" v-if="assessment">
        <div class="diagnostic-card__intro">
          <p class="diagnostic-card__eyebrow">Assessment</p>
          <h2>{{ assessment.title }}</h2>
          <p>{{ assessment.description }}</p>
        </div>

        <button v-if="!lastResult" class="diagnostic-card__button" type="button" @click="skip">
          Skip for now
        </button>

        <AssessmentRunner
          :assessment="assessment"
          submit-label="Run diagnostic"
          success-label="Diagnostic score"
          @complete="handleComplete"
        />

        <div v-if="lastResult" class="diagnostic-card__result">
          <strong
            >{{ lastResult.correctCount }}/{{ lastResult.totalCount }} diagnostic items
            correct</strong
          >
          <p>
            The local learner model now uses these results to recommend the next unlocked lesson or
            review.
          </p>
          <RouterLink class="diagnostic-card__button" :to="nextRecommendedAction.route">
            Continue with recommendation
          </RouterLink>
        </div>
      </article>
    </section>
  </AcademyShell>
</template>

<style scoped>
.diagnostic-layout {
  display: grid;
}

.diagnostic-card {
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-card);
  padding: clamp(16px, 3vw, 25px);
  box-shadow: var(--shadow-soft);
  display: grid;
  gap: 1.2rem;
}

.diagnostic-card__intro,
.diagnostic-card__result {
  display: grid;
  gap: 0.6rem;
}

.diagnostic-card__eyebrow {
  text-transform: uppercase;
  letter-spacing: 0.08em;
  font-size: 0.76rem;
  color: var(--color-accent);
  font-weight: 800;
}

.diagnostic-card h2,
.diagnostic-card strong {
  color: var(--color-heading);
  font-weight: 800;
}

.diagnostic-card p {
  color: var(--color-text-soft);
}

.diagnostic-card__button {
  justify-self: start;
  text-decoration: none;
  min-height: 2.85rem;
  padding: 0.75rem 1rem;
  border-radius: 9px;
  background: var(--color-accent);
  color: white;
  font-weight: 800;
}
</style>
