<script lang="ts">
import { computed, nextTick, reactive } from 'vue'
import { masteredTopics } from '../lib/goals'
import { solvedInRow, solvedRows } from '../lib/smallLessons'
import type { LessonGraphNode } from '../runtime/catalog'
import type { LearningWorkspace } from '../lib/workspace'

// A semester has its own list. Share one snapshot across lists in the same workspace.
function makeIndex(workspace: LearningWorkspace) {
  const { catalog, progress, session } = workspace
  const rows = new Map(catalog.lessonGraphNodes.map(node => {
    const lesson = catalog.getLesson(node.lessonId)!
    const owner = catalog.getModule(node.moduleId)!.courseId
    return [node.lessonId, { node, lesson, owner, size: lesson.size ?? 1 }] as const
  }))
  const selection = computed(() => new Set(progress.targetLessonIds.value))
  const summaries = computed(() => {
    const known = session.active ? masteredTopics(workspace) : new Set<string>()
    const records = session.active ? solvedRows(progress.progressState.solvedUnits) : undefined
    const completed = new Map<string, number>()
    if (records) {
      for (const [id, row] of rows) {
        const solved = records.get(row.owner + ':' + id)
        if (known.has(id)) completed.set(id, row.size)
        else if (solved) completed.set(id, solvedInRow(row.lesson, solved))
      }
    }

    // Follow each prerequisite once, even when several paths lead to it.
    function closure(ids: string[], stopAtMastery: boolean) {
      const visited = new Set(ids)
      for (const id of visited) {
        if (stopAtMastery && known.has(id)) continue
        for (const prior of rows.get(id)!.node.prerequisiteLessonIds) visited.add(prior)
      }
      return visited
    }
    function earlier(a: LessonGraphNode, b: LessonGraphNode) {
      return a.level - b.level || a.order - b.order
    }
    function summarize(id: string, ids: string[]) {
      const all = closure(ids, false)
      // Keep already mastered steps, but omit unfinished steps behind a mastered one.
      const ahead = known.size ? closure(ids, true) : all
      const shared = new Map<string, { first: LessonGraphNode; next?: LessonGraphNode; count: number }>()
      let done = 0
      let total = 0
      for (const key of all) {
        const mastered = known.has(key)
        if (!mastered && !ahead.has(key)) continue
        const { node, owner, size } = rows.get(key)!
        total += size
        done += completed.get(key) ?? 0
        if (owner === id) continue
        let group = shared.get(owner)
        if (!group) {
          group = { first: node, count: 0 }
          shared.set(owner, group)
        }
        group.count += size
        if (earlier(node, group.first) < 0) group.first = node
        if (!mastered && (!group.next || earlier(node, group.next) < 0)) group.next = node
      }
      const dependencies = [...shared]
        .sort(([, a], [, b]) => earlier(a.first, b.first))
        .map(([course, group]) => ({
          id: course,
          title: catalog.getCourse(course)?.title,
          count: group.count,
          to: { name: 'graph', query: { course, lesson: (group.next ?? group.first).lessonId } },
        }))
      return { dependencies, done, total }
    }
    const cache = new Map<string, ReturnType<typeof summarize>>()
    return (id: string, ids: string[]) => {
      let result = cache.get(id)
      if (!result) {
        result = summarize(id, ids)
        cache.set(id, result)
      }
      return result
    }
  })
  return { selection, summaries }
}

const indexes = new WeakMap<LearningWorkspace, ReturnType<typeof makeIndex>>()
</script>

<script setup lang="ts">
import { useRoute } from 'vue-router'
import CourseChallenges from './CourseChallenges.vue'
import SubjectArt, { fieldArt } from './SubjectArt.vue'
import { courseStatus } from '../lib/programCourse'
import { useLearningWorkspace } from '../lib/workspace'
import { t } from '../lib/language'

const props = defineProps<{ courseIds?: string[] }>()
const route = useRoute()
function browseContext(courseId: string) {
  const { field, lesson, view, course } = route.query
  return { field, lesson: course === courseId ? lesson : undefined, view: course === courseId ? view : undefined }
}
const workspace = useLearningWorkspace()
const { catalog, content, progress } = workspace
const program = new Map((catalog.curriculum.degreeModules ?? []).map((item) => [item.id, item]))
const index = indexes.get(workspace) ?? makeIndex(workspace)
indexes.set(workspace, index)
const expanded = reactive(new Set<string>())
function toggleOutline(event: Event, id: string) {
  if ((event.currentTarget as HTMLDetailsElement).open) expanded.add(id)
  else expanded.delete(id)
}

