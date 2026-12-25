<script setup lang="ts">
import { computed } from 'vue'
import type { CourseUnit, SmallSteps } from '../content/model'
import type { Flashcard } from '../lib/flashcardEngine'
import { cardsOf } from '../lib/smallLessons'
import { useLearningWorkspace } from '../lib/workspace'
import CourseExercise from './CourseExercise.vue'
import MaterialFlashcards from './MaterialFlashcards.vue'
import StudyText from './StudyText.vue'

/** The problems or cards of a topic with small lessons. Their texts arrive when the learner opens the topic. */
const props = defineProps<{
  courseId: string
  row: SmallSteps & { id: string }
  view: string
  /** Cards of the lesson at the end of the row. */
  cards: readonly Flashcard[]
}>()
const { catalog, content } = useLearningWorkspace()
void content?.load([props.courseId + ':' + props.row.id])

const steps = computed(() => {
  void content?.state.loaded
  return (props.row.steps ?? []).filter((step) => step.task)
})
const all = computed(() => {
  void content?.state.loaded
  const small = (props.row.steps ?? []).flatMap((step) =>
    cardsOf(catalog, props.courseId + ':' + step.id),
  )
  return [...small, ...props.cards]
})
const problems = computed(() =>
  steps.value.map((step: CourseUnit) => ({
    id: step.id,
    title: step.title,
    items: [step, ...(step.reviews ?? [])],
  })),
)
</script>

<template>
  <MaterialFlashcards v-if="view === 'flashcards'" :cards="all" />
  <div v-else class="problems">
    <section v-for="group in problems" :key="group.id">
      <h3><StudyText :text="group.title" /></h3>
      <CourseExercise
        v-for="(item, i) in group.items"
        :key="i"
        :unit="item"
        :active="false"
        :alternate="i > 0"
      />
    </section>
    <slot />
  </div>
</template>

<style scoped>
.problems,
section {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 20px;
}
section {
  padding-bottom: 20px;
  border-bottom: 1px solid var(--color-border);
}
section:last-child {
  padding: 0;
  border: 0;
}
</style>
