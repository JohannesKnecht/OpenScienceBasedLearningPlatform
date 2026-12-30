<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import ProgramGraph from '../components/ProgramGraph.vue'
import SubjectArt, { fieldArt } from '../components/SubjectArt.vue'
import LessonGraphCanvas from '../components/LessonGraphCanvas.vue'
import LessonPrerequisites from '../components/LessonPrerequisites.vue'
import { useLearningProgress, useLearningWorkspace } from '../lib/workspace'
import { createGraphIndex, graphIndex } from '../lib/graphIndex'
import { readGraph } from '../lib/remote'
import { playRoute } from '../lib/smallLessons'
import { hasStudyPath } from '../lib/programCourse'
import { language, t } from '../lib/language'

const workspace = useLearningWorkspace()
const { catalog, content, progress, session } = workspace
const { allCourses, getLesson, getOrderedCourseLessons } = catalog
const graph = shallowRef(createGraphIndex(catalog.lessonGraphNodes, catalog.lessonGraphEdges))
const lessonGraphNodes = computed(() => graph.value.nodes)
const lessonGraphEdges = computed(() => graph.value.edges)
const partial = ref(false)

const route = useRoute()
const router = useRouter()
const panel = ref<HTMLElement>()
const inspecting = ref(false)
const map = ref<HTMLElement>()
const { getLessonState, isTargetLesson, toggleSelection } = useLearningProgress()
const courseId = ref('')
const modules = catalog.curriculum.degreeModules ?? []
const fields = catalog.allTracks.filter(
  (field) =>
    field.tags.includes('first-semester') || modules.some((unit) => unit.fieldId === field.id),
)
const subjectAreas = fields.filter((field) => !hasStudyPath(catalog, field.id))
const studyPaths = fields.filter((field) => hasStudyPath(catalog, field.id))
const byCourse = new Map(modules.map((course) => [course.id, course]))
const courses = [...allCourses, ...modules].sort((a, b) => a.title.localeCompare(b.title))
const programCourse = computed(() =>
  typeof route.query.course === 'string' ? byCourse.get(route.query.course) : undefined,
)
const browseField = computed(() => typeof route.query.field === 'string'
  ? catalog.getTrack(route.query.field)?.id
  : undefined)
const field = computed(() => {
  if (route.query.map === 'lessons' || typeof route.query.lesson === 'string') return undefined
  return fields.find((track) => track.id === (browseField.value ?? programCourse.value?.fieldId))
})
const graphFocus = computed(() => {
  if (!field.value) return courseId.value
  const requested = route.query.course
  if (typeof requested === 'string' &&
      (field.value.courseIds.includes(requested) || programCourse.value?.fieldId === field.value.id)) return requested
  return field.value.id
})
function selectInProgram(id: string) {
  const query = { field: field.value?.id, course: id || undefined }
  if (id) void router.push({ name: 'graph', query })
  else void router.replace({ name: 'graph', query })
}
const lessonId = ref('')
const query = ref('')
const finder = ref<HTMLDetailsElement>()
const search = ref<HTMLInputElement>()
const overlay = ref<HTMLDialogElement>()
const expanded = ref(false)
const canvas = ref<InstanceType<typeof LessonGraphCanvas>>()
async function expandMap() {
  expanded.value = true
  await nextTick()
  overlay.value?.showModal()
  canvas.value?.locate()
}
function restoreMap() {
  expanded.value = false
  nextTick(() => canvas.value?.locate())
}
const courseByModule = new Map(
  allCourses.flatMap((course) => course.moduleIds.map((module) => [module, {
    id: course.id, title: course.title, trackId: course.trackId,
    trackTitle: catalog.getTrack(course.trackId)?.title,
  }] as const)),
)

