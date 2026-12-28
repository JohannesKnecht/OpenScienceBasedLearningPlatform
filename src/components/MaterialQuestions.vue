<script setup lang="ts">
import { useId } from 'vue'
import type { AssessmentItem, Question } from '../runtime/model'
import { tex } from '../lib/formula'
import { t } from '../lib/language'
import { itemsOf, kindOf, surprises } from '../lib/questions'
import { mixed, shuffled } from '../lib/screens'
import LessonFigure from './LessonFigure.vue'
import LessonQuestion from './LessonQuestion.vue'
import StudyText from './StudyText.vue'

defineProps<{ showSolution?: boolean; questions: Array<{ label: string; item: AssessmentItem }> }>()
const id = useId()

const arrived = ({ item }: { item: AssessmentItem }) => item.type !== 'problem' || !!item.question

type Problem = Extract<AssessmentItem, { type: 'problem' }>
const mixOf = ({ prompt, question }: Problem) => shuffled(prompt, question)

function offered(item: Problem) {
  const { choices, pairs, from, tap } = item.question
  const mix = mixOf(item)
  if (choices) return mix.map((i) => choices[i]![0])
  if (pairs) return [...pairs.map(([left]) => left), ...mix.map((i) => pairs[i]![1])]
  if (from) return tap ? [] : from
  const { as } = item.question
  const items = itemsOf(item.question).map((tile) => {

    if (as && as !== 'math') return '`' + tile + '`'
    return as ? tex(tile) : tile
  })
  return mix.map((i) => items[i]!)
}
const labelOf = ({ pairs, choices, from }: Question) => {
  if (choices || from) return t('Choices')
  return pairs ? t('Items to join') : t('Items to arrange')
}

function solved(question: Question): Question {
  const { figure, ...rest } = question
  const acted = ['tap', 'switch', 'place', 'make'].includes(kindOf(question)!)
  const { choices } = question
  return {
    ...rest,
    ...(choices && { choices: choices.slice(0, 1) }),
    ...((acted || surprises(question)) && { figure }),
  }
}
</script>

<template>
  <div v-if="questions.length" class="questions">
    <article
      v-for="({ label, item }, index) in questions.filter(arrived)"
      :key="item.id"
      :aria-labelledby="`${id}-${index}`"
    >
      <h3 :id="`${id}-${index}`" class="task-heading">
        <span v-if="questions.length > 1" class="task-number" aria-hidden="true">{{ index + 1 }}</span>
        <span>{{ label }}</span>
      </h3>
      <LessonFigure
        v-if="item.type === 'problem' && item.question.figure"
        :figure="item.question.figure"
        open
      />
      <p :id="`${id}-${index}-prompt`" class="prompt"><StudyText :text="item.prompt" /></p>

      <ol v-if="item.type === 'multiple-choice'" type="A" :aria-label="t('Choices')">
        <li v-for="option in mixed(item.id, item.options)" :key="option">
          <StudyText :text="option" />
        </li>
      </ol>
      <ul v-else-if="item.type === 'order'" :aria-label="t('Items to arrange')">
        <li v-for="option in item.options" :key="option"><StudyText :text="option" /></li>
      </ul>
      <template v-else-if="item.type === 'problem'">
        <table v-if="item.question.fill" :aria-labelledby="`${id}-${index}-prompt`">
          <thead v-if="item.question.fill.head">
            <tr>
              <th v-for="(name, x) in item.question.fill.head" :key="x" scope="col">
                <StudyText :text="name" />
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(cells, y) in item.question.fill.rows" :key="y">
              <td v-for="(cell, x) in cells" :key="x">
                <StudyText v-if="typeof cell === 'string'" :text="cell" />
                <span v-else role="img" :aria-label="t('Empty box')">?</span>
              </td>
            </tr>
          </tbody>
        </table>
        <component
          :is="item.question.choices ? 'ol' : 'ul'"
          v-if="offered(item).length"
          :type="item.question.choices ? 'A' : undefined"
          :aria-label="labelOf(item.question)"
        >
          <li v-for="(option, i) in offered(item)" :key="i"><StudyText :text="option" /></li>
        </component>
      </template>

      <details :open="showSolution">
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
          <LessonQuestion
            v-if="item.type === 'problem'"
            :question="solved(item.question)"
            :label="`${id}-${index}-prompt`"
            :asked="item.prompt"
            :mix="item.question.choices ? [0] : mixOf(item)"
            solved
          />
          <template v-else-if="item.type === 'order'">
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
article {
  padding-block: clamp(18px, 2.5vw, 26px);
  min-width: 0;
}
article:first-child { padding-top: 6px; }
article:last-child { padding-bottom: 0; }
article + article { border-top: 2px solid #d5e5d9; }
.task-heading {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 14px;
  line-height: 1.4;
  color: var(--color-accent);
  letter-spacing: 0;
}
.task-number {
  display: grid;
  place-items: center;
  min-width: 28px;
  min-height: 28px;
  padding: 3px 6px;
  border-radius: 50%;
  background: #e3f2e7;
  font-variant-numeric: tabular-nums;
  font-size: 13px;
  font-weight: 750;
}
table {
  --code-space: pre-wrap;
  max-width: 100%;
  margin-block: 10px 4px;
  border-spacing: 4px;
}
th,
td {
  min-width: 48px;
  padding: 6px 10px;
  border-radius: 10px;
  background: var(--color-surface-subtle);
  text-align: center;
}
.answer .question {
  margin-bottom: 10px;
}
.prompt {
  margin: 10px 0;
  color: var(--color-heading);
  max-width: 70ch;
  font-size: clamp(15px, 1.6vw, 17px);
  font-weight: 610;
  line-height: 1.6;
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
  padding-inline: 12px;
  background: #eaf3ec;
  border-radius: 10px;
}
details { margin-top: 12px; }
details[open] summary { margin-bottom: 10px; }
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
  background: #f0f7ef;
  border-inline-start: 3px solid #438368;
  color: var(--color-accent-strong);
  border-radius: 14px;
  padding: clamp(12px, 2vw, 18px);
}
.answer p {
  margin-top: 6px;
  color: var(--color-text);
}
</style>