function lengthOf(id: string) {
  const course = program.get(id)
  if (course) return courseStatus(course, progress.progressState).total
  return catalog.getOrderedCourseLessons(id).reduce((sum, lesson) => sum + (lesson.size ?? 1), 0)
}
function describe(id: string) {
  const course = catalog.getCourse(id)
  if (course) {
    const lessons = catalog.getOrderedCourseLessons(id)
    const all = lessons.map(lesson => lesson.id)
    const ids = lessons.filter(lesson => lesson.metadata.status !== 'unpublished').map(lesson => lesson.id)
    const { dependencies, done, total } = index.summaries.value(id, all)
    const later = course.laterCount ?? 0
    const length = lessons.reduce((sum, lesson) => sum + (lesson.size ?? 1), later)
    const notice = !ids.length ? t('Outline only')
      : ids.length === 1 && ids[0] === all[0] && all.length + later > 1 ? t('First lesson only') : ''
    return {
      ...course,
      subject: id,
      dependencies,
      ids,
      notice,
      units: undefined,
      outline: catalog.getCourseModules(id).map(m => ({
        id: m.id,
        title: m.title,
        size: m.lessonIds.reduce((sum, key) => sum + (catalog.getLesson(key)?.size ?? 1), 0),
      })),
      length,
      done,
      total: total + later,
      active: ids.length > 0 && ids.every(key => index.selection.value.has(key)),
      fieldId: undefined,
    }
  }
  const item = program.get(id)
  if (!item) return
  const field = catalog.getTrack(item.fieldId)
  const status = courseStatus(item, progress.progressState)
  const units = item.units ?? []
  return {
    ...item,
    entry: undefined,
    notice: '',
    ids: undefined,
    subject: field ? fieldArt(field) : id,
    description: item.outcome ?? item.caseTitle,
    length: status.total,
    total: status.total + 1,
    done: status.solved + Number(status.caseStudied),
    active: progress.progressState.selectedModules?.includes(id) ?? false,
    outline: units.map((u) => ({ id: u.id, title: u.title, size: undefined })),
    dependencies: item.requires.map((key) => ({
      id: key,
      title: catalog.getCourse(key)?.title ?? program.get(key)?.title,
      count: lengthOf(key),
      to: program.has(key)
        ? { name: 'module', params: { id: key } }
        : { name: 'course', params: { courseId: key } },
    })),
  }
}
const courses = computed(() => {
  void content?.state.loaded // Titles of lessons may arrive after the list.
  return (props.courseIds ?? catalog.allCourses.map((course) => course.id))
    .map(describe)
    .filter((course) => course !== undefined)
})

async function toggleGoal(event: MouseEvent, id: string, ids?: string[]) {
  const card = (event.currentTarget as HTMLButtonElement).closest('article')
  if (ids) progress.toggleSelection(ids)
  else progress.toggleModule(id)
  await nextTick()
  card?.querySelector('.start')?.scrollIntoView?.({ block: 'nearest' })
}
</script>

<template>
  <section class="courses" :aria-label="t('Available courses')">
    <article
      v-for="course in courses"
      :key="course.id"
      :aria-labelledby="'course-' + course.id"
      class="panel"
      :data-program="course.id"
      :class="{ active: course.active }"
    >
      <RouterLink
        class="subject"
        :data-course="course.id"
        :data-art="course.subject"
        :to="
          course.fieldId
            ? { name: 'module', params: { id: course.id } }
            : {
                name: 'course',
                params: { courseId: course.id },
                query: browseContext(course.id),
              }
        "
        :aria-label="course.title"
      >
        <SubjectArt :subject="course.subject" />
        <div class="eyebrow">
          {{ course.length === 1 ? t('1 lesson') : t('{n} lessons', { n: course.length }) }}
          <span v-if="course.notice"> · {{ course.notice }}</span>
          <span v-if="course.dependencies.length"
            >·
            {{
              course.dependencies.length === 1
                ? t('1 prerequisite')
                : t('{n} prerequisites', { n: course.dependencies.length })
            }}</span
          >
        </div>
        <h2 :id="'course-' + course.id">{{ course.title }}</h2>
        <span class="browse">{{ t('Browse contents') }} <span aria-hidden="true">→</span></span>
      </RouterLink>
      <div class="links">
        <button
          class="ui-button toggle"
          :disabled="course.ids?.length === 0"
          :aria-pressed="course.active"
          :aria-label="
            course.active
              ? t('Remove course, {title}', { title: course.title })
              : t('Add course, {title}', { title: course.title })
          "
          @click="toggleGoal($event, course.id, course.ids)"
        >
          {{ course.active ? t('✓ Added') : t('Add course') }}
        </button>
        <RouterLink
          :to="{
            name: 'graph',
            query: {
              ...browseContext(course.id),
              field: course.fieldId ?? route.query.field,
              course: course.id,
              map: !course.fieldId && route.query.field ? 'lessons' : undefined,
            },
          }"
          :aria-label="t('Graph for {title}', { title: course.title })"
          >{{ t('Graph') }}</RouterLink
        >
        <RouterLink
          v-if="$router.hasRoute('workshop-' + course.id)"
          :to="{ name: 'workshop-' + course.id }"
          >{{ t('Open lab') }}</RouterLink
        >
      </div>
      <RouterLink v-if="course.active && (!content || course.ids?.some(id => content?.canOpen(course.id + ':' + id)))" class="ui-button primary start" to="/learn">
        {{ t('Start learning') }}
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
          <path d="M4 12h16m-7-7 7 7-7 7" />
        </svg>
      </RouterLink>
      <div v-if="workspace.session.active" class="progress">
        <span v-if="course.total && course.done === course.total">{{ t('✓ Studied') }}</span>
        <progress :value="course.done" :max="course.total" :aria-label="course.title" />
        {{
          course.ids && course.total > course.length
            ? t('{done} of {total} with everything it needs', {
                done: course.done,
                total: course.total,
              })
            : t('{done} of {total}', { done: course.done, total: course.total })
        }}
      </div>
      <details @toggle="toggleOutline($event, course.id)">
        <summary>{{ t('Course outline') }}</summary>
        <p v-if="course.description">{{ course.description }}</p>
        <RouterLink v-if="catalog.getCourse(course.id)?.laterCount" :to="{ name: 'course', params: { courseId: course.id }, query: browseContext(course.id) }">{{ t('View all lesson titles') }}</RouterLink>
        <p v-if="course.entry">{{ course.entry }}</p>
        <div v-if="expanded.has(course.id) && course.dependencies.length" class="shared">
          <strong>
            {{ t('Prerequisites') }} ·
            {{
              course.dependencies.length === 1
                ? t('1 course')
                : t('{n} courses', { n: course.dependencies.length })
            }}
          </strong>
          <RouterLink v-for="dep in course.dependencies" :key="dep.id" :to="dep.to">
            <span>{{ dep.title }}</span><span
              >{{ dep.count === 1 ? t('1 lesson') : t('{n} lessons', { n: dep.count }) }} ↗</span
            >
          </RouterLink>
        </div>
        <ol v-if="expanded.has(course.id) && course.outline.length && !catalog.getCourse(course.id)?.laterCount">
          <li v-for="unit in course.outline" :key="unit.id">
            {{ unit.title }}<template v-if="unit.size"> · {{ unit.size }}</template>
          </li>
        </ol>
      </details>
      <CourseChallenges
        v-if="course.challenges?.length"
        :course-id="course.id"
        :course-title="course.title"
        :challenges="course.challenges"
        :units="course.units"
      />
    </article>
  </section>