function toggleFinder() {
  if (finder.value?.open) search.value?.focus()
  else query.value = ''
}
function dismissFinder(event: Event) {
  if (finder.value?.open && event.target instanceof Node && !finder.value.contains(event.target))
    finder.value.open = false
}
onMounted(() => {
  if (allCourses.some(course => course.laterCount)) {
    void readGraph()
      .then(data => { graph.value = graphIndex(data, catalog, language) })
      .catch(() => { partial.value = true })
  }
  document.addEventListener('pointerdown', dismissFinder)
  document.addEventListener('focusin', dismissFinder)
  document.addEventListener('keydown', escapeDetails)
})
onUnmounted(() => {
  document.removeEventListener('pointerdown', dismissFinder)
  document.removeEventListener('focusin', dismissFinder)
  document.removeEventListener('keydown', escapeDetails)
})
function escapeDetails(event: KeyboardEvent) {
  if (event.key !== 'Escape' || event.defaultPrevented || expanded.value || !inspecting.value)
    return
  event.preventDefault()
  closePanel()
}
function escapeFinder(e: KeyboardEvent) {
  if (!finder.value?.open) return
  e.preventDefault()
  closeFinder()
}
function closeFinder() {
  if (!finder.value) return
  finder.value.open = false
  finder.value.querySelector('summary')?.focus()
}

function inspect(id: string) {
  lessonId.value = id
  inspecting.value = true
  void router.push({
    name: 'graph',
    query: {
      field: browseField.value,
      map: browseField.value ? 'lessons' : undefined,
      course: courseId.value || undefined,
      lesson: id,
      view: route.query.lesson === id ? route.query.view : undefined,
    },
  })
}

let closingDetails = false
async function closePanel() {
  inspecting.value = false
  if (panel.value?.contains(document.activeElement)) {
    map.value?.querySelector<HTMLElement>('[data-lesson-id][aria-pressed="true"]')?.focus({
      preventScroll: true,
    })
  }
  if (route.query.lesson) {
    closingDetails = true
    try {
      await router.replace({
        name: 'graph',
        query: {
          field: browseField.value,
          map: browseField.value ? 'lessons' : undefined,
          course: courseId.value || undefined,
        },
      })
    } finally {
      closingDetails = false
    }
  }
}
function chooseResult(id: string) {
  inspect(id)
  nextTick(() => canvas.value?.locate())
  closeFinder()
}
function published(id: string) {
  const lesson = getLesson(id)
  return !!lesson && (content
    ? content.canOpen(lesson.moduleId + ':' + lesson.id)
    : lesson.metadata.status !== 'unpublished')
}
const courseLessons = computed(() => getOrderedCourseLessons(courseId.value).filter(row => published(row.id)))
const courseNodes = computed(() => lessonGraphNodes.value.filter(
  node => courseByModule.get(node.moduleId)?.id === courseId.value,
))
const focusIds = computed(() => {
  if (!courseId.value) return null
  return [...new Set(courseNodes.value.flatMap(node => [node.lessonId, ...node.prerequisiteLessonIds]))]
})
const selected = computed(() => {
  const node = graph.value.byId.get(lessonId.value)
  if (!node) return
  const lesson = getLesson(node.lessonId)
  return {
    id: node.lessonId, title: node.title, course: courseByModule.get(node.moduleId),
    summary: lesson?.summary, estimatedMinutes: lesson?.estimatedMinutes,
    available: published(node.lessonId),
  }
})
const needsSteps = computed(() => session.active && selected.value?.available &&
  !progress.isLessonUnlocked(selected.value.id))
const selectedCourseName = computed(() => selected.value?.course?.title)
const filterSummary = computed(() =>
  focusIds.value
    ? t('{n} lessons', { n: courseNodes.value.length }) +
      (focusIds.value.length > courseNodes.value.length
        ? ` · ${t('{n} shared prerequisites', { n: focusIds.value.length - courseNodes.value.length })}`
        : '')
    : t('{lessons} lessons across {courses} courses', {
        lessons: lessonGraphNodes.value.length,
        courses: allCourses.length,
      }),
)
const visibleLessons = computed(() => {
  const term = query.value.trim().toLowerCase()
  const matchingIds = focusIds.value && new Set(focusIds.value)
  return lessonGraphNodes.value
    .filter((node) => !matchingIds || matchingIds.has(node.lessonId))
    .filter((node) => node.title.toLowerCase().includes(term))
    .slice(0, 100)
    .map((node) => ({ id: node.lessonId, title: node.title }))
})
const targetIds = computed(() =>
  lessonGraphNodes.value.filter((node) => isTargetLesson(node.lessonId)).map((node) => node.lessonId),
)

