<script setup lang="ts">
import { computed, ref } from 'vue'
import AssessmentRunner from './AssessmentRunner.vue'
import type { AssessmentRunResult } from '../content/model'
import { t } from '../lib/language'
import { useLearningProgress, useLearningWorkspace } from '../lib/workspace'

const { catalog } = useLearningWorkspace()
const { getReviewAssessmentForSkill, getSkill } = catalog

const props = defineProps<{ skillId: string; dueCount: number }>()
const emit = defineEmits<{ next: [] }>()
const { completeAssessment, progressState, postponeReview } = useLearningProgress()
const skill = computed(() => getSkill(props.skillId))
// Keep the same task through feedback and retries even when grading changes the schedule.
const bank = getReviewAssessmentForSkill(props.skillId)
const count = progressState.skillProgress[props.skillId]?.reviewCount ?? 0
const application = bank?.application && count % 2 === 1 ? bank.application : undefined
const assessment = application && bank ? { ...bank, items: [application] } : bank
const result = ref<AssessmentRunResult>()
const attempt = ref(0)

function finish(value: AssessmentRunResult): void {
  if (!assessment || result.value) return
  result.value = value
  completeAssessment(assessment.id, value)
}

function defer() {
  postponeReview(props.skillId)
  emit('next')
}
function tryAgain(): void {
  result.value = undefined
  attempt.value++
}
</script>

<template>
  <article v-if="assessment && skill" class="inline-review panel" aria-labelledby="review-heading">
    <div>
      <p class="eyebrow">
        {{ application ? t('Independent application') : t('Spaced review') }}
        <span v-if="!result">· {{ t('{n} due', { n: dueCount }) }}</span>
      </p>
      <h2 id="review-heading">{{ skill.title }}</h2>
      <p class="muted">{{ t('Try to recall the idea before reopening the lesson.') }}</p>
    </div>
    <AssessmentRunner
      :key="attempt"
      :assessment="assessment"
      single-attempt
      :submit-label="t('Check answer')"
      @complete="finish"
    />
    <div class="review-actions">
      <button v-if="result?.passed" class="ui-button primary" type="button" @click="emit('next')">
        {{ t('Continue →') }}
      </button>
      <template v-else>
        <button v-if="result" type="button" class="ui-button primary" @click="tryAgain">
          {{ t('Try again') }}
        </button>
        <button v-if="result" type="button" class="ui-button" @click="defer">
          {{ t('Review tomorrow') }}
        </button>
      </template>
    </div>
  </article>
</template>

<style scoped>
.inline-review {
  display: grid;
  gap: 16px;
  max-width: 760px;
  padding: clamp(17px, 3vw, 29px);
}
.inline-review h2 {
  font-size: clamp(23px, 3vw, 32px);
  margin: 5px 0 7px;
}
.review-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
</style>
