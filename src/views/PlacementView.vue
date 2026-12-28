<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, shallowRef } from 'vue'
import { RouterLink } from 'vue-router'
import AiLabel from '../components/AiLabel.vue'
import { baseIdOf } from '../lib/goals'
import { t } from '../lib/language'
import { gradePlacement, type Placement } from '../lib/placement'
import { nextLesson } from '../lib/round'
import { useLearningWorkspace } from '../lib/workspace'

const workspace = useLearningWorkspace()
const { catalog, content, progress, session } = workspace
const heading = ref<HTMLElement>()
const loading = ref(false)
const failed = ref<'load' | 'save'>()
const at = ref(0)
const picks = ref<Record<string, number>>(Object.create(null))
// Preserve the verified test and its original graded array through confirmation.
const test = shallowRef<Placement>()
const result = shallowRef<{ ids: string[]; passed: number; total: number }>()
const saved = shallowRef<string[]>()
let digest: string | undefined
let gone = false
onUnmounted(() => { gone = true })

const questions = computed(() => test.value?.sections.flatMap((part, i) =>
  part.questions.map(({ id, prompt, options }) => ({ id, prompt, options, section: i + 1 })),
) ?? [])
const current = computed(() => questions.value[at.value])
const proposed = computed(() => result.value?.ids.filter(id =>
  !progress.isLessonKnown(id),
) ?? [])
const lessons = computed(() => (saved.value ?? proposed.value).map(id => catalog.getLesson(id)!))
const summary = computed(() => {
  const n = lessons.value.length
  if (!n) return t('No new lessons to skip.')
  if (saved.value) return n === 1 ? t('You skipped one lesson.') : t('You skipped {n} lessons.', { n })
  return n === 1 ? t('You can skip one lesson.') : t('You can skip {n} lessons.', { n })
})
const next = computed(() => {
  const key = nextLesson(workspace)
  const id = key && baseIdOf(workspace, key)
  return id && progress.isLessonUnlocked(id) && !progress.isLessonKnown(id)
    ? catalog.getLesson(id)
    : undefined
})

async function focusStep() {
  await nextTick()
  if (!heading.value) return
  heading.value.focus({ preventScroll: true })
  window.scrollTo({ top: 0 })
}

async function start() {
  if (loading.value || !content?.placementDigest) return
  loading.value = true
  failed.value = undefined
  digest = content.placementDigest
  try {
    session.begin()
    const loaded = await content.loadPlacement()
    if (gone) return
    if (content.placementDigest !== digest) throw Error()
    test.value = loaded
  } catch {
    failed.value = 'load'
  } finally {
    loading.value = false
  }
  if (!gone) await focusStep()
}

function move(by: -1 | 1) {
  const question = current.value
  if (!test.value || !question || (by < 0 && !at.value)) return
  if (by > 0 && picks.value[question.id] === undefined) return
  if (at.value + by < questions.value.length) {
    at.value += by
  } else {
    const ids = gradePlacement(test.value, picks.value)
    const covered = new Set(ids)
    const sections = test.value.sections
    const passed = sections.filter(part => part.covers.every(id => covered.has(id))).length
    result.value = { ids, passed, total: sections.length }
    picks.value = Object.create(null)
    test.value = undefined
  }
  void focusStep()
}

function confirm() {
  if (!result.value || saved.value || !proposed.value.length) return
  const changes = proposed.value
  if (digest && content?.placementDigest === digest && !content.state.readOnly &&
      progress.recordPlacement(result.value.ids)) {
    saved.value = changes
    failed.value = undefined
  } else {
    failed.value = 'save'
  }
  void focusStep()
}
</script>