watch(
  [() => route.query, graph],
  ([{ course, lesson }]) => {
    const nextCourse = allCourses.find((item) => item.id === course)?.id ?? ''
    if (courseId.value !== nextCourse) canvas.value?.showMap()
    courseId.value = nextCourse
    const validLesson = typeof lesson === 'string'
      ? graph.value.byId.get(lesson) ?? graph.value.byId.get(nextCourse + '__' + lesson)
      : undefined
    inspecting.value = !!validLesson
    if (!closingDetails || validLesson)
      lessonId.value =
        validLesson?.lessonId ?? (courseId.value ? firstLesson() : (targetIds.value[0] ?? firstLesson()))
    query.value = ''
  },
  { immediate: true },
)

function firstLesson(): string {
  return courseLessons.value[0]?.id ?? courseNodes.value[0]?.lessonId ?? lessonGraphNodes.value[0]?.lessonId ?? ''
}

watch(
  [lessonId, inspecting],
  () => {
    if (panel.value) panel.value.scrollTop = 0
  },
  { flush: 'post' },
)
function statusOf(id: string) {
  return !session.active && published(id) ? 'ready' : getLessonState(id)
}
const statuses = computed(() =>
  Object.fromEntries(
    lessonGraphNodes.value.map((node) => [node.lessonId, statusOf(node.lessonId)]),
  ),
)
const statusLabels = {
  locked: t('Later in plan'),
  ready: t('Ready to learn'),
  learning: t('In progress'),
  mastered: t('Mastered'),
}
function statusText(id: string) {
  if (!published(id)) return t('Outline only')
  if (!session.active) return t('Available to read')
  const state = getLessonState(id)
  if (state !== 'mastered' && progress.isPlaced(id)) return t('Passed in the placement test')
  return statusLabels[state]
}
const path = computed(() =>
  graph.value.path([lessonId.value]).map((id) => {
    return { id, title: graph.value.byId.get(id)!.title }
  }),
)
const masteredSteps = computed(
  () => path.value.filter((step) => getLessonState(step.id) === 'mastered').length,
)
const directPrerequisites = computed(() =>
  (graph.value.byId.get(lessonId.value)?.prerequisiteLessonIds ?? []).map(id => graph.value.byId.get(id)!),
)
const dependentNodes = computed(() =>
  lessonGraphNodes.value.filter((node) => node.prerequisiteLessonIds.includes(lessonId.value)),
)
function changeCourse(id: string): void {
  const selectedCourse = byCourse.get(id)
  if (selectedCourse) {
    void router.push({ name: 'graph', query: { field: selectedCourse.fieldId, course: id } })
    return
  }
  if (fields.some((track) => track.id === id)) {
    void router.push({ name: 'graph', query: { field: id } })
    return
  }
  courseId.value = id
  inspecting.value = false
  lessonId.value = id ? firstLesson() : (targetIds.value[0] ?? firstLesson())
  canvas.value?.showMap()
  void router.push({
    name: 'graph',
    query: {
      field: id ? browseField.value : undefined,
      map: id && browseField.value ? 'lessons' : undefined,
      course: id || undefined,
    },
  })
  nextTick(() => canvas.value?.locate())
  query.value = ''
}
</script>

