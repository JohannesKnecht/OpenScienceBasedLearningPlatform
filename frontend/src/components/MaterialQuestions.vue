<script setup lang="ts">
import { useId } from 'vue'
import type { AssessmentItem } from '../content/model'
import { t } from '../lib/language'
import StudyText from './StudyText.vue'

defineProps<{ questions: Array<{ label: string; item: AssessmentItem }> }>()
const id = useId()
</script>

<template>
  <div v-if="questions.length" class="questions">
    <article
      v-for="({ label, item }, index) in questions"
      :key="item.id"
      :aria-labelledby="`${id}-${index}`"
    >
      <h3 :id="`${id}-${index}`" class="eyebrow">{{ label }}</h3>
      <p class="prompt"><StudyText :text="item.prompt" /></p>

      <ol v-if="item.type === 'multiple-choice'" type="A" :aria-label="t('Choices')">
        <li v-for="option in item.options" :key="option"><StudyText :text="option" /></li>
      </ol>
      <ul v-else-if="item.type === 'order'" :aria-label="t('Items to arrange')">
        <li v-for="option in item.options" :key="option"><StudyText :text="option" /></li>
      </ul>

      <details>
        <summary :aria-describedby="`${id}-${index}`">
          <span class="show">{{ t('Show answer') }}</span>
          <span class="hide">{{ t('Hide answer') }}</span>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <path
              d="m3 6 5 5 5-5"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
        </summary>
        <div class="answer">
          <template v-if="item.type === 'order'">
            <strong>{{ t('Correct order') }}</strong>
            <ol>
              <li v-for="(step, i) in item.correctOrder" :key="i"><StudyText :text="step" /></li>
            </ol>
          </template>
          <template v-else-if="item.type === 'text' && item.acceptedAnswers.length > 1">
            <strong>{{ t('Accepted answers') }}</strong>
            <ul>
              <li v-for="answer in item.acceptedAnswers" :key="answer">
                <StudyText :text="answer" />
              </li>
            </ul>
          </template>
          <strong v-else>
            <StudyText
              :text="item.type === 'text' ? item.acceptedAnswers[0]! : item.correctAnswer"
            />
          </strong>
          <p><StudyText :text="item.explanation" /></p>
        </div>
      </details>
    </article>
  </div>
</template>

<style scoped>
.questions {
  min-width: 0;
  overflow-wrap: anywhere;
}
article + article {
  margin-top: 12px;
  padding-top: 22px;
  border-top: 1px solid var(--color-border);
}
.prompt {
  margin: 8px 0 4px;
  color: var(--color-heading);
  font-weight: 600;
  line-height: 1.55;
}
ol,
ul {
  padding-inline-start: 1.75rem;
  margin-block: 10px 4px;
}
li {
  padding-inline-start: 0.3rem;
}
li + li {
  margin-top: 6px;
}
li::marker {
  font-size: 0.85em;
  font-weight: 700;
  color: var(--color-text-muted);
}
summary {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-height: 44px;
  list-style: none;
  cursor: pointer;
  touch-action: manipulation;
  color: var(--color-accent);
  font-size: 0.875rem;
  font-weight: 700;
  border-radius: 6px;
}
summary::-webkit-details-marker,
details:not([open]) .hide,
details[open] .show {
  display: none;
}
details[open] svg {
  transform: rotate(180deg);
}
summary:hover {
  text-decoration: underline;
  text-underline-offset: 0.22em;
}
.answer {
  background: #edf6ef;
  color: var(--color-accent-strong);
  border-radius: 14px;
  padding: clamp(12px, 2vw, 18px);
}
.answer p {
  margin-top: 6px;
  color: var(--color-text);
}
</style>
