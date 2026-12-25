<script setup lang="ts">
import { computed } from 'vue'
import { useLearningProgress } from '../lib/workspace'
import { t } from '../lib/language'
const { progressState } = useLearningProgress()
const evidence = computed(() => progressState.evidence ?? [])
const stages = {
  guided: t('Guided predictions'),
  practice: t('Practice'),
  review: t('Delayed checks'),
  application: t('Written application'),
}
const rows = computed(() =>
  Object.entries(stages).map(([kind, label]) => {
    const attempts = evidence.value.filter((e) => e.kind === kind && !e.retry && !e.assisted)
    const scored =
      kind === 'review' || kind === 'application'
        ? attempts.filter((e) => (e.elapsedMs ?? 0) >= 86400000)
        : attempts
    return { label, count: scored.length, correct: scored.filter((e) => e.correct).length }
  }),
)
</script>
<template>
  <details v-if="evidence.length" class="panel evidence">
    <summary>{{ t('Recall and application') }}</summary>
    <p>
      {{
        t(
          'Correct on the first attempt per item after a gap of at least 24 hours, or on first exposure. Delayed checks and written applications also require a day since the previous skill assessment.',
        )
      }}
    </p>
    <div v-for="row in rows" :key="row.label">
      <span>{{ row.label }}</span
      ><strong>{{ row.count ? row.correct + ' / ' + row.count : '—' }}</strong>
    </div>
    <p>
      {{
        t(
          'Guided predictions with an opened hint and self-rated cards are excluded. Based on the latest {n} responses, up to 2,000.',
          { n: evidence.length },
        )
      }}
    </p>
  </details>
</template>
<style scoped>
.evidence {
  max-width: 46rem;
  width: 100%;
  margin: auto;
  padding: 16px 20px;
  font-size: 14px;
}
summary {
  cursor: pointer;
  font-weight: 650;
}
p {
  margin: 12px 0;
  color: var(--color-text-soft);
}
div {
  display: flex;
  justify-content: space-between;
  padding: 6px 0;
  border-top: 1px solid var(--color-border);
}
</style>
