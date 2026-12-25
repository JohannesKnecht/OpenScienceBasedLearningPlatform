<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Question } from '../content/model'
import { t } from '../lib/language'
import StudyText from './StudyText.vue'

/** Join what belongs together. The learner taps one half, then the other. */
const props = defineProps<{ question: Question; mix: number[]; label: string; done: boolean }>()
const emit = defineEmits<{ solve: []; miss: [reply?: string]; go: [] }>()

const pairs = computed(() => props.question.pairs!)
const joined = ref<number[]>([])
const matched = computed(() =>
  props.done && joined.value.length < pairs.value.length ? [...pairs.value.keys()] : joined.value,
)
const half = ref<{ side: 0 | 1; index: number }>()
function match(side: 0 | 1, index: number) {
  if (props.done || matched.value.includes(index)) return
  const first = half.value
  if (!first || first.side === side) {
    half.value = { side, index }
    return
  }
  half.value = undefined
  if (first.index !== index) return emit('miss', t('These two do not belong together. Try again.'))
  joined.value.push(index)
  if (joined.value.length === pairs.value.length) emit('solve')
  else emit('go')
}
</script>

<template>
  <div class="pairs" role="group" :aria-labelledby="label">
    <div v-for="side in [0, 1] as const" :key="side">
      <button
        v-for="index in side ? mix : pairs.keys()"
        :key="index"
        type="button"
        class="option"
        :class="{ right: matched.includes(index) }"
        :data-pair="matched.includes(index) ? matched.indexOf(index) + 1 : undefined"
        :aria-pressed="half?.side === side && half.index === index"
        :disabled="matched.includes(index)"
        @click="match(side, index)"
      >
        <StudyText :text="pairs[index]![side]" />
      </button>
    </div>
  </div>
</template>

<style scoped>
.pairs {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.pairs > div {
  display: grid;
  gap: 8px;
}
.option {
  padding: 8px 10px;
  font-size: 15px;
  line-height: 1.4;
}
.option[data-pair]::after {
  content: attr(data-pair);
  position: absolute;
  top: -7px;
  right: -5px;
  display: grid;
  place-items: center;
  width: 21px;
  height: 21px;
  border-radius: 50%;
  background: #2f8f63;
  color: white;
  font-size: 12px;
  font-weight: 700;
}
</style>