<template>
  <article class="placement panel">
    <div class="head">
      <h1 class="page-title">{{ t('Placement test') }}</h1>
      <AiLabel />
    </div>
    <template v-if="!content?.placementDigest">
      <h2 data-placement-unavailable>{{ t('Not yet available for the current content') }}</h2>
      <p>{{ t('Read any published lesson. The knowledge graph shows where you can start learning.') }}</p>
      <div class="actions">
        <RouterLink class="ui-button primary" to="/courses">{{ t('Browse courses') }}</RouterLink>
        <RouterLink class="ui-button" to="/graph">{{ t('Knowledge graph') }}</RouterLink>
      </div>
    </template>

    <section v-else-if="result" class="just-asked" data-placement-result>
      <p class="eyebrow">{{ t('Sections passed · {n} of {total}', { n: result.passed, total: result.total }) }}</p>
      <h2 ref="heading" tabindex="-1" :data-placement-saved="saved ? '' : undefined">{{ summary }}</h2>
      <ul v-if="lessons.length" class="lessons" tabindex="0" :aria-label="t('Lessons')">
        <li v-for="lesson in lessons" :key="lesson.id" :data-placement-lesson="lesson.id">
          <span class="muted">{{ catalog.getCourse(lesson.moduleId)?.title }}</span>
          {{ lesson.title }}
        </li>
      </ul>
      <p v-if="!saved && !lessons.length">{{ t('Your progress is unchanged.') }}</p>
      <p v-else-if="!saved">{{ t('Only the listed lessons will be skipped. You can still read and practise them.') }}</p>
      <p v-if="failed === 'save'" role="alert" data-placement-error>
        {{ t('Could not apply this result. Your progress is unchanged.') }}
      </p>
      <div class="actions">
        <template v-if="!saved && lessons.length">
          <button type="button" class="ui-button primary" data-placement-confirm @click="confirm">
            {{ t('Apply result') }}
          </button>
          <RouterLink class="ui-button" to="/learn">{{ t('Leave without saving') }}</RouterLink>
        </template>
        <RouterLink v-else-if="next" class="ui-button primary"
          :to="{ name: 'course', params: { courseId: next.moduleId }, query: { view: 'lessons', lesson: next.id } }">
          {{ t('Continue with “{title}”', { title: next.title }) }}
        </RouterLink>
        <RouterLink v-else class="ui-button primary" to="/learn">{{ t('← Start page') }}</RouterLink>
        <RouterLink class="ui-button" to="/graph" data-placement-graph>{{ t('Knowledge graph') }}</RouterLink>
      </div>
    </section>

    <section v-else-if="test && current" data-placement-question>
      <p v-if="test.english" id="placement-language" class="muted" role="note">{{ t('This test is in English.') }}</p>
      <div class="step">
        <p class="eyebrow">{{ t('Section {n} of {total}', { n: current.section, total: test.sections.length }) }}</p>
        <h2 ref="heading" tabindex="-1"
          :aria-describedby="test.english && !at ? 'placement-language placement-prompt' : 'placement-prompt'">
          {{ t('Question {n} of {total}', { n: at + 1, total: questions.length }) }}
        </h2>
        <progress :value="at + 1" :max="questions.length" aria-hidden="true" />
      </div>
      <fieldset :key="current.id" :lang="test.english ? 'en' : undefined">
        <legend id="placement-prompt">{{ current.prompt }}</legend>
        <label v-for="(option, index) in current.options" :key="index">
          <input v-model="picks[current.id]" type="radio" name="placement" :value="index" autocomplete="off" />
          <span>{{ option }}</span>
        </label>
      </fieldset>
      <div class="actions">
        <button v-if="at" type="button" class="ui-button" @click="move(-1)">{{ t('Previous') }}</button>
        <button type="button" class="ui-button primary" data-placement-next
          :disabled="picks[current.id] === undefined" @click="move(1)">
          {{ at + 1 === questions.length ? t('See result') : t('Next question →') }}
        </button>
        <RouterLink class="cancel" to="/learn">{{ t('Cancel') }}</RouterLink>
      </div>
    </section>

    <template v-else>
      <h2 ref="heading" tabindex="-1">{{ t('You can skip what you know.') }}</h2>
      <p>{{ t('Answer every question in a section correctly to skip the lessons it covers. The test awards no XP.') }}</p>
      <p class="muted">{{ t('Starting the test opens your progress in this browser. You decide whether to save the result. Your answers are discarded when you finish or leave.') }}</p>
      <p v-if="failed === 'load'" role="alert" data-placement-error>
        {{ t('The test could not be loaded or verified. Please try again.') }}
      </p>
      <p v-if="loading" role="status">{{ t('Loading test…') }}</p>
      <div class="actions">
        <button type="button" class="ui-button primary" data-placement-start :disabled="loading" @click="start">
          {{ failed ? t('Try again') : t('Start test') }}
        </button>
        <RouterLink class="ui-button" to="/graph">{{ t('Knowledge graph') }}</RouterLink>
      </div>
    </template>
  </article>
</template>

<style scoped>
.placement {
  max-width: 42rem;
  margin: 0 auto;
  padding: clamp(18px, 4vw, 36px);
  overflow-wrap: anywhere;
}
.placement, section, .step {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 16px;
}
.head {
  display: flex;
  align-items: center;
  gap: 12px;
}
.page-title {
  margin: 0;
}
h2 {
  font-size: clamp(19px, 4vw, 23px);
}
.step {
  gap: 6px;
}
progress {
  width: 100%;
  height: 10px;
  accent-color: var(--color-accent);
}
fieldset {
  min-inline-size: 0;
  border: none;
  padding: 0;
}
legend {
  max-width: 100%;
  padding: 0;
  font-size: 17px;
  font-weight: 650;
}
label {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 48px;
  border: 1px solid var(--color-border);
  border-radius: 13px;
  margin-top: 10px;
  padding: 10px 14px;
  cursor: pointer;
}
input {
  flex: none;
  width: 19px;
  height: 19px;
  accent-color: var(--color-accent);
}
label:hover, label:has(:checked) {
  background: var(--color-surface-subtle);
  border-color: var(--color-accent);
}
.lessons {
  list-style: none;
  padding: 0;
  max-height: 35svh;
  overflow: auto;
  border-block: 1px solid var(--color-border);
}
li {
  padding: 9px 0;
  font-weight: 650;
}
li + li {
  border-top: 1px solid var(--color-border);
}
li span {
  display: block;
  font-size: 13px;
  font-weight: 450;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}
.cancel {
  display: inline-flex;
  align-items: center;
  margin-left: auto;
  min-height: 44px;
}
@media (max-width: 440px) {
  .ui-button {
    flex: 1 1 auto;
  }
}
</style>
