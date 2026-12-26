<script setup lang="ts">
import { nextTick, ref } from 'vue'
import type { Assessment, AssessmentRunResult } from '../content/model'
import { t } from '../lib/language'
import { useLearningProgress } from '../lib/workspace'
import AssessmentRunner from './AssessmentRunner.vue'

/** A later question about an older lesson of a base course. */
const props = defineProps<{
  assessment: Assessment
  /** The ID of a text that belongs to the button at the end. */
  note?: string
  /** What the button at the end says. */
  onward?: string
  /** Store nothing, because the learner only looks for their place. */
  trial?: boolean
}>()
const emit = defineEmits<{ reviewed: [right: boolean]; next: [] }>()
const { recordEvidence } = useLearningProgress()
const finished = ref(false)
const go = ref<HTMLButtonElement>()

async function finish({ passed, itemResults }: AssessmentRunResult) {
  if (finished.value) return
  finished.value = true
  const written = props.assessment.application?.id
  if (!props.trial)
    for (const row of itemResults)
      recordEvidence(row, row.itemId === written ? 'application' : 'review')
  emit('reviewed', passed)
  await nextTick()
  go.value?.focus({ preventScroll: true })
}
</script>

<template>
  <div class="inline-review">
    <AssessmentRunner
      :assessment="assessment"
      single-attempt
      hide-score
      :submit-label="t('Check answer')"
      @complete="finish"
    />
    <template v-if="finished">
      <slot />
      <button
        ref="go"
        class="ui-button primary"
        type="button"
        :aria-describedby="note"
        @click="emit('next')"
      >
        {{ onward ?? t('Continue') }}
      </button>
    </template>
  </div>
</template>

<style scoped>
.inline-review {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 14px;
}
.ui-button {
  justify-self: start;
  min-height: 44px;
}
</style>