<template>
  <div v-if="!courses.length" class="no-map">
    <h1 class="page-title">{{ t('Knowledge graph') }}</h1>
    <p>{{ t('The graph will appear here when courses are available.') }}</p>
    <RouterLink class="ui-button primary" to="/courses">{{ t('Choose a course') }}</RouterLink>
  </div>
  <template v-else>
  <dialog
    ref="overlay"
    class="expanded-map"
    :aria-label="t('Expanded knowledge graph')"
    @close="restoreMap"
  ></dialog>
  <Teleport :to="overlay ?? 'body'" :disabled="!expanded">
    <div class="graph-page" :class="{ expanded }">
      <header class="graph-heading" :class="{ 'field-map': field }">
        <div>
          <h1 class="page-title" :aria-label="t('Knowledge graph')">
            <span>{{ t('Knowledge ') }}</span>{{ t('graph') }}
          </h1>
          <p class="muted" aria-live="polite">
            {{ field ? field.title : filterSummary }}
            <span v-if="partial && !field"> · {{ t('Partial map') }}</span>
          </p>
        </div>
        <label class="graph-scope">
          <SubjectArt v-if="field" :subject="fieldArt(field)" width="24" height="20" />
          <svg
            v-else
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M3 7l9-4 9 4-9 4zm0 5 9 4 9-4M3 17l9 4 9-4" />
          </svg>
          <select
            :aria-label="t('Graph focus')"
            :value="graphFocus"
            @change="changeCourse(($event.target as HTMLSelectElement).value)"
          >
            <option value="">{{ t('Lesson map') }}</option>
            <optgroup v-if="subjectAreas.length" :label="t('Subject areas')">
              <option v-for="track in subjectAreas" :key="track.id" :value="track.id">
                {{ track.title }}
              </option>
            </optgroup>
            <optgroup v-if="studyPaths.length" :label="t('Study paths')">
              <option v-for="track in studyPaths" :key="track.id" :value="track.id">
                {{ track.title }}
              </option>
            </optgroup>
            <optgroup v-once :label="t('Courses')">
              <option v-for="course in courses" :key="course.id" :value="course.id">
                {{ course.title }}
              </option>
            </optgroup>
          </select>
          <svg
            width="18"
            height="18"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="m5 8 5 5 5-5" />
          </svg>
        </label>
        <details
          v-if="!field"
          class="lesson-index"
          ref="finder"
          @toggle="toggleFinder"
          @keydown.esc="escapeFinder"
        >
          <summary :aria-label="t('Find a lesson')">
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              aria-hidden="true"
            >
              <circle cx="10" cy="10" r="7" />
              <path d="M15 15l6 6" />
            </svg>
            <span>{{ t('Search') }}</span>
          </summary>
          <div class="search-panel panel">
            <input
              ref="search"
              v-model="query"
              type="search"
              :aria-label="t('Search lesson titles')"
              :placeholder="t('Find a lesson')"
              @keydown.enter.prevent="visibleLessons[0] && chooseResult(visibleLessons[0].id)"
            />
            <div class="search-results">
              <p v-if="!visibleLessons.length" class="muted">{{ t('No matching lessons.') }}</p>
              <button
                v-for="lesson in visibleLessons"
                :key="lesson.id"
                type="button"
                class="index-node"
                :aria-pressed="lessonId === lesson.id"
                @click="chooseResult(lesson.id)"
              >
                <strong>{{ lesson.title }}</strong>
                <small>{{ statusText(lesson.id) }}</small>
              </button>
            </div>
          </div>
        </details>
        <button
          class="expand"
          type="button"
          :aria-label="expanded ? t('Exit full screen') : t('Expand graph')"
          :title="expanded ? t('Exit full screen') : t('Expand graph')"
          @click="expanded ? overlay?.close() : expandMap()"
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path
              :d="
                expanded
                  ? 'M9 3v6H3m12-6v6h6M3 15h6v6m6 0v-6h6'
                  : 'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6'
              "
            />
          </svg>
        </button>
      </header>
      <ProgramGraph
        v-if="field"
        :key="field.id"
        :field-id="field.id"
        :course-id="typeof route.query.course === 'string' ? route.query.course : undefined"
        @select="selectInProgram"
      />
      <div v-else class="graph-layout" :class="{ inspecting }">
        <section ref="map" class="graph-map panel" :aria-label="t('Shared lesson map')">
          <LessonGraphCanvas
            ref="canvas"
            :nodes="lessonGraphNodes"
            :course-by-module="courseByModule"
            :edges="lessonGraphEdges"
            :statuses="statuses"
            :status-text="statusText"
            :show-progress="session.active"
            :selected-id="lessonId"
            :path-ids="path.map((lesson) => lesson.id)"
            :target-ids="targetIds"
            :focus-ids="focusIds"
            @select="inspect"
          />
          <p class="map-legend muted">
            <button
              type="button"
              class="locate"
              :aria-label="t('Centre selected lesson')"
              @click="canvas?.locate()"
              :title="t('Centre selected lesson')"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="7" />
                <path d="M12 2v5m0 10v5M2 12h5m10 0h5" />
                <circle cx="12" cy="12" r="1" />
              </svg>
            </button>
            <span><i class="legend-ready"></i>{{ session.active ? t('Ready') : t('Available to read') }}</span>
            <span v-if="Object.values(statuses).includes('learning')"
              ><i class="legend-learning"></i>{{ t('In progress') }}</span
            >
            <span><i class="legend-locked"></i>{{ t('Later') }}</span>
            <span v-if="session.active"><i class="legend-mastered"></i>{{ t('Mastered') }}</span>
          </p>
        </section>

        <aside
          ref="panel"
          v-if="selected && inspecting"
          class="panel path-panel"
          aria-labelledby="selected-lesson"
          tabindex="-1"
        >
          <div class="status-line">
            <span class="status" :class="statusOf(selected.id)">{{
              statusText(selected.id)
            }}</span>
            <span v-if="selected.available && selected.estimatedMinutes !== undefined" class="time"
              ><svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="9" />
                <path d="M12 7v5l3 2" /></svg
              >{{ t('{n} min', { n: selected.estimatedMinutes }) }}</span
            >
            <button
              type="button"
              class="dismiss"
              :aria-label="t('Close lesson details')"
              @click="closePanel"
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-linecap="round"
                stroke-width="2"
                aria-hidden="true"
              >
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
          <h2 id="selected-lesson" aria-live="polite">{{ selected.title }}</h2>
          <div class="path-actions">
            <RouterLink
              v-if="selected.course?.id"
              class="ui-button"
              :to="{
                name: 'course',
                params: { courseId: selected.course?.id },
                query: {
                  field: browseField,
                  lesson: selected.available ? selected.id : undefined,
                  view: selected.available ? route.query.view : undefined,
                },
              }"
              >{{ selected.available ? t('Browse lesson') : t('View all lesson titles') }}</RouterLink
            >
            <RouterLink
              v-if="content && selected.course && selected.available && !needsSteps"
              class="ui-button primary"
              :to="playRoute(selected.course.id + ':' + selected.id)"
            >{{ t('Learn this') }}</RouterLink>
            <RouterLink
              v-if="selected.available"
              class="ui-button"
              to="/learn"
              @click="toggleSelection([selected.id])"
            >
              {{ isTargetLesson(selected.id) ? t('Remove lesson') : t('Add lesson') }}
            </RouterLink>
            <RouterLink
              v-if="courseId && selected.course?.id === courseId && courseLessons.length"
              class="course-goal"
              to="/learn"
              @click="toggleSelection(courseLessons.map((lesson) => lesson.id))"
            >
              {{
                courseLessons.every((l) => isTargetLesson(l.id))
                  ? t('Remove course')
                  : t('Add course')
              }}
            </RouterLink>
          </div>
          <LessonPrerequisites v-if="content && needsSteps" :lesson-id="selected.id" in-graph />
          <div>
            <p v-if="selectedCourseName" class="selected-course muted">{{ selectedCourseName }}</p>
            <p class="muted">{{ selected.summary }}</p>
          </div>
          <div v-if="session.active && path.length > 1" class="path-progress">
            <label for="path-progress"
              >{{ t('Mastered on this path') }}
              <strong>{{ masteredSteps }} / {{ path.length }}</strong></label
            >
            <progress id="path-progress" :max="path.length" :value="masteredSteps" />
          </div>
          <div class="dependency-summary">
            <div>
              <h3>{{ t('Direct prerequisites') }}</h3>
              <p v-if="!directPrerequisites.length" class="muted">
                {{ t('No earlier skills required.') }}
              </p>
              <ul v-else class="dependency-list" :aria-label="t('Direct prerequisites')">
                <li v-for="node in directPrerequisites" :key="node.lessonId">
                  <button type="button" class="dependency-node" @click="inspect(node.lessonId)">
                    {{ node.shortTitle ?? node.title }}
                  </button>
                </li>
              </ul>
            </div>
            <div v-if="dependentNodes.length">
              <h3>{{ t('Used directly by') }}</h3>
              <ul class="dependency-list" :aria-label="t('Lessons using this skill directly')">
                <li v-for="node in dependentNodes" :key="node.lessonId">
                  <button type="button" class="dependency-node" @click="inspect(node.lessonId)">
                    {{ node.shortTitle ?? node.title }}
                  </button>
                </li>
              </ul>
            </div>
          </div>
          <details
            class="path-detail"
            :key="selected.id"
            :open="path.length <= 30 && needsSteps"
          >
            <summary>
              {{ t('Full learning path') }}
              <span v-if="path.length > 1"
                >· {{ t('{n} earlier skills', { n: path.length - 1 }) }}</span
              >
            </summary>
            <ol class="path-steps">
              <li v-for="(step, index) in path" :key="step.id">
                <span class="step-badge" aria-hidden="true">{{
                  session.active && getLessonState(step.id) === 'mastered' ? '✓' : index + 1
                }}</span>
                <button
                  type="button"
                  :aria-pressed="step.id === selected.id"
                  @click="inspect(step.id)"
                >
                  {{ step.title }}
                </button>
                <small>{{ statusText(step.id) }}</small>
              </li>
            </ol>
          </details>
        </aside>
      </div>
    </div>
  </Teleport>
  </template>
