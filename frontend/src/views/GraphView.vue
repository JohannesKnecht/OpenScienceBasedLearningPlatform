<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import LessonGraphCanvas from '../components/LessonGraphCanvas.vue'
import {
  allCourses,
  getLesson,
  getLessonGraphPathLessonIds,
  getLessonModule,
  getOrderedCourseLessons,
  lessonGraphEdges,
  lessonGraphNodes,
} from '../content'
import { useLearningProgress } from '../lib/progress'

const route = useRoute()
const { getLessonState, isLessonUnlocked, isTargetLesson, setTargetLesson, removeTargetLesson } =
  useLearningProgress()
const courseId = ref('')
const lessonId = ref('')
const query = ref('')

const courseLessons = computed(() => getOrderedCourseLessons(courseId.value))
const focusIds = computed(() =>
  courseId.value
    ? getLessonGraphPathLessonIds(courseLessons.value.map((lesson) => lesson.id))
    : null,
)
const selected = computed(() => getLesson(lessonId.value))
const selectedCourseName = computed(() => {
  const id = selected.value && getLessonModule(selected.value.id)?.courseId
  return allCourses.find((course) => course.id === id)?.title
})
const filterSummary = computed(() =>
  focusIds.value
    ? `${courseLessons.value.length} course lessons · ${focusIds.value.length - courseLessons.value.length} prerequisites from other courses`
    : `${lessonGraphNodes.length} lessons across ${allCourses.length} courses`,
)
const visibleLessons = computed(() => {
  const term = query.value.trim().toLowerCase()
  const matchingIds = focusIds.value && new Set(focusIds.value)
  return lessonGraphNodes
    .filter((node) => !matchingIds || matchingIds.has(node.lessonId))
    .filter((node) => node.title.toLowerCase().includes(term))
    .map((node) => ({ id: node.lessonId, title: node.title }))
})
const targetIds = computed(() =>
  lessonGraphNodes.filter((node) => isTargetLesson(node.lessonId)).map((node) => node.lessonId),
)

watch(
  () => route.query,
  ({ course, lesson }) => {
    courseId.value = allCourses.find((item) => item.id === course)?.id ?? ''
    const validLesson = typeof lesson === 'string' ? getLesson(lesson) : undefined
    lessonId.value = validLesson?.id ?? firstLesson()
    query.value = ''
  },
  { immediate: true },
)

function firstLesson(): string {
  return courseLessons.value[0]?.id ?? lessonGraphNodes[0]?.lessonId ?? ''
}

const statuses = computed(() =>
  Object.fromEntries(
    lessonGraphNodes.map((node) => [node.lessonId, getLessonState(node.lessonId)]),
  ),
)
const statusLabels = {
  locked: 'Locked',
  ready: 'Ready to learn',
  learning: 'In progress',
  mastered: 'Mastered',
}
const path = computed(() =>
  getLessonGraphPathLessonIds([lessonId.value]).flatMap((id) => {
    const lesson = getLesson(id)
    return lesson ? [lesson] : []
  }),
)
const nextPrerequisite = computed(() =>
  path.value.find(
    (lesson) =>
      lesson.id !== lessonId.value && ['ready', 'learning'].includes(getLessonState(lesson.id)),
  ),
)
function changeCourse(id: string): void {
  courseId.value = id
  if (focusIds.value && !focusIds.value.includes(lessonId.value)) lessonId.value = firstLesson()
  query.value = ''
}
</script>

