<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import AssessmentRunner from './AssessmentRunner.vue'
import { getReviewAssessmentForSkill, getSkill } from '../content'
import type { AssessmentRunResult } from '../content/model'
import { useLearningProgress } from '../lib/progress'

const props = defineProps<{ skillId: string; dueCount: number }>()
const emit = defineEmits<{ next: []; later: [] }>()
const { completeAssessment, postponeReview } = useLearningProgress()
const skill = computed(() => getSkill(props.skillId))
const assessment = computed(() => getReviewAssessmentForSkill(props.skillId))
const result = ref<AssessmentRunResult>()
const attempt = ref(0)

function finish(value: AssessmentRunResult): void {
  if (!assessment.value || result.value) return
  result.value = value
  completeAssessment(assessment.value.id, value)
}

function tryAgain(): void {
  result.value = undefined
  attempt.value++
}
function postpone(): void {
  postponeReview(props.skillId)
  emit('next')
}
</script>

<template>
  <article v-if="assessment && skill" class="inline-review panel" aria-labelledby="review-heading">
    <div>
      <p class="eyebrow">
        Spaced review <span v-if="!result">· {{ dueCount }} due</span>
      </p>
      <h2 id="review-heading">{{ skill.title }}</h2>
      <p class="muted">Try to recall the idea before reopening the lesson.</p>
    </div>
    <AssessmentRunner
      :key="attempt"
      :assessment="assessment"
      single-attempt
      submit-label="Check answer"
      @complete="finish"
    />
    <div class="review-actions">
      <button v-if="result?.passed" class="ui-button primary" type="button" @click="emit('next')">
        Continue →
      </button>
      <template v-else>
        <button v-if="result" type="button" class="ui-button primary" @click="tryAgain">
          Try again
        </button>
        <RouterLink
          v-if="result && skill.lessonIds[0]"
          class="ui-button"
          :to="`/learn/${skill.lessonIds[0]}`"
          >Revisit lesson</RouterLink
        >
        <button type="button" class="ui-button" @click="postpone">Postpone until tomorrow</button>
        <button type="button" class="ui-button" @click="emit('later')">Back to lessons</button>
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
