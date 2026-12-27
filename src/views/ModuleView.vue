<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import BackLink from '../components/BackLink.vue'
import CourseChallenges from '../components/CourseChallenges.vue'
import CourseTabs from '../components/CourseTabs.vue'
import UnitReader from '../components/UnitReader.vue'
import type { CourseUnit } from '../runtime/model'
import { courseStatus, termName } from '../lib/programCourse'
import { t } from '../lib/language'
import MaterialFlashcards from '../components/MaterialFlashcards.vue'
import StudyText from '../components/StudyText.vue'
import { fieldArt } from '../components/SubjectArt.vue'
import CountHint from '../components/CountHint.vue'
import CourseHeader from '../components/CourseHeader.vue'
import { degreeCards } from '../lib/flashcardEngine'
import { goBack } from '../lib/goBack'
import { wayBack } from '../lib/round'
import { playRoute, solvedRows } from '../lib/smallLessons'
import { useLearningWorkspace } from '../lib/workspace'

const { catalog, progress, rounds } = useLearningWorkspace()
const route = useRoute()
const router = useRouter()
const modules = catalog.curriculum.degreeModules ?? []
const unit = computed(() => modules.find((item) => item.id === route.params.id))
const cards = computed(() => (unit.value ? degreeCards([unit.value]) : []))
const caseCards = computed(() => cards.value.filter((card) => card.id.startsWith('module:')))
const field = computed(() => unit.value && catalog.getTrack(unit.value.fieldId))
const inRound = computed(() => route.query.session === 'active')

const visiting = computed(() => wayBack(route))
const visited = computed(() =>
  visiting.value ? unit.value?.units?.find((row) => row.id === route.query.lesson) : undefined,
)

const focused = computed(() => inRound.value || !!visiting.value)
const showPrerequisites = globalThis.matchMedia?.('(min-width: 1050px)').matches ?? false
const selected = computed(
  () => !!unit.value && progress.progressState.selectedModules?.includes(unit.value.id),
)
const status = computed(() => unit.value && courseStatus(unit.value, progress.progressState))
const studied = computed(() => status.value?.caseStudied)
const divided = computed(() => unit.value?.units?.some((row) => row.size))

const longOpen = computed(() => {
  const rows = solvedRows(progress.progressState.solvedUnits)
  return unit.value?.units?.some(
    (row) => !row.size && !rows.get(unit.value!.id + ':' + row.id)?.whole,
  )
})
const tabs = computed(() => [
  { id: 'lessons', label: t('Lessons'), count: status.value?.total },
  {
    id: 'exercises',
    label: t('Exercises'),

    count: divided.value
      ? undefined
      : unit.value?.units?.reduce((n, u) => n + (u.review ? 2 : 1), 0),
  },
  {
    id: 'flashcards',
    label: t('Flashcards'),
    count: divided.value ? undefined : cards.value.length,
  },
  { id: 'challenges', label: t('Challenges'), count: 1 + (unit.value?.challenges?.length ?? 0) },
])
const view = computed(() => {
  if (!unit.value?.units) return 'challenges'
  if (visited.value) return 'lessons'
  if (inRound.value) return taught.value ? 'lessons' : 'challenges'
  if (route.query.view === 'challenges') return 'challenges'
  return tabs.value.find((t) => t.id === route.query.view)?.id ?? 'lessons'
})

const taught = shallowRef<CourseUnit>()
function ofRound() {
  const key = rounds.step()?.key
  return unit.value?.units?.find((row) => unit.value!.id + ':' + row.id === key)
}

