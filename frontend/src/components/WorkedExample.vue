<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import type { CourseTutorial } from '../content/model'
import { t } from '../lib/language'
import StudyText from './StudyText.vue'

const props = defineProps<{ example: CourseTutorial; guided: boolean }>()
const id = useId()
const shown = ref(props.guided ? 0 : props.example.steps.length)
const complete = computed(() => shown.value === props.example.steps.length)
</script>

<template>
  <section class="walkthrough" :aria-labelledby="id">
    <h3 class="eyebrow" :id="id">{{ t('Worked example') }}</h3>
    <p class="question"><StudyText :text="example.prompt" /></p>
    <p class="muted hint" v-if="shown === 0">{{ t('Think of a first step before you look.') }}</p>
    <div aria-live="polite" aria-relevant="additions">
      <ol v-if="shown">
        <li v-for="([action, reason], index) in example.steps.slice(0, shown)" :key="index">
          <span class="marker" aria-hidden="true">{{ index + 1 }}</span>
          <div>
            <p class="action"><StudyText :text="action" /></p>
            <p class="reason"><StudyText :text="reason" /></p>
          </div>
        </li>
      </ol>
      <div v-if="complete" class="check">
        <h4>{{ t('Check the result') }}</h4>
        <p><StudyText :text="example.check" /></p>
      </div>
    </div>
    <div class="controls">
      <button v-if="!complete" type="button" class="ui-button secondary" @click="shown++">
        {{ shown === 0 ? t('Show first step') : t('Next step') }}
        <span>{{ shown + 1 }} / {{ example.steps.length }}</span>
      </button>
      <button
        v-if="!complete && shown + 1 < example.steps.length"
        type="button"
        class="subtle"
        @click="shown = example.steps.length"
      >
        {{ t('Show all steps') }}
      </button>
      <button v-if="complete" type="button" class="subtle" @click="shown = 0">
        {{ t('Hide steps & try it') }}
      </button>
    </div>
  </section>
</template>

<style scoped>
.walkthrough {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
  padding-top: 20px;
  margin-top: 6px;
  border-top: 1px solid var(--color-border);
}
.question,
.action {
  color: var(--color-heading);
  font-weight: 650;
}
.question {
  font-size: 1.08em;
}
.hint,
.subtle {
  font-size: 0.9em;
}
ol {
  list-style: none;
  padding: 0;
  margin: 0;
}
li {
  display: grid;
  grid-template-columns: 28px minmax(0, 1fr);
  gap: 12px;
  padding: 6px 0 16px;
  position: relative;
}
li:not(:last-child)::before {
  content: '';
  position: absolute;
  top: 37px;
  bottom: -3px;
  left: 13px;
  border-left: 2px solid var(--color-surface-strong);
}
.marker {
  width: 28px;
  height: 28px;
  display: grid;
  place-items: center;
  font-weight: 750;
  border-radius: 50%;
  font-size: 14px;
  color: var(--color-accent);
  background: var(--color-surface-strong);
}
.reason {
  color: var(--color-text-soft);
  margin-top: 4px;
}
.check {
  padding: 14px 16px;
  border-radius: 14px;
  background: var(--color-surface-subtle);
}
h4 {
  color: var(--color-accent);
  margin-bottom: 4px;
}
.controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0 18px;
}
.subtle {
  color: var(--color-accent);
  font-weight: 700;
  cursor: pointer;
  padding: 8px 0;
  min-height: 44px;
  background: none;
  border: 0;
}
.subtle:hover {
  text-decoration: underline;
}
</style>
