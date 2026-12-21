<script setup lang="ts">
import { computed, ref } from 'vue'
import type { CourseUnit, DegreeModule } from '../content/model'
import { degreeCards } from '../lib/flashcardEngine'
import { useLearningWorkspace } from '../lib/workspace'
import StudyText from './StudyText.vue'
import WorkedExample from './WorkedExample.vue'
import CourseExercise from './CourseExercise.vue'
import MaterialFlashcards from './MaterialFlashcards.vue'

const props = defineProps<{ course: DegreeModule; view: string; activeUnit?: CourseUnit }>()
defineEmits<{ solved: [id: string, assisted: boolean] }>()
const attempting = ref(false)
const { progress } = useLearningWorkspace()
const cards = computed(() => degreeCards([props.course]))
const units = computed(() =>
  (props.course.units ?? [])
    .map((unit, index) => ({
      ...unit,
      number: index + 1,
      solved: progress.progressState.solvedUnits?.includes(props.course.id + ':' + unit.id),
      cards: cards.value.filter((card) =>
        card.id.startsWith('unit:' + props.course.id + ':' + unit.id + ':'),
      ),
      unit,
    }))
    .filter((row) => !props.activeUnit || row.id === props.activeUnit.id),
)
</script>

<template>
  <section class="units" aria-label="Course material">
    <MaterialFlashcards v-if="view === 'flashcards'" class="panel" :cards="cards" heading="h2" />
    <template v-else>
      <p v-if="!activeUnit" class="guide muted">
        Explore freely. Practice here leaves your study plan and review dates unchanged.
      </p>
      <details
        v-for="row in units"
        :key="row.id"
        :open="!!activeUnit || row.number === 1"
        class="panel chapter"
      >
        <summary>
          <span class="index">{{ row.number }}</span>
          <span>{{ row.title }}</span>
          <span v-if="row.solved" class="solved" aria-label="Solved">✓</span>
          <svg
            width="20"
            height="20"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            aria-hidden="true"
          >
            <path d="m5 8 5 5 5-5" />
          </svg>
        </summary>
        <div class="material">
          <section v-if="view === 'lessons' && !attempting" class="explanation">
            <h3 class="eyebrow">The idea</h3>
            <p v-if="row.tutorial?.primer"><StudyText :text="row.tutorial.primer" /></p>
            <p><StudyText :text="row.lesson" /></p>
            <template v-if="row.tutorial">
              <div class="insight">
                <h4>How to think about it</h4>
                <p><StudyText :text="row.tutorial.insight" /></p>
              </div>
              <WorkedExample
                :key="course.id + ':' + row.id + ':' + !!activeUnit"
                :guided="!!activeUnit"
                :example="row.tutorial"
              />
            </template>
            <button
              type="button"
              v-if="activeUnit"
              class="ui-button primary"
              @click="attempting = true"
            >
              Try the problem
            </button>
          </section>
          <CourseExercise
            v-if="!activeUnit || attempting"
            :unit="row.unit"
            :active="!!activeUnit"
            @solved="$emit('solved', row.id, $event)"
          />
          <CourseExercise
            v-if="row.review && view === 'exercises' && !activeUnit"
            :unit="row.review"
            :active="false"
            alternate
          />
          <MaterialFlashcards v-if="view === 'lessons' && !activeUnit" :cards="row.cards" />
        </div>
      </details>
    </template>
  </section>
</template>

<style scoped>
.units {
  display: grid;
  align-content: start;
  gap: 12px;
  min-width: 0;
}
.panel {
  padding: var(--inset);
  min-width: 0;
}
.guide {
  font-size: 14px;
}
.chapter {
  padding-block: 0;
}
summary {
  display: flex;
  align-items: center;
  gap: 12px;
  cursor: pointer;
  color: var(--color-heading);
  font-size: 17px;
  font-weight: 750;
  line-height: 1.42;
  padding-block: 16px;
}
summary::-webkit-details-marker {
  display: none;
}
summary svg {
  margin-left: auto;
  flex: none;
}
details[open] > summary svg {
  transform: rotate(180deg);
}
.index {
  display: grid;
  place-items: center;
  min-width: 32px;
  height: 32px;
  font-size: 14px;
  border-radius: 10px;
  background: #dff3ea;
  color: #155535;
}
.solved {
  color: var(--color-accent);
}
.material,
.explanation {
  display: flex;
  flex-direction: column;
}
.material {
  gap: 22px;
  padding-bottom: var(--inset);
}
.explanation {
  gap: 12px;
  line-height: 1.75;
}
.insight {
  padding: 2px 0 2px 16px;
  border-left: 3px solid var(--color-accent);
  margin: 4px 0;
}
.insight h4 {
  color: var(--color-accent);
  margin-bottom: 4px;
}
.material > * + * {
  padding-top: 18px;
  border-top: 1px solid var(--color-border);
}
</style>
