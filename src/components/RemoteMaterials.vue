<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import type { AssessmentItem, Lesson } from '../runtime/model'
import type { Flashcard } from '../lib/flashcardEngine'
import { goalOf } from '../lib/abilities'
import { t } from '../lib/language'
import { practicePage } from '../lib/round'
import { playRoute } from '../lib/smallLessons'
import { useLearningWorkspace } from '../lib/workspace'
import AiLabel from './AiLabel.vue'
import AiNote from './AiNote.vue'
import EnglishNote from './EnglishNote.vue'
import LessonFigure from './LessonFigure.vue'
import LessonPrerequisites from './LessonPrerequisites.vue'
import MaterialFlashcards from './MaterialFlashcards.vue'
import MaterialQuestions from './MaterialQuestions.vue'
import MaterialReader from './MaterialReader.vue'
import StudyText from './StudyText.vue'
import WorkedExample from './WorkedExample.vue'

const props = defineProps<{
  courseId: string
  lesson: Lesson
  cards: Flashcard[]
  mode: string
  readingOnly?: boolean
}>()
const route = useRoute()
const { catalog, content, progress, session, untranslated } = useLearningWorkspace()
const key = props.courseId + ':' + props.lesson.id
const needsSteps = computed(() => !progress.isLessonUnlocked(props.lesson.id))
const state = ref<'loading' | 'ready' | 'failed'>('loading')

// This component only mounts inside the disclosure the learner opened.
async function load() {
  state.value = 'loading'
  const ok = content?.canOpen(key) && await content.load([key])
  state.value = ok && content?.canOpen(key) ? 'ready' : 'failed'
}
onMounted(load)

const deck = computed(() => state.value === 'ready'
  ? props.cards.filter(card => card.front.trim() && card.back.trim())
  : [])
const questions = computed(() => {
  const result: Array<{ label: string; item: AssessmentItem }> = []
  if (state.value !== 'ready') return result
  const lesson = props.lesson
  const check = catalog.getAssessment(lesson.assessmentId)
  const seen = new Set<string>()
  function add(label: string, item?: AssessmentItem) {
    if (!item?.prompt.trim() || seen.has(item.prompt)) return
    seen.add(item.prompt)
    result.push({ label, item })
  }
  check?.items.forEach((item, index) => add(t('Practice {n}', { n: index + 1 }), item))
  add(t('Written application'), check?.application)
  add(t('Diagnostic'), check?.diagnostic)
  lesson.definitions.forEach(({ question, answer, meaning }, i) => {
    if (question) add(t('Key terms'), {
      id: key + ':definition:' + i, skillId: lesson.id, prompt: question,
      type: 'text', acceptedAnswers: [answer ?? meaning], placeholder: '',
      explanation: answer && answer !== meaning ? meaning : '',
    })
  })
  lesson.reviews?.forEach(({ task, solution, ...question }, i) => {
    const base = { id: key + ':review:' + i, skillId: lesson.id, prompt: task, explanation: solution }
    add(t('Review'), question.answers && !question.figure && !question.literal && !question.replies
      ? { ...base, type: 'text', acceptedAnswers: question.answers, placeholder: '' }
      : { ...base, type: 'problem', question })
  })
  return result
})
const goal = computed(() => state.value === 'ready' && goalOf(props.lesson))
// Show the question and its solution in place, without a player or progress events.
const screens = computed(() => {
  const steps = props.lesson.screens ?? []
  return steps.map((step, i) => {
    const label = t('Step {n} of {total}', { n: i + 1, total: steps.length })
    const item: AssessmentItem | undefined = step.ask ? {
      id: key + ':screen:' + i, skillId: props.lesson.id, type: 'problem',
      prompt: step.ask, question: step, explanation: step.why ?? step.choices?.[0]?.[1] ?? '',
    } : undefined
    return { label, text: step.text, figure: step.figure, item }
  })
})
const part = computed(() => props.mode === 'lessons' && !props.readingOnly &&
  route.query.lesson === props.lesson.id && route.query.worked === '1' ? 'example' : props.mode)