<template>
  <div class="graph-page">
    <header class="graph-heading">
      <div>
        <h1 class="page-title">Knowledge graph</h1>
        <p class="muted">Tap a dot to see the lesson and its path.</p>
      </div>
      <span class="graph-count">{{ lessonGraphNodes.length }} lessons</span>
    </header>
    <div class="graph-scope" role="group" aria-label="Course focus">
      <button type="button" :aria-pressed="!courseId" @click="changeCourse('')">All courses</button>
      <button
        v-for="course in allCourses"
        :key="course.id"
        type="button"
        :aria-label="course.title"
        :aria-pressed="courseId === course.id"
        @click="changeCourse(course.id)"
      >
        {{ course.id === 'programming-basics' ? 'Python' : 'Software' }}
      </button>
      <p class="sr-only" aria-live="polite">{{ filterSummary }}</p>
    </div>

    <div class="graph-layout">
      <section class="graph-map" aria-label="Shared lesson map">
        <LessonGraphCanvas
          :nodes="lessonGraphNodes"
          :edges="lessonGraphEdges"
          :statuses="statuses"
          :selected-id="lessonId"
          :path-ids="path.map((lesson) => lesson.id)"
          :target-ids="targetIds"
          :focus-ids="focusIds"
          @select="lessonId = $event"
        />
        <p class="map-legend muted">
          <span><i class="legend-ready"></i>Ready</span>
          <span><i class="legend-locked"></i>Locked</span>
          <span><i class="legend-mastered"></i>Mastered</span>
        </p>
      </section>

      <section
        v-if="selected"
        class="panel path-panel"
        aria-labelledby="selected-lesson"
        tabindex="-1"
      >
        <div aria-live="polite">
          <p class="eyebrow">
            {{ statusLabels[getLessonState(selected.id)] }} · {{ selected.estimatedMinutes }} min
          </p>
          <h2 id="selected-lesson">{{ selected.title }}</h2>
          <p v-if="selectedCourseName" class="selected-course muted">{{ selectedCourseName }}</p>
          <p class="muted">{{ selected.summary }}</p>
        </div>
        <div class="path-actions">
          <RouterLink
            v-if="isLessonUnlocked(selected.id)"
            class="ui-button primary"
            :to="`/learn/${selected.id}`"
            >Open lesson →</RouterLink
          >
          <RouterLink
            v-else-if="nextPrerequisite"
            class="ui-button primary"
            :to="`/learn/${nextPrerequisite.id}`"
            >Start prerequisite →</RouterLink
          >
          <button
            v-if="isTargetLesson(selected.id)"
            class="ui-button"
            type="button"
            @click="removeTargetLesson(selected.id)"
          >
            Remove goal
          </button>
          <button v-else class="ui-button" type="button" @click="setTargetLesson(selected.id)">
            Set as goal
          </button>
        </div>
        <details class="path-detail" :key="selected.id" :open="!isLessonUnlocked(selected.id)">
          <summary>
            Learning path <span v-if="path.length > 1">· {{ path.length - 1 }} prerequisites</span>
          </summary>
          <ol class="path-steps">
            <li v-for="(step, index) in path" :key="step.id">
              <span class="step-badge" aria-hidden="true">{{
                getLessonState(step.id) === 'mastered' ? '✓' : index + 1
              }}</span>
              <button
                type="button"
                :aria-pressed="step.id === selected.id"
                @click="lessonId = step.id"
              >
                {{ step.title }}
              </button>
              <small>{{ statusLabels[getLessonState(step.id)] }}</small>
            </li>
          </ol>
        </details>
      </section>
    </div>

    <details class="panel lesson-index" aria-label="Course lessons">
      <summary>Find a lesson by name</summary>
      <input v-model="query" type="search" aria-label="Find a lesson" placeholder="Find a lesson" />
      <p v-if="!visibleLessons.length" class="muted">No matching lessons.</p>
      <button
        v-for="lesson in visibleLessons"
        :key="lesson.id"
        type="button"
        class="index-node"
        :aria-pressed="lessonId === lesson.id"
        @click="lessonId = lesson.id"
      >
        <strong>{{ lesson.title }}</strong>
        <small>{{ statusLabels[getLessonState(lesson.id)] }}</small>
      </button>
    </details>
  </div>
</template>

