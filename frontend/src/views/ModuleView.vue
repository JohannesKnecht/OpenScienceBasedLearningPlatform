<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import StudyText from '../components/StudyText.vue'
import SubjectArt from '../components/SubjectArt.vue'
import { useLearningWorkspace } from '../lib/workspace'

const { catalog, progress, session } = useLearningWorkspace()
const route = useRoute()
const router = useRouter()
const modules = catalog.curriculum.degreeModules ?? []
const unit = computed(() => modules.find((item) => item.id === route.params.id))
const field = computed(() => unit.value && catalog.getTrack(unit.value.fieldId))
const inSession = computed(() => route.query.session === 'active')
const showPrerequisites = globalThis.matchMedia?.('(min-width: 1050px)').matches ?? false
const selected = computed(
  () => !!unit.value && progress.progressState.selectedModules?.includes(unit.value.id),
)
const studied = computed(
  () => !!unit.value && progress.progressState.completedModules?.includes(unit.value.id),
)
const artwork: Record<string, string> = {
  'field-physics': 'physics-1',
  'field-math': 'calculus',
  'field-ee': 'electrical-engineering',
  'field-med': 'medicine',
  'field-me': 'mechanical-engineering',
}
const prerequisites = computed(() =>
  (unit.value?.requires ?? []).map((id) => {
    const course = catalog.getCourse(id)
    return {
      id,
      title: course?.title ?? modules.find((item) => item.id === id)?.title ?? id,
      to: course ? { name: 'graph', query: { course: id } } : { name: 'module', params: { id } },
    }
  }),
)
const nextModules = computed(() => {
  const current = unit.value
  return current
    ? modules
        .filter((item) => item.requires.includes(current.id))
        .sort((a, b) => a.semester - b.semester)
    : []
})

const prediction = ref('')
const canReveal = computed(() => !inSession.value || !!prediction.value.trim())
const revealed = ref(false)
const continuing = ref(false)
const answer = ref<HTMLTextAreaElement>()
const solution = ref<HTMLElement>()
const outcome = ref<HTMLElement>()

// The router reuses this view between modules. Only the study record persists.
watch(
  () => route.fullPath,
  () => {
    prediction.value = ''
    revealed.value = false
    continuing.value = false
  },
)

async function reveal() {
  if (!canReveal.value || revealed.value) return
  revealed.value = true
  await nextTick()
  solution.value?.focus({ preventScroll: true })
  solution.value?.scrollIntoView?.({ block: 'nearest' })
}

async function revise() {
  revealed.value = false
  await nextTick()
  answer.value?.focus()
}

async function finish() {
  if (!unit.value || !revealed.value || continuing.value) return
  if (!studied.value) progress.completeModule(unit.value.id)
  if (inSession.value) {
    continuing.value = true
    session.complete()
    await router.replace({ name: 'learn', query: { session: 'active' } })
    return
  }
  await nextTick()
  outcome.value?.focus({ preventScroll: true })
  outcome.value?.scrollIntoView?.({ block: 'nearest' })
}
</script>

