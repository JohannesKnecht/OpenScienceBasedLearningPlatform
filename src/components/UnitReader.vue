<script setup lang="ts">
import { computed, ref } from 'vue'
import type { CourseUnit, DegreeModule } from '../runtime/model'
import { degreeCards } from '../lib/flashcardEngine'
import { t } from '../lib/language'
import { MANY, useCoursePlace } from '../lib/coursePlace'
import { courseStatus } from '../lib/programCourse'
import { lessonMinutes } from '../lib/screens'
import { solvedInRow, solvedRows } from '../lib/smallLessons'
import { useLearningWorkspace } from '../lib/workspace'
import CourseFilter from './CourseFilter.vue'
import LessonTopic from './LessonTopic.vue'
import StepList from './StepList.vue'
import StepMaterial from './StepMaterial.vue'
import StudyText from './StudyText.vue'
import WorkedExample from './WorkedExample.vue'
import CourseExercise from './CourseExercise.vue'
import MaterialFlashcards from './MaterialFlashcards.vue'

const props = defineProps<{
  course: DegreeModule
  view: string
  activeUnit?: CourseUnit

  onward?: string
}>()
defineEmits<{ answered: [id: string]; solved: [id: string] }>()
const attempting = ref(false)
const { progress } = useLearningWorkspace()
const cards = computed(() => degreeCards([props.course]))
const headings = computed(
  () => new Map((props.course.sections ?? []).map((row) => [row.from, row.title])),
)
const records = computed(() => solvedRows(progress.progressState.solvedUnits))

const cardsOf = computed(() => {
  const groups = new Map<string, typeof cards.value>()
  for (const card of cards.value) {
    const name = card.id.slice(0, card.id.lastIndexOf(':'))
    const group = groups.get(name)
    if (group) group.push(card)
    else groups.set(name, [card])
  }
  return groups
})
const units = computed(() =>
  (props.course.units ?? [])
    .map((unit, index) => ({
      ...unit,
      index,
      solved: records.value.get(props.course.id + ':' + unit.id)?.whole,
      count: solvedInRow(unit, records.value.get(props.course.id + ':' + unit.id)),
      cards: cardsOf.value.get('unit:' + props.course.id + ':' + unit.id) ?? [],
      unit,
    }))
    .filter((row) => !props.activeUnit || row.id === props.activeUnit.id),
)

const next = courseStatus(props.course, progress.progressState).next?.id.split('/')[0]
const divided = props.view === 'lessons' && props.course.units?.some((u) => u.id === next && u.size)
const { search, expanded } = useCoursePlace(() => (divided ? next : undefined))
const query = computed(() => search.value.trim().toLowerCase())
const caseCards = computed(() => cards.value.filter((card) => card.id.startsWith('module:')))
function cardMatches(items: typeof cards.value) {
  return items.some((c) => (c.front + ' ' + c.back).toLowerCase().includes(query.value))
}
const visible = computed(() =>
  units.value.filter((row) => {
    if (!query.value || row.title.toLowerCase().includes(query.value)) return true
    if (row.steps?.some((step) => step.title.toLowerCase().includes(query.value))) return true
    if (props.view === 'flashcards') return cardMatches(row.cards)
    const text =
      props.view === 'exercises'
        ? [row.task, row.review?.task, row.solution, row.review?.solution]
        : [
            row.lesson,
            row.can ?? row.unit.cards[0]?.[0],
            row.tutorial?.primer,
            row.tutorial?.insight,
            row.tutorial?.prompt,
            row.tutorial?.steps.flat().join(' '),
          ]
    return text.some((t) => t?.toLowerCase().includes(query.value))
  }),
)
const caseId = 'case:' + props.course.id
const includeCase = computed(
  () =>
    props.view === 'flashcards' &&
    caseCards.value.length > 0 &&
    (!query.value ||
      cardMatches(caseCards.value) ||
      (props.course.caseTitle ?? t('Case study')).toLowerCase().includes(query.value)),
)
const ids = computed(() => [
  ...visible.value.map((row) => row.id),
  ...(includeCase.value ? [caseId] : []),
])
const allOpen = computed(() => ids.value.every((id) => expanded.value.has(id)))
const hasPreview = (id: string) =>
  props.view === 'lessons' &&
  (visible.value.length <= MANY || expanded.value.has(id) || id === next)