<style scoped>
.graph-page {
  display: grid;
  gap: 12px;
}
.graph-heading {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}
.graph-heading .page-title {
  margin: 0 0 4px;
}
.graph-heading p,
.graph-count,
.selected-course {
  font-size: 13px;
}
.graph-count {
  color: var(--color-text-soft);
  flex: none;
}
.graph-scope,
.path-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.graph-scope button {
  background: white;
  color: var(--color-text);
  border: 1px solid var(--color-border);
  border-radius: 20px;
  min-height: 42px;
  padding: 6px 12px;
  font-size: 13px;
  font-weight: 650;
}
.graph-scope button[aria-pressed='true'] {
  background: var(--color-accent);
  border-color: var(--color-accent);
  color: white;
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}
.selected-course {
  margin: 0 0 7px;
}
.lesson-index input {
  min-width: 0;
  min-height: 44px;
  padding: 7px 10px;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  background: white;
  color: var(--color-heading);
}
.graph-layout {
  display: grid;
  grid-template-columns: minmax(0, 1.65fr) minmax(205px, 1fr);
  align-items: start;
  gap: 15px;
}
.lesson-index,
.path-panel {
  padding: clamp(13px, 2.5vw, 23px);
  min-width: 0;
}
.lesson-index {
  display: grid;
  gap: 6px;
}
.lesson-index summary {
  font-size: 17px;
  font-weight: 650;
  cursor: pointer;
}
.lesson-index input {
  width: 100%;
  margin: 4px 0 7px;
}
.index-node {
  display: grid;
  gap: 1px;
  min-height: 44px;
  background: none;
  border: 1px solid transparent;
  border-radius: 8px;
  text-align: left;
  padding: 7px 9px;
  color: var(--color-heading);
}
.index-node:hover,
.index-node[aria-pressed='true'] {
  background: var(--color-surface-strong);
}
.index-node[aria-pressed='true'] {
  border-color: var(--color-border);
  color: var(--color-accent-strong);
}
.index-node small,
.path-steps small,
.path-detail summary span {
  color: var(--color-text-soft);
  font-size: 12px;
}
.path-panel {
  display: grid;
  gap: 17px;
}
.path-panel h2 {
  font-size: clamp(23px, 3.2vw, 33px);
  margin: 6px 0 8px;
}
.path-detail {
  border-top: 1px solid var(--color-border);
  padding-top: 13px;
}
.path-detail summary {
  cursor: pointer;
  font-weight: 650;
}
.path-steps {
  display: grid;
  gap: 5px;
  list-style: none;
  padding: 12px 0 0;
}
.path-steps li {
  display: grid;
  grid-template-columns: 28px minmax(0, 1fr) auto;
  align-items: center;
  gap: 9px;
}
.step-badge {
  display: inline-grid;
  place-content: center;
  border-radius: 50%;
  width: 28px;
  height: 28px;
  background: var(--color-surface-strong);
  color: var(--color-accent-strong);
  font-size: 12px;
}
.path-steps button {
  border: none;
  padding: 9px 3px;
  background: none;
  text-align: left;
  color: var(--color-accent-strong);
  font-weight: 650;
  text-decoration: underline;
}
.graph-map {
  min-width: 0;
}
.map-legend {
  display: flex;
  justify-content: center;
  flex-wrap: wrap;
  gap: 12px;
  margin: 7px 0 0;
  font-size: 11px;
}
.map-legend span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.map-legend i {
  width: 8px;
  height: 8px;
  border: 1px solid #73937a;
  border-radius: 50%;
}
.legend-ready {
  background: #b7d4be;
}
.legend-locked {
  background: #eff5ee;
}
.legend-mastered {
  background: #367153;
}
@media (max-width: 900px) {
  .graph-layout {
    grid-template-columns: minmax(0, 1fr);
    gap: 10px;
  }
}
@media (max-width: 760px) {
  .graph-page {
    gap: 10px;
  }
  .graph-heading .page-title {
    font-size: 26px;
  }
  .graph-heading p,
  .graph-count {
    font-size: 12px;
  }
  .path-panel {
    gap: 10px;
  }
  .path-panel h2 {
    font-size: 21px;
    margin: 4px 0;
  }
  .path-panel .selected-course {
    margin-bottom: 4px;
  }
}
</style>
