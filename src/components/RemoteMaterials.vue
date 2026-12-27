<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import type { Assessment, AssessmentItem, Lesson } from '../runtime/model'
import type { Flashcard } from '../lib/flashcardEngine'
import { goalOf } from '../lib/abilities'
import { t } from '../lib/language'
import { practicePage } from '../lib/round'
import { playRoute } from '../lib/smallLessons'
import { useLearningWorkspace } from '../lib/workspace'
import MaterialFlashcards from './MaterialFlashcards.vue'
import MaterialQuestions from './MaterialQuestions.vue'
import MaterialReader from './MaterialReader.vue'
import StudyText from './StudyText.vue'

const props = defineProps<{
  courseId: string
  lesson: Lesson
  cards: Flashcard[]
  mode: string
}>()
const route = useRoute()
const { catalog, content } = useLearningWorkspace()
const key = props.courseId + ':' + props.lesson.id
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
  const check: (Assessment & { diagnostic?: AssessmentItem }) | undefined =
    catalog.getAssessment(lesson.assessmentId)
  const seen = new Set<string>()
  function add(label: string, item?: AssessmentItem) {
    if (!item?.prompt.trim() || seen.has(item.prompt)) return
    seen.add(item.prompt)
    result.push({ label, item })
  }
  check?.items.forEach((item, index) => add(t('Practice {n}', { n: index + 1 }), item))
  add(t('Written application'), check?.application)
  add(t('Diagnostic'), check?.diagnostic)
  lesson.reviews?.forEach(({ task, solution, ...question }, i) => {
    const base = { id: key + ':review:' + i, skillId: lesson.id, prompt: task, explanation: solution }
    add(t('Review'), question.answers && !question.figure && !question.literal && !question.replies
      ? { ...base, type: 'text', acceptedAnswers: question.answers, placeholder: '' }
      : { ...base, type: 'problem', question })
  })
  return result
})
const goal = computed(() => state.value === 'ready' && goalOf(props.lesson))
function material(view: string) {
  return { path: route.path, query: { ...route.query, lesson: props.lesson.id, view } }
}
</script>

<template>
  <p v-if="state === 'loading'" class="muted" role="status">{{ t('Loading texts…') }}</p>
  <div v-else-if="state === 'failed'" class="overview">
    <p>{{ t('Some texts could not be loaded. Check your connection.') }}</p>
    <button class="ui-button" type="button" @click="load">{{ t('Try again') }}</button>
  </div>
  <div v-else-if="content?.canOpen(key)" class="overview">
    <template v-if="mode === 'lessons'">
      <div v-if="goal" class="aim">
        <h3 class="eyebrow">{{ goal.label }}</h3>
        <p><StudyText :text="goal.text" /></p>
      </div>
      <p v-if="lesson.summary || lesson.sections[0]?.body[0]" class="summary">
        <StudyText :text="lesson.summary || lesson.sections[0]!.body[0]!" />
      </p>
      <div class="materials">
        <RouterLink v-if="questions.length" :to="material('exercises')">
          {{ t('Exercises') }} <strong>{{ questions.length }}</strong>
        </RouterLink>
        <RouterLink v-if="deck.length" :to="material('flashcards')">
          {{ t('Flashcards') }} <strong>{{ deck.length }}</strong>
        </RouterLink>
      </div>
      <details v-if="(lesson.sections[0]?.body.length ?? 0) > 1 || lesson.definitions.length || lesson.workedExamples.length" class="reading">
        <summary>{{ t('Read this') }}</summary>
        <MaterialReader :lesson="lesson" :cards="[]" hide-objective />
      </details>
    </template>
    <MaterialFlashcards v-else-if="mode === 'flashcards'" :cards="deck" />
    <MaterialQuestions v-else-if="questions.length" :questions="questions" />
    <p v-else class="muted">{{ t('There is no question about this yet.') }}</p>
    <div class="actions">
      <RouterLink class="ui-button primary" :to="playRoute(key)">{{ t('Learn this') }}</RouterLink>
      <RouterLink v-if="questions.length" class="ui-button" :to="{ ...practicePage(key), query: { from: 'course' } }">
        {{ t('Practise this') }}
      </RouterLink>
    </div>
  </div>
</template>

<style scoped>
.overview {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 16px;
  line-height: 1.6;
  font-size: 15px;
}
.aim h3 {
  color: var(--color-accent);
  margin-bottom: 4px;
}
.aim p {
  font-size: 16px;
  font-weight: 650;
}
.summary {
  color: var(--color-text-soft);
}
.materials,
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.materials a {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-radius: 12px;
  background: #edf6ef;
  color: var(--color-accent-strong);
  font-size: 14px;
  font-weight: 650;
  text-decoration: none;
}
.materials a:hover { background: #dbf0e2; }
.materials strong {
  background: white;
  padding: 2px 7px;
  border-radius: 8px;
  font-variant-numeric: tabular-nums;
}
.reading {
  border-top: 1px solid var(--color-border);
}
.reading summary {
  padding-block: 12px;
  cursor: pointer;
  font-weight: 650;
  color: var(--color-accent);
}
.actions a {
  min-height: 44px;
  flex: 1 1 8rem;
}
</style>