function keepUnit(id: string) {
  if (visited.value || !inRound.value || !unit.value || taught.value?.id !== id) return
  progress.solveUnit(unit.value.id, id)
  rounds.taught(unit.value.id + ':' + id)
}
async function goOn() {
  if (visited.value) return goBack(router, visiting.value!.to)
  if (!inRound.value || continuing.value || !taught.value) return
  continuing.value = true
  await router.replace({ name: 'round' })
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
const pathAdded = computed(() => {
  const planned = new Set(progress.progressState.selectedModules)
  const lessons = new Set(progress.targetLessonIds.value)
  const seen = new Set<string>()
  function included(id: string): boolean {
    if (seen.has(id)) return true
    seen.add(id)
    const entry = modules.find((item) => item.id === id)
    return entry
      ? planned.has(id) && entry.requires.every(included)
      : catalog.getOrderedCourseLessons(id).every((lesson) => lessons.has(lesson.id))
  }
  return !!unit.value && included(unit.value.id)
})
const nextModules = computed(() => {
  const current = unit.value
  return current
    ? modules
        .filter((item) => item.requires.includes(current.id))
        .sort((a, b) => a.semester - b.semester)
    : []
})

const prediction = ref('')
const canReveal = computed(() => !inRound.value || !!prediction.value.trim())
const revealed = ref(false)
const continuing = ref(false)
const answer = ref<HTMLTextAreaElement>()
const solution = ref<HTMLElement>()
const outcome = ref<HTMLElement>()

watch(
  () => route.fullPath,
  () => {
    prediction.value = ''
    revealed.value = false
    continuing.value = false
    taught.value = inRound.value ? ofRound() : undefined
  },
  { immediate: true },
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
  if (inRound.value) {
    continuing.value = true
    rounds.taught('module:' + unit.value.id)
    await router.replace({ name: 'round' })
    return
  }
  await nextTick()
  outcome.value?.focus({ preventScroll: true })
  outcome.value?.scrollIntoView?.({ block: 'nearest' })
}
</script>

<template>
  <article v-if="unit" :key="route.fullPath" class="module-page">
    <RouterLink
      v-if="!focused"
      class="back"
      :to="{ name: 'courses', query: { field: unit.fieldId } }"
    >
      <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M17 10H3m6-6-6 6 6 6" /></svg>
      {{ field ? t('Back to {title}', { title: field.title }) : t('Back to courses') }}
    </RouterLink>
    <CourseHeader
      :title="unit.title"
      :eyebrow="termName(!!field?.grades, unit.semester)"
      :subject="field ? fieldArt(field) : unit.fieldId"
      :field="unit.fieldId"
      :goal="unit.outcome"
      :solved="status?.solved"
      :total="status?.total"
      :done="status?.done"
      :focused="focused"
      :selected="!!selected"
      @toggle="progress.toggleModule(unit.id)"
    >
      <RouterLink
        v-if="!focused && divided && status?.next"
        class="ui-button primary start"
        :to="playRoute(unit.id + ':' + status.next.id)"
        >{{
          status.solved
            ? t('Continue with “{title}”', { title: status.next.title })
            : t('Start with “{title}”', { title: status.next.title })
        }}</RouterLink
      >
      <RouterLink
        v-else-if="selected && !status?.done"
        class="ui-button primary start"
        to="/learn"
        >{{ t('Start learning') }}</RouterLink
      >
    </CourseHeader>
    <CourseTabs v-if="unit.units && !focused" class="views" :tabs="tabs" :current="view" />
    <CountHint v-if="!focused && longOpen && view === 'lessons'" :course="unit.id">{{
      t('You can read all lessons here.')
    }}</CountHint>
    <CourseChallenges
      v-if="unit.challenges && !focused && view === 'challenges'"
      :course-title="unit.title"
      :challenges="unit.challenges"
      :units="unit.units"
    />
    <div class="study-grid">
      <UnitReader
        v-if="view !== 'challenges'"
        :key="view"
        :course="unit"
        :view="view"
        :active-unit="visited ?? taught"
        :onward="visiting?.says"
        class="reading"
        @answered="keepUnit"
        @solved="goOn"
      />

      <details
        v-if="prerequisites.length && !focused"
        class="panel preparation"
        :open="showPrerequisites"
      >
        <summary>{{ t('Prerequisites ({n})', { n: prerequisites.length }) }}</summary>
        <button
          v-if="!pathAdded"
          class="ui-button plan"
          type="button"
          @click="progress.addCoursePath(unit.id)"
        >
          {{ t('Add course with all prerequisites') }}
        </button>
        <p v-else class="muted" role="status">
          {{ t('Full path added to your study plan.') }}
        </p>
        <RouterLink v-for="item in prerequisites" :key="item.id" class="resource" :to="item.to">
          {{ item.title }} <span aria-hidden="true">→</span>
        </RouterLink>
      </details>

      <div v-if="view === 'challenges'" class="reading">
        <p v-if="!inRound && unit.units" class="eyebrow">{{ t('Case study') }}</p>
        <section class="panel lesson" aria-labelledby="lesson-title">
          <h2 id="lesson-title">
            <span class="step" aria-hidden="true">1</span>
            {{ unit.caseTitle ?? t('Lesson & example') }}
          </h2>
          <p><StudyText :text="unit.lesson" /></p>
          <details class="personal">
            <summary>{{ t('Make your own example') }}</summary>
            <label>
              {{ t('Change one detail in the example. Which part of the reasoning still works?') }}
              <textarea rows="3" :placeholder="t('Optional notes for this visit')" />
            </label>
          </details>
        </section>

        <section class="panel challenge" aria-labelledby="challenge-title">
          <h2 id="challenge-title">
            <span class="step" aria-hidden="true">2</span> {{ t('Try it yourself') }}
          </h2>
          <p><StudyText :text="unit.task" /></p>
          <form v-if="!revealed || prediction.trim()" @submit.prevent="reveal">
            <label for="prediction">{{ t('Your prediction') }}</label>
            <textarea
              id="prediction"
              ref="answer"
              v-model="prediction"
              rows="3"
              :required="inRound"
              :readonly="revealed"
              :placeholder="inRound ? t('What do you expect, and why?') : t('Optional in preview')"
            />
            <button v-if="!revealed" type="submit" class="ui-button primary" :disabled="!canReveal">
              {{ t('Show worked solution') }}
            </button>
          </form>
          <div v-if="revealed" ref="solution" tabindex="-1" class="comparison">
            <h3>{{ t('Worked solution') }}</h3>
            <p><StudyText :text="unit.solution" /></p>
            <p class="muted">
              {{ t('Compare the steps with your reasoning. Which assumption mattered most?') }}
            </p>
            <div class="actions">
              <button
                v-if="!studied || inRound"
                class="ui-button primary"
                type="button"
                :disabled="continuing"
                @click="finish"
              >
                {{ inRound ? t('Mark as studied & continue') : t('Mark as studied') }}
              </button>
              <button class="ui-button" type="button" @click="revise">
                {{ prediction.trim() ? t('Revise prediction') : t('Try a prediction') }}
              </button>
            </div>
          </div>
        </section>

        <section
          v-if="studied && !focused"
          ref="outcome"
          class="panel outcome"
          tabindex="-1"
          aria-labelledby="study-status"
        >
          <h2 id="study-status">{{ t('Self-check complete') }}</h2>
          <p class="muted">
            {{ t('You marked the worked case as studied after reviewing the solution.') }}
          </p>
          <h3 v-if="nextModules.length">{{ t('Continue exploring') }}</h3>
          <RouterLink
            v-for="item in nextModules"
            :key="item.id"
            class="resource"
            :to="{ name: 'module', params: { id: item.id } }"
          >
            {{ item.title }} <span aria-hidden="true">→</span>
          </RouterLink>
          <RouterLink class="resource" :to="{ name: 'learn' }"
            >{{ t('Today’s plan') }} <span aria-hidden="true">→</span></RouterLink
          >
        </section>
      </div>

      <MaterialFlashcards
        v-if="view === 'challenges' && (!inRound || revealed)"
        class="panel recall"
        heading="h2"
        :cards="caseCards"
      >
        <p class="schedule" aria-live="polite">
          {{
            selected
              ? t('The app asks you about these cards again on later days.')
              : t(
                  'Add this topic to your study plan. Then the app asks you about it on later days.',
                )
          }}
        </p>
      </MaterialFlashcards>
      <aside v-if="unit.units && view !== 'challenges' && !focused" class="panel recall next">
        <h2>{{ t('Study plan') }}</h2>
        <p>
          {{
            selected
              ? t('These lessons are part of your daily rounds.')
              : t(
                  'Add this course. Then its lessons come in order, and the app asks about them later.',
                )
          }}
        </p>
        <RouterLink v-if="selected" class="ui-button primary" to="/learn">{{
          t('Start learning')
        }}</RouterLink>
        <RouterLink
          v-for="item in nextModules"
          :key="item.id"
          class="resource"
          :to="{ name: 'module', params: { id: item.id } }"
        >
          {{ item.title }} <span aria-hidden="true">→</span>
        </RouterLink>
      </aside>
    </div>
    <BackLink v-if="visiting" class="ui-button way-back" :to="visiting.to">{{
      visiting.says
    }}</BackLink>
  </article>
  <section v-else class="module-page">
    <h1 class="page-title">{{ t('Module unavailable') }}</h1>
    <RouterLink to="/courses">{{ t('Browse courses') }}</RouterLink>
  </section>
</template>

<style scoped>
.start,
.way-back {
  justify-self: start;
  min-height: 50px;
}
.next p {
  color: #34443f;
  line-height: 1.55;
  font-size: 15px;
}
.next .ui-button {
  margin-top: 14px;
  text-decoration: none;
}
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
.actions,
h2 {
  display: flex;
  align-items: center;
  gap: 10px;
}
.back,
.resource {
  font-size: 14px;
  font-weight: 680;
  text-decoration: none;
}
.back {
  justify-self: start;
  min-height: 36px;
}
.back:hover,
.resource:hover {
  text-decoration: underline;
}
.back svg {
  width: 18px;
  flex: none;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.9;
  stroke-linejoin: round;
  stroke-linecap: round;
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
.resource + .resource {
  border-top: 1px solid var(--color-border);
}
.muted,
.schedule {
  font-size: 14px;
  line-height: 1.55;
}
.schedule {
  border-radius: 12px;
  padding: 12px;
  background: #ecf7ee;
  color: var(--color-accent-strong);
  margin-top: 4px;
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
