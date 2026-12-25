<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import {
  rateFlashcard,
  type CardRating,
  type Flashcard,
  type FlashcardSchedule,
} from '../lib/flashcardEngine'
import { t } from '../lib/language'
import { ratingLabels } from '../lib/ratingLabels'
import FlashcardPrompt from './FlashcardPrompt.vue'

const sample: Flashcard = {
  id: 'method-example',
  kind: 'definition',
  front: t('What is the base of a percentage change?'),
  back: t('The value just before the change.'),
  prerequisites: [],
}

// Only the clock is simulated. The same scheduler and prompt run during a study session.
const schedule = ref<FlashcardSchedule>({})
const history = ref<{ rating: CardRating; interval: string }[]>([])
const clock = computed(() => schedule.value[sample.id]?.dueAt ?? Date.now())
const labels = computed(() => ratingLabels(schedule.value, sample.id, clock.value))
const result = ref<HTMLElement>()
const last = computed(() => history.value[history.value.length - 1])

async function rate(rating: CardRating) {
  history.value.push({ rating, interval: labels.value[rating] })
  schedule.value = rateFlashcard(schedule.value, sample.id, rating, clock.value, [sample])
  await nextTick()
  result.value?.focus({ preventScroll: true })
}
function reset() {
  schedule.value = {}
  history.value = []
}
</script>

<template>
  <div class="demo">
    <div class="caption">
      <strong>{{ t('Try the scheduler') }}</strong>
      <button v-if="last" type="button" class="ui-button" @click="reset">
        {{ t('Reset demo') }}
      </button>
    </div>
    <p v-if="!last">{{ t('Think of your answer first. Nothing here changes your study plan.') }}</p>
    <div v-else ref="result" tabindex="-1" class="outcome">
      <ol :aria-label="t('Simulated review intervals')">
        <li v-for="(step, index) in history" :key="index">
          <strong>{{ t(step.rating) }}</strong> +{{ step.interval }}
        </li>
      </ol>
      <p>
        {{ t('Next review in') }} <strong>{{ last.interval }}</strong
        >.
        <template v-if="history.length < 4">
          {{
            t(
              'Time has moved forward in the demo. Rate the same card again and compare the intervals.',
            )
          }}
        </template>
        <template v-else>
          {{
            t(
              'That was four ratings. Reset and try a different sequence to see how the history matters.',
            )
          }}
        </template>
      </p>
    </div>
    <FlashcardPrompt
      v-if="history.length < 4"
      :key="history.length"
      :card="sample"
      :intervals="labels"
      @rated="rate"
    />
  </div>
</template>

<style scoped>
.demo,
.outcome {
  display: grid;
  gap: 12px;
}
.caption,
ol {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}
.caption {
  justify-content: space-between;
}
.caption strong {
  font-size: 19px;
  letter-spacing: -0.02em;
}
ol {
  list-style: none;
  padding: 0;
  font-size: 14px;
}
li {
  background: #e2f5eb;
  color: #15533e;
  padding: 5px 10px;
  border-radius: 8px;
  text-transform: capitalize;
}
</style>