</template>

<style scoped>
.no-map { display: grid; justify-items: start; gap: 1rem; max-width: 46rem; margin: auto; padding: 2rem 1rem; }
.graph-page {
  display: grid;
  container-type: inline-size;
  height: 100%;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: auto minmax(0, 1fr);
  padding: max(10px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right)) 12px
    max(12px, env(safe-area-inset-left));
  gap: 10px;
}
.graph-heading,
.status-line,
.path-actions,
.path-progress label,
.index-node,
.map-legend {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.graph-heading {
  position: relative;
  z-index: 3;
  padding-inline: 5px;
}
.graph-heading .page-title {
  margin: 0;
  font-size: clamp(20px, 2.2vw, 26px);
}
.graph-heading p,
.selected-course,
.status-line,
.path-progress,
.course-goal {
  font-size: 13px;
  font-weight: 600;
}
.graph-scope {
  position: relative;
  display: flex;
  align-items: center;
  color: var(--color-accent);
  margin-left: auto;
  width: min(36%, 21rem);
}
.graph-scope svg {
  position: absolute;
  pointer-events: none;
}
.graph-scope svg:first-child {
  left: 14px;
}
.graph-scope svg:last-child {
  right: 14px;
}
.graph-scope select {
  width: 100%;
  min-width: 0;
  appearance: none;
  color: var(--color-accent-strong);
  background: white;
  border-radius: 14px;
  min-height: 44px;
  border: 1px solid var(--color-border);
  font-size: 14px;
  font-weight: 650;
  padding: 8px 40px;
  text-overflow: ellipsis;
}

.expand,
.dismiss,
.locate {
  border-radius: 50%;
  min-width: 44px;
  min-height: 44px;
  border: 1px solid var(--color-border);
  background: white;
  display: grid;
  place-items: center;
  color: var(--color-accent-strong);
}
.dismiss,
.locate {
  border: none;
  color: #205c46;
  background: transparent;
}
.dismiss {
  margin-left: auto;
  margin-right: -6px;
}
.locate {
  min-height: 36px;
  min-width: 36px;
}
.expand:hover,
.dismiss:hover,
.locate:hover {
  background: #e2f5eb;
}
.time {
  display: flex;
  align-items: center;
  gap: 5px;
}
.expanded-map {
  inset: 0;
  padding: 0;
  margin: 0;
  border: none;
  width: 100%;
  max-width: none;
  height: 100dvh;
  max-height: 100dvh;
  background: var(--color-background);
  color: var(--color-text);
  overflow: hidden;
  overscroll-behavior: contain;
}
.expanded {
  padding-bottom: max(10px, env(safe-area-inset-bottom));
}
.lesson-index summary {
  display: flex;
  align-items: center;
  gap: 7px;
  list-style: none;
  background: white;
  color: var(--color-text);
  border: 1px solid var(--color-border);
  border-radius: 24px;
  min-height: 44px;
  padding: 8px 15px;
  font-size: 13px;
  font-weight: 650;
  flex: none;
  white-space: nowrap;
  cursor: pointer;
}

.lesson-index summary:hover,
.lesson-index[open] summary {
  background: #e2f5eb;
}
.lesson-index summary::-webkit-details-marker {
  display: none;
}
.search-panel {
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  width: min(100%, 27rem);
  padding: 12px;
  z-index: 5;
  box-shadow: 0 10px 38px #12382c25;
}
.lesson-index input {
  width: 100%;
  min-height: 44px;
  padding: 7px 12px;
  border: 1px solid var(--color-border);
  border-radius: 10px;
  background: white;
  color: var(--color-heading);
  font-size: 16px;
}
.search-results {
  overflow: auto;
  max-height: min(45dvh, 26rem);
  overscroll-behavior: contain;
  margin-top: 8px;
}
.index-node {
  width: 100%;
  padding: 10px;
  min-height: 44px;
  text-align: left;
  background: none;
  border: 0;
  border-radius: 10px;
  color: var(--color-heading);
  font-size: 14px;
}
.index-node small {
  flex: none;
}
.index-node:hover,
.index-node[aria-pressed='true'] {
  background: #e2f5eb;
}
.graph-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr);
  min-height: 0;
  gap: 10px;
}
.graph-layout.inspecting {
  grid-template-columns: minmax(0, 1fr) clamp(300px, 30%, 370px);
}
.graph-map,
.path-panel {
  min-height: 0;
  min-width: 0;
}
.graph-map {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr) auto;
  overflow: hidden;
}
.path-panel {
  --inset: clamp(14px, 1.5vw, 22px);
  display: flex;
  flex-direction: column;
  gap: 14px;
  overflow-y: auto;
  scrollbar-width: thin;
  scroll-padding-top: 56px;
  overscroll-behavior: contain;
  padding: 0 var(--inset) var(--inset);
  font-size: 14px;
  overflow-wrap: anywhere;
}
.path-panel > * {
  flex-shrink: 0;
}
.path-panel h2 {
  font-size: clamp(21px, 2vw, 25px);
  margin-top: -6px;
}
.status-line {
  position: sticky;
  top: 0;
  z-index: 1;
  background: white;
  padding-block: 5px;
  color: var(--color-text-soft);
  justify-content: flex-start;
  gap: 12px;
}
.status {
  background: #edf1f0;
  color: #45565a;
  border-radius: 20px;
  padding: 5px 11px;
  font-size: 12px;
  font-weight: 750;
}
.status.ready,
.status.mastered {
  background: #d9f4e3;
  color: #0b6445;
}
.status.learning {
  background: #ffefcd;
  color: #855209;
}
.selected-course {
  margin-bottom: 4px;
  color: var(--color-accent);
}
.path-progress {
  display: grid;
  gap: 6px;
  color: var(--color-text-soft);
}
.path-progress progress {
  width: 100%;
  height: 7px;
  appearance: none;
  border: 0;
  border-radius: 8px;
  overflow: hidden;
  background: #e6eee6;
}
.path-progress progress::-webkit-progress-bar {
  background: transparent;
}
.path-progress progress::-webkit-progress-value {
  background: var(--color-accent);
}
.path-progress progress::-moz-progress-bar {
  background: var(--color-accent);
}
.path-actions {
  flex-wrap: wrap;
}
.path-actions a {
  flex: auto;
}
.course-goal {
  display: grid;
  place-items: center;
  min-height: 40px;
  text-align: center;
  text-decoration: none;
}
.dependency-summary {
  display: grid;
  gap: 16px;
}
.dependency-summary,
.path-detail {
  border-top: 1px solid var(--color-border);
  padding-top: 15px;
}
.dependency-summary h3,
.path-detail summary {
  font-size: 14px;
  font-weight: 750;
  margin: 0 0 7px;
}
.dependency-list {
  list-style: none;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 0;
}
.dependency-node {
  font-size: 13px;
  font-weight: 600;
  color: #164f42;
  border: 1px solid #d6e8df;
  border-radius: 10px;
  background: #eff8f3;
  padding: 6px 11px;
  min-height: 40px;
}
.dependency-node:hover,
.path-steps button:hover {
  background: #d8f6df;
}
.path-detail summary {
  cursor: pointer;
}
.path-steps {
  display: grid;
  list-style: none;
  padding: 6px 0 0;
}
.path-steps li {
  display: grid;
  grid-template-columns: 26px minmax(0, 1fr);
  column-gap: 9px;
  align-items: center;
  padding: 6px 0;
}
.step-badge {
  display: grid;
  grid-row: span 2;
  place-content: center;
  border-radius: 50%;
  width: 26px;
  height: 26px;
  background: #e6f3eb;
  color: #215843;
  font-size: 12px;
}
.path-steps button {
  border: 0;
  background: none;
  text-align: left;
  color: var(--color-accent-strong);
  font-weight: 650;
  padding: 0;
}
.path-steps button[aria-pressed='true'] {
  text-decoration: underline;
}
.path-steps small {
  color: var(--color-text-soft);
}
.map-legend {
  justify-content: center;
  gap: 5px 16px;
  padding: 1px 6px;
  border-top: 1px solid var(--color-border);
  font-size: 12px;
  font-weight: 600;
}
.map-legend span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.map-legend i {
  width: 9px;
  height: 9px;
  border-radius: 50%;
}
.legend-ready {
  background: #16834b;
}
.legend-locked {
  background: #6a7d75;
}
.legend-mastered {
  background: #17644e;
}
.legend-learning {
  background: #bd5b10;
}
@container (max-width: 740px) {
  .graph-heading {
    padding-inline: 0;
    gap: 6px;
  }
  .graph-heading > div > p {
    display: none;
  }
  .lesson-index summary {
    padding: 10px;
    min-width: 44px;
    justify-content: center;
  }
  .lesson-index summary span {
    display: none;
  }
  .graph-scope {
    flex: 1;
    max-width: 22rem;
    min-width: 0;
  }
  .graph-layout.inspecting {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr) min(28dvh, 232px);
    gap: 6px;
  }
  .path-panel {
    --inset: 14px;
    gap: 10px;
    border-radius: 20px 20px 14px 14px;
    box-shadow: 0 -4px 16px #163b2d0b;
    font-size: 13px;
  }
  .status-line {
    padding-block: 0;
    font-size: 12px;
  }
  .status {
    padding: 3px 9px;
  }
  .path-panel h2 {
    font-size: 18px;
  }
  .path-actions a {
    font-size: 13px;
    padding-inline: 8px;
  }
  .map-legend {
    font-size: 11px;
    gap: 8px;
  }
  .map-legend span {
    gap: 4px;
  }
}
@container (max-width: 520px) {
  .graph-heading .page-title {
    text-transform: capitalize;
    font-size: 19px;
  }
  .graph-heading .page-title span,
  .graph-heading:not(.field-map) .graph-scope svg:first-child {
    display: none;
  }
  .graph-scope select {
    padding: 6px 27px 6px 10px;
    font-size: 13px;
  }
  .field-map .graph-scope select {
    padding-left: 44px;
  }
  .graph-scope svg:last-child {
    right: 7px;
  }
  .map-legend {
    padding: 0 3px;
    font-size: clamp(10px, 3cqw, 11px);
    gap: 6px;
  }
  .map-legend i {
    width: 7px;
    height: 7px;
  }
}
@container (max-width: 370px) {
  /* Keep the heading accessible while making room for the full field name. */
  .field-map .page-title {
    position: absolute;
    clip-path: inset(50%);
  }
}
@media (max-width: 760px), (max-height: 540px) {
  .graph-page {
    padding-top: max(6px, env(safe-area-inset-top));
    padding-inline: max(6px, env(safe-area-inset-left)) max(6px, env(safe-area-inset-right));
    gap: 6px;
  }
  .graph-page:not(.expanded) {
    padding-bottom: 6px;
  }
}
@media (max-height: 540px) {
  .map-legend {
    display: none;
  }
  @container (min-width: 550px) {
    .graph-layout.inspecting {
      grid-template-columns: minmax(0, 1fr) 260px;
      grid-template-rows: minmax(0, 1fr);
    }
  }
}
</style>