</template>
<style scoped>
.shared a {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
  padding: 7px 0;
  color: #315d4d;
  font-weight: 600;
}
.shared a span + span {
  flex: none;
  font-size: 12px;
}
summary {
  padding: 10px 0;
  cursor: pointer;
  color: var(--color-accent-strong);
  font-weight: 700;
}
details {
  font-size: 14px;
}
details p,
.shared {
  margin-bottom: 8px;
}
ol {
  padding-left: 1.3rem;
  margin: 8px 0;
}
.progress,
.links {
  display: flex;
  align-items: center;
  gap: 12px;
}
.courses {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 19rem), 1fr));
  gap: 14px;
}
article {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 14px;
  min-width: 0;
  overflow-wrap: anywhere;
}
.active {
  border-color: var(--color-accent);
  box-shadow: 0 0 0 1px var(--color-accent);
}
p,
.progress {
  color: var(--color-text-soft);
  font-size: 14px;
}
.progress {
  flex-wrap: wrap;
  row-gap: 6px;
  margin-top: auto;
  padding-top: 4px;
  font-size: 13px;
}
progress {
  flex: 1 1 130px;
  height: 7px;
  appearance: none;
  border: none;
  background: #e6eee6;
  border-radius: 8px;
  overflow: hidden;
}
progress::-webkit-progress-bar {
  background: transparent;
}
progress::-webkit-progress-value {
  background: var(--color-accent);
}
progress::-moz-progress-bar {
  background: var(--color-accent);
}
.links {
  margin-top: 6px;
  flex-wrap: wrap;
  font-size: 14px;
}
.links a {
  padding: 10px 0;
  font-weight: 700;
  text-decoration: none;
}
.subject:hover .browse,
.subject:focus-visible .browse {
  text-decoration: underline;
}
.browse {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  margin-top: 6px;
  font-size: 13px;
  font-weight: 720;
}
.subject {
  color: var(--color-heading);
  text-decoration: none;
  margin: -14px -14px 0;
  padding: 14px;
  min-height: 108px;
  border-radius: 19px 19px 0 0;
  background: #d6f5df;
  display: flex;
  flex-direction: column;
  justify-content: center;
  position: relative;
  padding-right: 31%;
}
.subject svg {
  width: 24%;
  position: absolute;
  right: 4%;
}
.subject h2 {
  margin-top: 7px;
  letter-spacing: -0.03em;
  font-size: 20px;
  font-weight: 800;
  hyphens: auto;
  overflow-wrap: anywhere;
}
.subject .eyebrow {
  color: #384750;
  letter-spacing: 0.07em;
}

.links button[aria-pressed='true'] {
  background: var(--color-surface-strong);
  border-color: transparent;
  box-shadow: none;
  color: var(--color-accent-strong);
}
.links a:hover {
  text-decoration: underline;
}
</style>
