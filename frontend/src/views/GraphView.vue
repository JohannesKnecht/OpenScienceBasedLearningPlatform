<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import AcademyShell from '../components/AcademyShell.vue'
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

watch(
  () => route.query,
  ({ course, lesson }) => {
    const validLesson = typeof lesson === 'string' ? getLesson(lesson) : undefined
    const lessonCourse = validLesson ? getLessonModule(validLesson.id)?.courseId : undefined
    courseId.value =
      lessonCourse ?? allCourses.find((item) => item.id === course)?.id ?? allCourses[0]?.id ?? ''
    lessonId.value = validLesson?.id ?? getOrderedCourseLessons(courseId.value)[0]?.id ?? ''
    query.value = ''
  },
  { immediate: true },
)

const lessons = computed(() => getOrderedCourseLessons(courseId.value))
const visibleLessons = computed(() =>
  lessons.value.filter((lesson) =>
    lesson.title.toLowerCase().includes(query.value.trim().toLowerCase()),
  ),
)
const selected = computed(() => getLesson(lessonId.value))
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
const graphNodes = computed(() => {
  const ids = new Set(lessons.value.flatMap((lesson) => getLessonGraphPathLessonIds([lesson.id])))
  return lessonGraphNodes.filter((node) => ids.has(node.lessonId))
})
const graphEdges = computed(() => {
  const ids = new Set(graphNodes.value.map((node) => node.lessonId))
  return lessonGraphEdges.filter((edge) => ids.has(edge.fromLessonId) && ids.has(edge.toLessonId))
})
const showMap = ref(false)

function changeCourse(): void {
  lessonId.value = lessons.value[0]?.id ?? ''
  query.value = ''
}
</script>

<template>
  <AcademyShell
    eyebrow="Curriculum"
    title="Knowledge graph"
    subtitle="Choose a lesson to see what you need to know first."
  >
    <div class="graph-scope panel">
      <label for="course-focus">Course</label>
      <select id="course-focus" v-model="courseId" @change="changeCourse">
        <option v-for="course in allCourses" :key="course.id" :value="course.id">
          {{ course.title }}
        </option>
      </select>
    </div>

    <div class="graph-layout">
      <section class="panel lesson-index" aria-label="Course lessons">
        <h2>Lessons</h2>
        <input
          v-model="query"
          type="search"
          aria-label="Find a lesson"
          placeholder="Find a lesson"
        />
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
      </section>

      <section v-if="selected" class="panel path-panel" aria-labelledby="selected-lesson">
        <div>
          <p class="eyebrow">
            {{ statusLabels[getLessonState(selected.id)] }} · {{ selected.estimatedMinutes }} min
          </p>
          <h2 id="selected-lesson">{{ selected.title }}</h2>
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

    <section class="panel graph-map">
      <button
        type="button"
        class="ui-button"
        :aria-expanded="showMap"
        aria-controls="course-map"
        @click="showMap = !showMap"
      >
        {{ showMap ? 'Hide' : 'Show' }} full course map
      </button>
      <div v-if="showMap" id="course-map" class="map-surface">
        <LessonGraphCanvas
          :key="courseId"
          :nodes="graphNodes"
          :edges="graphEdges"
          :statuses="statuses"
          :target-lesson-ids="
            graphNodes.filter((node) => isTargetLesson(node.lessonId)).map((node) => node.lessonId)
          "
          @select="lessonId = $event"
        />
      </div>
    </section>
  </AcademyShell>
</template>

<style scoped>
.graph-scope,
.path-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}
.graph-scope {
  padding: 10px 15px;
}
.graph-scope label {
  font-weight: 650;
}
.graph-scope select,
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
  grid-template-columns: minmax(200px, 30%) minmax(0, 1fr);
  align-items: start;
  gap: 15px;
}
.lesson-index,
.path-panel,
.graph-map {
  padding: clamp(13px, 2.5vw, 23px);
  min-width: 0;
}
.lesson-index {
  display: grid;
  gap: 6px;
}
.lesson-index h2 {
  font-size: 17px;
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
.map-surface {
  position: relative;
  margin-top: 14px;
  height: min(60vh, 550px);
  min-height: 280px;
  overflow: hidden;
  border: 1px solid var(--color-border);
  border-radius: 12px;
}
@media (max-width: 700px) {
  .graph-layout {
    grid-template-columns: 1fr;
  }
  .lesson-index {
    max-height: 240px;
    overflow-y: auto;
  }
}
</style>