<template>
  <article v-if="unit" :key="route.fullPath" class="module-page">
    <RouterLink class="back" :to="{ name: 'courses', query: { field: unit.fieldId } }">
      <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M17 10H3m6-6-6 6 6 6" /></svg>
      Back to {{ field?.title ?? 'courses' }}
    </RouterLink>
    <header class="banner" :data-field="unit.fieldId">
      <div class="meta">
        <span class="eyebrow">Semester {{ unit.semester }}</span>
        <span v-if="studied" class="studied"><span aria-hidden="true">✓</span> Studied</span>
      </div>
      <h1 class="page-title">{{ unit.title }}</h1>
      <SubjectArt
        class="art"
        :subject="artwork[unit.fieldId] ?? field?.courseIds[0] ?? unit.fieldId"
      />
      <button
        v-if="!inSession"
        class="ui-button plan"
        type="button"
        :aria-pressed="!!selected"
        @click="progress.toggleModule(unit.id)"
      >
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <path :d="selected ? 'M3 10h14' : 'M3 10h14M10 3v14'" />
        </svg>
        {{ selected ? 'Remove from study plan' : 'Add to study plan' }}
      </button>
    </header>

    <div class="study-grid">
      <details v-if="prerequisites.length" class="panel preparation" :open="showPrerequisites">
        <summary>Prerequisites ({{ prerequisites.length }})</summary>
        <RouterLink v-for="item in prerequisites" :key="item.id" class="resource" :to="item.to">
          {{ item.title }} <span aria-hidden="true">→</span>
        </RouterLink>
      </details>

      <div class="reading">
        <section class="panel lesson" aria-labelledby="lesson-title">
          <h2 id="lesson-title">
            <span class="step" aria-hidden="true">1</span> Lesson &amp; example
          </h2>
          <p><StudyText :text="unit.lesson" /></p>
          <details class="personal">
            <summary>Make your own example</summary>
            <label>
              Change one detail in the example. Which part of the reasoning still works?
              <textarea rows="3" placeholder="Optional notes for this visit" />
            </label>
          </details>
          <a
            v-if="unit.source.startsWith('https://')"
            class="reference"
            :href="unit.source"
            target="_blank"
            rel="noopener noreferrer"
          >
            {{
              unit.source.startsWith('https://en.wikipedia.org/')
                ? 'Background on Wikipedia'
                : 'Source and background'
            }}
            <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 15 15 5M6 5h9v9" /></svg>
          </a>
        </section>

        <section class="panel challenge" aria-labelledby="challenge-title">
          <h2 id="challenge-title">
            <span class="step" aria-hidden="true">2</span> Try it yourself
          </h2>
          <p><StudyText :text="unit.task" /></p>
          <form v-if="!revealed || prediction.trim()" @submit.prevent="reveal">
            <label for="prediction">Your prediction</label>
            <textarea
              id="prediction"
              ref="answer"
              v-model="prediction"
              rows="3"
              :required="inSession"
              :readonly="revealed"
              :placeholder="inSession ? 'What do you expect, and why?' : 'Optional in preview'"
            />
            <button v-if="!revealed" type="submit" class="ui-button primary" :disabled="!canReveal">
              Show worked solution
            </button>
          </form>
          <div v-if="revealed" ref="solution" tabindex="-1" class="comparison">
            <h3>Worked solution</h3>
            <p><StudyText :text="unit.solution" /></p>
            <p class="muted">
              Compare the steps with your reasoning. Which assumption mattered most?
            </p>
            <div class="actions">
              <button
                v-if="!studied || inSession"
                class="ui-button primary"
                type="button"
                :disabled="continuing"
                @click="finish"
              >
                {{ inSession ? 'Mark as studied & continue' : 'Mark as studied' }}
              </button>
              <button class="ui-button" type="button" @click="revise">
                {{ prediction.trim() ? 'Revise prediction' : 'Try a prediction' }}
              </button>
            </div>
          </div>
        </section>

        <section
          v-if="studied && !inSession"
          ref="outcome"
          class="panel outcome"
          tabindex="-1"
          aria-labelledby="study-status"
        >
          <h2 id="study-status">Self-check complete</h2>
          <p class="muted">You marked this module as studied after reviewing the solution.</p>
          <h3 v-if="nextModules.length">Build on this module</h3>
          <RouterLink
            v-for="item in nextModules"
            :key="item.id"
            class="resource"
            :to="{ name: 'module', params: { id: item.id } }"
          >
            {{ item.title }} <span aria-hidden="true">→</span>
          </RouterLink>
          <RouterLink class="resource" :to="{ name: 'learn' }"
            >Today’s plan <span aria-hidden="true">→</span></RouterLink
          >
        </section>
      </div>

      <section class="panel recall" aria-labelledby="recall-title">
        <h2 id="recall-title">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <rect x="3" y="9" width="18" height="12" rx="3" />
            <path d="M5 6h14M8 3h8" />
          </svg>
          Recall cards
        </h2>
        <p class="muted">
          Try each question before opening it. Previews leave your review schedule unchanged.
        </p>
        <details v-for="[front, back] in unit.cards" :key="front" class="card">
          <summary><StudyText :text="front" /></summary>
          <p><StudyText :text="back" /></p>
        </details>
        <p class="schedule" aria-live="polite">
          {{
            selected
              ? 'Learn schedules these cards with FSRS and introduces one new card a day across your plan.'
              : 'Add this module to your study plan for spaced reviews in Learn.'
          }}
        </p>
      </section>
    </div>
  </article>
  <section v-else class="module-page">
    <h1 class="page-title">Module unavailable</h1>
    <RouterLink to="/courses">Browse courses</RouterLink>
  </section>
</template>

