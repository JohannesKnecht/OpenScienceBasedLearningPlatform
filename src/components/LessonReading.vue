<script setup lang="ts">
import { computed } from 'vue'
import type { Lesson } from '../runtime/model'
import { t } from '../lib/language'
import { useLearningWorkspace } from '../lib/workspace'
import AssessmentRunner from './AssessmentRunner.vue'
import ExampleTrace from './ExampleTrace.vue'
import StudyText from './StudyText.vue'
import WorkedExample from './WorkedExample.vue'

// The explanation leaves out what stands elsewhere on the page of a lesson with small steps.
const props = defineProps<{ lesson: Lesson; explanation?: boolean }>()
const { catalog } = useLearningWorkspace()
const paragraphs = computed(() => props.lesson.sections.flatMap(section => section.body))
const examples = computed(() => (props.explanation ? [] : props.lesson.workedExamples))

// A voluntary check before reading never grants mastery or counts as practice.
const diagnostic = computed(() => {
  const bank = catalog.getAssessment(props.lesson.assessmentId)
  if (!bank?.diagnostic || props.explanation) return undefined
  return { ...bank, id: bank.diagnostic.id, items: [bank.diagnostic], passRule: { minCorrect: 1 } }
})
</script>

<template>
  <div class="reading">
    <details v-if="diagnostic">
      <summary>{{ t('Diagnostic') }}</summary>
      <AssessmentRunner
        :assessment="diagnostic"
        :submit-label="t('Check answer')"
        single-attempt
        hide-score
      />
    </details>

    <section v-if="explanation || !lesson.screens?.length">
      <h2 class="eyebrow">{{ t('The idea') }}</h2>
      <p v-if="lesson.tutorial?.primer"><StudyText :text="lesson.tutorial.primer" /></p>
      <p v-if="paragraphs[0]"><StudyText :text="paragraphs[0]" /></p>
    </section>

    <section v-if="!explanation && lesson.definitions.length">
      <h2 class="eyebrow">{{ t('Key terms') }}</h2>
      <dl>
        <div v-for="(entry, i) in lesson.definitions" :key="i">
          <dt><StudyText :text="entry.term" /></dt>
          <dd><StudyText :text="entry.meaning" /></dd>
        </div>
      </dl>
    </section>
    <p v-for="(paragraph, i) in paragraphs.slice(1)" :key="i">
      <StudyText :text="paragraph" />
    </p>

    <template v-if="lesson.tutorial">
      <section class="insight">
        <h2>{{ t('How to think about it') }}</h2>
        <p><StudyText :text="lesson.tutorial.insight" /></p>
      </section>
      <WorkedExample :example="lesson.tutorial" guided />
    </template>

    <section v-for="example in examples" :key="example.id" class="worked">
      <h2 class="eyebrow">{{ t('Worked example') }}</h2>
      <p class="prompt"><StudyText :text="example.prompt" /></p>
      <ExampleTrace
        v-if="example.trace?.length"
        :example="example"
      />
      <ol v-else>
        <li v-for="(step, i) in example.steps" :key="i">
          <StudyText :text="step" />
        </li>
      </ol>
    </section>
  </div>
</template>

<style scoped>
.reading, section, dl {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
}
.reading {
  gap: 20px;
  line-height: 1.65;
  overflow-wrap: anywhere;
}
details, dl > div {
  padding: 12px 16px;
  background: var(--color-surface-subtle);
  border-radius: 12px;
}
summary {
  color: var(--color-accent);
  cursor: pointer;
  font-weight: 650;
}
details[open] summary {
  margin-bottom: 14px;
}
dt, .prompt {
  color: var(--color-heading);
  font-weight: 700;
}
.insight {
  padding-inline-start: 16px;
  border-inline-start: 3px solid var(--color-accent);
  gap: 4px;
}
.insight h2 {
  font-size: 1rem;
  color: var(--color-accent);
}
.worked {
  border-top: 1px solid var(--color-border);
  padding-top: 20px;
}
ol {
  padding-inline-start: 1.5rem;
}
li + li {
  margin-top: 10px;
}
li::marker {
  font-weight: 700;
  color: var(--color-accent);
}
</style>
