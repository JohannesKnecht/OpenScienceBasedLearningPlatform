<script setup lang="ts">
import { computed } from 'vue'
import type { Lesson } from '../content/model'
import StudyText from './StudyText.vue'

const props = defineProps<{ lesson: Lesson }>()
const examples = computed(() =>
  props.lesson.workedExamples.map((example) => ({
    id: example.id,
    prompt: example.prompt,
    steps: Array.from(
      { length: Math.max(example.steps.length, example.trace?.length ?? 0) },
      (_, i) => ({ explanation: example.steps[i], trace: example.trace?.[i] }),
    ),
  })),
)
const resources = computed(() =>
  [props.lesson.metadata.project, props.lesson.metadata.source].filter(
    (link): link is NonNullable<typeof link> => !!link?.url.startsWith('https://'),
  ),
)
</script>

<template>
  <div class="material">
    <div class="objective">
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <circle cx="11" cy="13" r="9" />
        <circle cx="11" cy="13" r="4.5" />
        <path d="M11 13 22 2m-5 5V3m0 4h4" />
      </svg>
      <div>
        <h3 class="eyebrow">Learning objective</h3>
        <p><StudyText :text="lesson.objective" /></p>
      </div>
    </div>
    <p v-if="lesson.summary && lesson.summary !== lesson.objective">
      <StudyText :text="lesson.summary" />
    </p>

    <section v-if="lesson.definitions.length">
      <h3>Key terms</h3>
      <dl class="terms">
        <div v-for="definition in lesson.definitions" :key="definition.term">
          <dt><StudyText :text="definition.term" /></dt>
          <dd><StudyText :text="definition.meaning" /></dd>
        </div>
      </dl>
    </section>

    <section v-for="section in lesson.sections" :key="section.id">
      <h3><StudyText :text="section.title" /></h3>
      <p v-for="(line, i) in section.body" :key="i"><StudyText :text="line" /></p>
      <div v-if="section.checkpoint" class="checkpoint">
        <strong>Checkpoint</strong>
        <p><StudyText :text="section.checkpoint" /></p>
      </div>
    </section>

    <section v-for="(example, index) in examples" :key="example.id">
      <h3>
        Worked example<span v-if="examples.length > 1"> {{ index + 1 }}</span>
      </h3>
      <p class="prompt"><StudyText :text="example.prompt" /></p>
      <ol class="steps">
        <li v-for="(step, i) in example.steps" :key="i">
          <span class="number" aria-hidden="true">{{ i + 1 }}</span>
          <div>
            <template v-if="step.trace">
              <strong><StudyText :text="step.trace.instruction" /></strong>
              <p class="label"><StudyText :text="step.trace.label" /></p>
              <dl class="outcomes">
                <div>
                  <dt>Expected result</dt>
                  <dd><StudyText :text="step.trace.result" /></dd>
                </div>
                <div>
                  <dt>Alternative</dt>
                  <dd><StudyText :text="step.trace.alternative" /></dd>
                </div>
              </dl>
            </template>
            <p v-if="step.explanation"><StudyText :text="step.explanation" /></p>
          </div>
        </li>
      </ol>
    </section>

    <footer v-if="resources.length">
      <h3>Further reading</h3>
      <a
        v-for="link in resources"
        :key="link.url"
        :href="link.url"
        target="_blank"
        rel="noopener noreferrer"
      >
        <StudyText :text="link.label" />
        <svg
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linejoin="round"
          stroke-linecap="round"
          aria-hidden="true"
        >
          <path d="M5 15 15 5M6 5h9v9" />
        </svg>
      </a>
    </footer>
  </div>
</template>

<style scoped>
.material {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 22px;
  min-width: 0;
  overflow-wrap: anywhere;
  line-height: 1.65;
}
h3:not(.eyebrow) {
  font-size: 18px;
  margin-bottom: 10px;
}
.objective {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 14px;
  background: #e6f5eb;
  border-radius: 14px;
}
.objective svg {
  flex: none;
  width: 23px;
  color: var(--color-accent);
}
.eyebrow {
  color: var(--color-accent-strong);
  margin: 4px 0;
}
.terms,
.outcomes {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr));
  gap: 8px;
  font-size: 14px;
}
dl > div {
  padding: 10px 13px;
  background: #f3f6f2;
  border-radius: 12px;
}
dt,
strong {
  font-weight: 730;
  color: var(--color-heading);
}
p + p {
  margin-top: 12px;
}
.checkpoint {
  margin-top: 12px;
  background: #fff6dd;
  border-radius: 12px;
  padding: 10px 14px;
}
.prompt {
  font-weight: 620;
}
.steps {
  list-style: none;
  padding: 0;
}
.steps li {
  display: grid;
  grid-template-columns: 26px minmax(0, 1fr);
  gap: 10px;
  padding-block: 16px;
}
.steps li + li,
footer {
  border-top: 1px solid var(--color-border);
}
.steps li:last-child {
  padding-bottom: 0;
}
.number {
  display: grid;
  place-items: center;
  height: 26px;
  background: var(--color-accent);
  color: white;
  font-size: 13px;
  font-weight: 740;
  border-radius: 50%;
}
.label {
  color: var(--color-text-soft);
  font-size: 14px;
}
.outcomes {
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 10rem), 1fr));
  margin: 8px 0 10px;
}
.outcomes div:first-child {
  background: #e6f5eb;
  color: var(--color-accent-strong);
}
.outcomes dt {
  font-size: 12px;
}
footer {
  padding-top: 16px;
}
footer a {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 42px;
  font-weight: 660;
  font-size: 14px;
}
footer svg {
  width: 16px;
  flex: none;
}
</style>