<style scoped>
.module-page {
  --inset: clamp(18px, 2.2vw, 28px);
  display: grid;
  gap: 18px;
  max-width: 64rem;
  margin-inline: auto;
  overflow-wrap: anywhere;
}
.back,
.resource,
.meta,
.studied,
.actions,
h2 {
  display: flex;
  align-items: center;
  gap: 10px;
}
.back,
.resource,
.reference {
  font-size: 14px;
  font-weight: 680;
  text-decoration: none;
}
.back {
  justify-self: start;
  min-height: 36px;
}
.back:hover,
.resource:hover,
.reference:hover {
  text-decoration: underline;
}
.back svg,
.reference svg,
.plan svg,
.recall svg {
  width: 18px;
  flex: none;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.9;
  stroke-linejoin: round;
  stroke-linecap: round;
}
.banner {
  display: grid;
  align-items: center;
  grid-template-columns: minmax(0, 1fr) clamp(94px, 16%, 158px);
  gap: 8px 20px;
  padding: var(--inset);
  border-radius: var(--radius-card);
  background: #d6f5df;
}
.banner[data-field='field-physics'],
.banner[data-field='field-chem'] {
  background: #dfedff;
}
.banner[data-field='field-cs'],
.banner[data-field='field-math'] {
  background: #eae5ff;
}
.banner[data-field='field-ee'] {
  background: #ffedc8;
}
.banner[data-field='field-med'] {
  background: #ffe4e7;
}
.meta {
  flex-wrap: wrap;
  gap: 6px 12px;
}
.eyebrow {
  color: #355248;
}
.studied {
  background: #ffffffc9;
  border-radius: 20px;
  color: var(--color-accent);
  font-weight: 740;
  font-size: 12px;
  padding: 3px 10px;
  gap: 5px;
}
.page-title {
  margin: 0;
  font-size: clamp(26px, 3.2vw, 40px);
  text-wrap: balance;
}
.art {
  width: 100%;
  grid-column: 2;
  grid-row: 1 / 4;
}
.plan {
  justify-self: start;
  margin-top: 6px;
  border-color: #20362922;
  color: var(--color-accent-strong);
}
.study-grid,
.reading {
  display: grid;
  gap: 18px;
  min-width: 0;
  align-content: start;
}
.panel {
  padding: var(--inset);
  min-width: 0;
}
h2 {
  font-size: 20px;
  margin-bottom: 12px;
}
h3 {
  font-size: 16px;
  margin-bottom: 8px;
}
.step {
  display: grid;
  place-items: center;
  background: #e2f5eb;
  border-radius: 50%;
  font-size: 14px;
  color: var(--color-accent-strong);
  width: 30px;
  height: 30px;
  flex: none;
}
.reading {
  font-size: 16px;
  line-height: 1.75;
}
.reference {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-top: 10px;
  font-size: 13px;
}
.personal {
  margin-top: 16px;
  border-top: 1px solid var(--color-border);
  padding-top: 4px;
}
.preparation {
  padding-block: 7px;
}
.preparation summary {
  color: var(--color-heading);
}
summary {
  display: flex;
  align-items: center;
  min-height: 44px;
  padding-block: 9px;
  font-weight: 670;
  font-size: 14px;
  gap: 10px;
  cursor: pointer;
  list-style: none;
}
summary::-webkit-details-marker {
  display: none;
}
summary::after {
  content: '+';
  margin-left: auto;
  font-size: 20px;
  font-weight: 500;
  color: var(--color-accent);
}
details[open] summary::after {
  content: '−';
}
.resource {
  justify-content: space-between;
  min-height: 44px;
  padding: 8px 0;
}
.resource + .resource,
.card {
  border-top: 1px solid var(--color-border);
}
.muted,
.schedule {
  font-size: 14px;
  line-height: 1.55;
}
.recall svg {
  color: var(--color-accent);
  width: 22px;
}
.recall .muted {
  margin-bottom: 14px;
}
.card p,
.schedule {
  border-radius: 12px;
  padding: 12px;
  background: #ecf7ee;
  color: var(--color-accent-strong);
}
.card p {
  margin-bottom: 12px;
  font-size: 14px;
}
.schedule {
  margin-top: 12px;
  font-weight: 600;
  font-size: 13px;
}
form {
  display: grid;
  gap: 8px;
  margin-top: 16px;
  justify-items: start;
}
label {
  font-weight: 680;
  font-size: 14px;
}
textarea {
  display: block;
  background: #fafbf9;
  color: var(--color-heading);
  font-size: 16px;
  line-height: 1.5;
  font-weight: 500;
  padding: 12px;
  border: 1px solid #becdc3;
  border-radius: 13px;
  resize: vertical;
  width: 100%;
  margin-bottom: 4px;
}
textarea[readonly] {
  background: #f3f5f2;
}
.ui-button:disabled {
  cursor: default;
  background: #e9eee9;
  border-color: var(--color-border);
  color: var(--color-text-muted);
  box-shadow: none;
}
.comparison {
  padding: 18px;
  background: #edf7ee;
  border-radius: 16px;
  margin-top: 14px;
}
.actions {
  flex-wrap: wrap;
  margin-top: 14px;
}
.comparison .muted,
.outcome h3 {
  margin-top: 16px;
}
.outcome {
  border-color: #add8bc;
}
@media (min-width: 1050px) {
  .study-grid {
    grid-template-columns: minmax(0, 1fr) minmax(17rem, 33%);
    grid-template-rows: auto 1fr;
    align-items: start;
  }
  .reading {
    grid-column: 1;
    grid-row: 1 / 3;
  }
  .preparation,
  .recall {
    grid-column: 2;
    padding: 20px;
  }
  .preparation summary {
    font-size: 18px;
    padding-top: 0;
  }
}
@media (max-width: 600px) {
  .module-page,
  .study-grid,
  .reading {
    gap: 12px;
  }
  .banner {
    grid-template-columns: minmax(0, 1fr) 64px;
    column-gap: 8px;
  }
  .art {
    grid-row: 1;
    max-height: 50px;
  }
  .page-title,
  .plan {
    grid-column: 1 / -1;
  }
  .plan,
  .actions .ui-button,
  form .ui-button {
    width: 100%;
  }
  .reading {
    font-size: 15px;
  }
  .comparison {
    padding: 13px;
  }
  h2 {
    font-size: 18px;
  }
}
</style>