function toggle(id: string) {
  if (expanded.value.has(id)) expanded.value.delete(id)
  else expanded.value.add(id)
}
</script>
<template>
  <section class="units" :aria-label="t('Course material')">
    <template v-if="!activeUnit">
      <CourseFilter
        v-model="search"
        :mode="view"
        :matches="ids.length"
        :all-open="allOpen"
        @toggle="expanded = new Set(allOpen ? [] : ids)"
      />
      <h2 v-if="ids.length">{{ course.title }}</h2>
    </template>
    <template v-for="row in visible" :key="row.id">
      <h3 v-if="!activeUnit && headings.has(row.id)" class="section">{{ headings.get(row.id) }}</h3>
      <component
        :is="activeUnit ? 'section' : LessonTopic"
        class="chapter"
        :class="{ 'panel session': activeUnit }"
        v-bind="
          activeUnit
            ? {}
            : {
                lessonId: course.id + ':' + row.id,
                title: row.title,
                topic: hasPreview(row.id) ? { courseId: course.id, row: row.unit } : undefined,
                field: course.fieldId,
                index: row.index,
                solved: row.solved,
                skipped: !!progress.progressState.ideas?.[course.id + ':' + row.id]?.assumed,
                expanded: expanded.has(row.id),
                badge:
                  view === 'lessons'
                    ? row.size
                      ? row.count + ' / ' + row.size
                      : t('~{n} min', { n: lessonMinutes(row.unit) })
                    : row.size
                      ? ''
                      : view === 'flashcards'
                        ? row.cards.length
                        : row.review
                          ? 2
                          : 1,
              }
        "
        @toggle="toggle(row.id)"
      >
        <h2 v-if="activeUnit">{{ row.title }}</h2>
        <StepList v-if="row.size && view === 'lessons'" :course-id="course.id" :row="row.unit" />
        <StepMaterial
          v-else-if="row.size"
          :course-id="course.id"
          :row="row.unit"
          :view="view"
          :cards="row.cards"
        >
          <CourseExercise :unit="row.unit" :active="false" />
          <CourseExercise v-if="row.review" :unit="row.review" :active="false" alternate />
        </StepMaterial>
        <MaterialFlashcards v-else-if="view === 'flashcards'" :cards="row.cards" />
        <div v-else class="material">
          <section v-if="view === 'lessons' && !attempting" class="explanation">
            <h3 class="eyebrow">{{ t('The idea') }}</h3>
            <p v-if="row.tutorial?.primer"><StudyText :text="row.tutorial.primer" /></p>
            <p><StudyText :text="row.lesson" /></p>
            <template v-if="row.tutorial">
              <div class="insight">
                <h4>{{ t('How to think about it') }}</h4>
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
              {{ t('Try the problem') }}
            </button>
          </section>
          <CourseExercise
            v-if="!activeUnit || attempting"
            :unit="row.unit"
            :active="!!activeUnit"
            :onward="onward"
            @answered="$emit('answered', row.id)"
            @solved="$emit('solved', row.id)"
          />
          <CourseExercise
            v-if="row.review && view === 'exercises' && !activeUnit"
            :unit="row.review"
            :active="false"
            alternate
          />
          <MaterialFlashcards v-if="view === 'lessons' && !activeUnit" :cards="row.cards" />
        </div>
      </component>
    </template>
    <LessonTopic
      v-if="includeCase"
      :lesson-id="caseId"
      :title="course.caseTitle ?? t('Case study')"
      :index="units.length"
      :field="course.fieldId"
      :badge="caseCards.length"
      :expanded="expanded.has(caseId)"
      @toggle="toggle(caseId)"
    >
      <MaterialFlashcards :cards="caseCards" />
    </LessonTopic>
  </section>
</template>
<style scoped>
.units {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-content: start;
  gap: 10px;
  min-width: 0;
}
.units h2 {
  font-size: 20px;
  line-height: 1.35;
  margin-block: 6px;
  overflow-wrap: anywhere;
}
.section {
  font-size: 15px;
  line-height: 1.4;
  margin: 14px 0 2px;
  color: var(--color-text-muted);
}
.session {
  padding: var(--inset);
}
.session h2 {
  margin-bottom: 18px;
}
.material,
.explanation {
  display: flex;
  flex-direction: column;
}
.material {
  gap: 22px;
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