// Use an actual solved task when the edition supplies no separate walkthrough.
const example = computed(() => {
  const step = screens.value.find(row => row.item?.explanation?.trim())
  if (step?.item) return { text: step.text, item: step.item }
  const task = questions.value.find(row => row.item.explanation?.trim()) ?? questions.value[0]
  return task ? { text: '', item: task.item } : undefined
})
const hasExample = computed(() => props.lesson.tutorial || props.lesson.workedExamples.length || example.value)
function material(view: string) {
  return { path: route.path, query: {
    ...route.query, prerequisite: undefined, lesson: props.lesson.id,
    view: view === 'example' ? 'lessons' : view, worked: view === 'example' ? '1' : undefined,
  } }
}
const prerequisites = computed(() => {
  const page = material('lessons')
  return { ...page, query: { ...page.query, prerequisite: '1' } }
})
</script>

<template>
  <p v-if="state === 'loading'" class="muted" role="status">{{ t('Loading texts…') }}</p>
  <div v-else-if="state === 'failed'" class="overview">
    <p>{{ t('Some texts could not be loaded. Check your connection.') }}</p>
    <button class="ui-button" type="button" @click="load">{{ t('Try again') }}</button>
  </div>
  <div v-else-if="content?.canOpen(key)" class="overview">
    <EnglishNote v-if="!untranslated?.has(courseId)" :entry="key" />
    <nav v-if="!readingOnly" class="materials" :aria-label="lesson.title">
      <RouterLink :to="material('lessons')" :aria-current="part === 'lessons' ? 'page' : undefined"
        data-material="lessons">{{ t('Lesson') }}</RouterLink>
      <RouterLink v-if="hasExample" :to="material('example')" :aria-current="part === 'example' ? 'page' : undefined"
        data-material="example">{{ t('Worked example') }}</RouterLink>
      <RouterLink v-if="questions.length" :to="material('exercises')"
        :aria-current="part === 'exercises' ? 'page' : undefined" data-material="exercises">
        {{ t('Exercises') }} <strong>{{ questions.length }}</strong>
      </RouterLink>
      <RouterLink v-if="deck.length" :to="material('flashcards')"
        :aria-current="part === 'flashcards' ? 'page' : undefined" data-material="flashcards">
        {{ t('Flashcards') }} <strong>{{ deck.length }}</strong>
      </RouterLink>
    </nav>
    <AiLabel v-if="!readingOnly" />
    <AiNote v-else lesson />
    <template v-if="part === 'lessons'">
      <div v-if="goal" class="aim">
        <h3 class="eyebrow">{{ goal.label }}</h3>
        <p><StudyText :text="goal.text" /></p>
      </div>
      <div class="reading-body" :lang="untranslated?.has(key) ? 'en' : undefined">
          <MaterialReader :lesson="lesson" :cards="[]" hide-objective :part="readingOnly ? undefined : 'lesson'" />
          <p v-if="lesson.tutorial?.primer"><StudyText :text="lesson.tutorial.primer" /></p>
          <div v-if="screens.length" class="screens" role="group" :aria-label="t('Lesson steps')">
            <section v-for="(step, i) in screens" :key="i" class="step">
              <h3 class="step-title">{{ step.label }}</h3>
              <p v-if="step.text" class="instruction"><StudyText :text="step.text" /></p>
              <MaterialQuestions
                v-if="step.item"
                :questions="[{ label: t('Practice'), item: step.item }]"
              />
              <LessonFigure v-else-if="step.figure" :figure="step.figure" open />
            </section>
          </div>
          <dl v-if="lesson.words" class="words">
            <div v-for="(meaning, word) in lesson.words" :key="word">
              <dt><StudyText :text="String(word)" /></dt>
              <dd><StudyText :text="meaning" /></dd>
            </div>
          </dl>
          <template v-if="readingOnly && lesson.tutorial">
            <h3 class="eyebrow">{{ t('How to think about it') }}</h3>
            <p><StudyText :text="lesson.tutorial.insight" /></p>
            <WorkedExample :example="lesson.tutorial" :guided="false" />
          </template>
      </div>
    </template>
    <section v-else-if="part === 'example' && hasExample" class="worked" :lang="untranslated?.has(key) ? 'en' : undefined">
      <template v-if="lesson.tutorial">
        <h3 class="eyebrow">{{ t('How to think about it') }}</h3>
        <p><StudyText :text="lesson.tutorial.insight" /></p>
        <WorkedExample :example="lesson.tutorial" :guided="false" />
      </template>
      <MaterialReader v-if="lesson.workedExamples.length" :lesson="lesson" :cards="[]" hide-objective part="example" />
      <template v-if="!lesson.tutorial && !lesson.workedExamples.length && example">
        <p v-if="example.text"><StudyText :text="example.text" /></p>
        <MaterialQuestions :questions="[{ label: t('Worked example'), item: example.item }]" show-solution />
      </template>
    </section>
    <MaterialFlashcards v-else-if="part === 'flashcards'" :cards="deck" />
    <MaterialQuestions v-else-if="questions.length" :questions="questions" />
    <p v-else class="muted">{{ t('There is no question about this yet.') }}</p>
    <div v-if="!readingOnly && !needsSteps" class="actions">
      <RouterLink class="ui-button primary" :to="playRoute(key)">{{ t('Learn this') }}</RouterLink>
      <RouterLink v-if="questions.length" class="ui-button" :to="{ ...practicePage(key), query: { from: 'course' } }">
        {{ t('Practise this') }}
      </RouterLink>
    </div>
    <div v-else-if="!readingOnly && !session.active" class="actions">
      <RouterLink class="ui-button" :to="prerequisites">{{ t('Prerequisites') }}</RouterLink>
    </div>
  </div>
  <LessonPrerequisites v-if="!readingOnly && session.active && needsSteps && content?.canOpen(key)" :lesson-id="lesson.id" />
</template>

<style scoped>
.prerequisites { margin-top: 16px; }
.overview {
  display: flex;
  flex-direction: column;
  gap: 16px;
  line-height: 1.6;
  font-size: 15px;
}
.aim {
  padding: 14px 18px;
  background: #f0f7ef;
  border-inline-start: 4px solid #388064;
  border-radius: 0 12px 12px 0;
  overflow-wrap: anywhere;
}
.aim h3 {
  color: var(--color-accent);
  margin-bottom: 4px;
}
.aim p {
  font-size: 16px;
  font-weight: 650;
}
.actions { display: flex; flex-wrap: wrap; gap: 8px; }
.materials {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 9rem), 1fr));
  gap: 4px;
  padding: 4px;
  background: #edf5ef;
  border-radius: 14px;
}
.materials a {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 4px 6px;
  min-height: 44px;
  padding: 7px;
  text-align: center;
  line-height: 1.3;
  overflow-wrap: anywhere;
  border-radius: 11px;
  color: var(--color-accent-strong);
  font-size: 14px;
  font-weight: 650;
  text-decoration: none;
}
.materials a:hover { background: #dceddf; }
.materials a[aria-current="page"] {
  background: var(--color-accent-strong);
  color: white;
}
.materials strong {
  background: white;
  color: var(--color-accent-strong);
  padding: 2px 6px;
  border-radius: 8px;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
@media (max-width: 760px) {
  .materials { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .materials a { font-size: 13px; }
}
.worked,
.reading-body,
.screens,
.step,
.words {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.screens { gap: 0; }
.step {
  gap: 14px;
  padding-block: clamp(18px, 3vw, 26px);
  border-top: 2px solid #d5e5d9;
}
.step:last-child { padding-bottom: 4px; }
.step-title {
  color: var(--color-accent);
  font-size: 13px;
  font-weight: 750;
  letter-spacing: 0.015em;
  line-height: 1.4;
}
.instruction {
  color: var(--color-heading);
  font-size: 1rem;
  line-height: 1.65;
  max-width: 70ch;
}
.step :deep(.questions) {
  padding: clamp(12px, 2.2vw, 18px);
  border-radius: 14px;
  background: #f6f9f5;
}
.step :deep(.questions article) { padding: 0; }
.step :deep(.questions .answer) {
  background: white;
  border: 1px solid #d5e5d9;
}
.worked { gap: 12px; }
.actions {
  padding-block-start: 18px;
  border-top: 1px solid var(--color-border);
}
@media (max-width: 520px) {
  .overview { gap: 14px; }
  .aim { padding: 12px; }
  .step { gap: 10px; }
  .instruction, .aim p { font-size: 15px; }
}
.words {
  padding: 14px;
  border-radius: 12px;
  background: var(--color-surface-subtle);
}
dt { font-weight: 700; }
.overview :deep(.questions article) { overflow-x: auto; }
.actions a {
  min-height: 44px;
  flex: 1 1 8rem;
}
</style>
