<script setup lang="ts">
import CourseChallenges from './CourseChallenges.vue'
import SubjectArt, { fieldArt } from './SubjectArt.vue'
import { OUTLINES } from '../content/split'
import { courseStatus } from '../lib/programCourse'
import { solvedInRow, solvedRows } from '../lib/smallLessons'
import { computed, nextTick } from 'vue'
import { useLearningWorkspace } from '../lib/workspace'
import { t } from '../lib/language'

const props = defineProps<{ courseIds?: string[] }>()
const { catalog, content, progress } = useLearningWorkspace()
const program = new Map((catalog.curriculum.degreeModules ?? []).map((item) => [item.id, item]))
/** The small lessons of these topics, and how many of them the learner has solved. */
function count(ids: string[]) {
  const records = solvedRows(progress.progressState.solvedUnits)
  let done = 0
  let total = 0
  for (const id of ids) {
    const lesson = catalog.getLesson(id)!
    const size = lesson.size ?? 1
    const record = records.get(catalog.getLessonModule(id)?.courseId + ':' + id)
    total += size
    done += progress.getLessonState(id) === 'mastered' ? size : solvedInRow(lesson, record)
  }
  return { done, total }
}
function lengthOf(id: string) {
  const course = program.get(id)
  if (course) return courseStatus(course, progress.progressState).total
  return count(catalog.getOrderedCourseLessons(id).map((lesson) => lesson.id)).total
}
function describe(id: string) {
  const course = catalog.getCourse(id)
  if (course) {
    const ids = catalog.getOrderedCourseLessons(id).map((l) => l.id)
    const path = catalog.getLessonGraphPathLessonIds(ids)
    const shared = new Map<string, string[]>()
    for (const key of path) {
      const owner = catalog.getLessonModule(key)?.courseId
      if (!owner || id === owner) continue
      const required = shared.get(owner) ?? []
      required.push(key)
      shared.set(owner, required)
    }
    const dependencies = Array.from(shared, ([courseId, required]) => ({
      id: courseId,
      title: catalog.getCourse(courseId)?.title,
      count: count(required).total,
      to: {
        name: 'graph',
        query: {
          course: courseId,
          lesson:
            required.find((key) => progress.getLessonState(key) !== 'mastered') ?? required[0],
        },
      },
    }))
    return {
      ...course,
      subject: id,
      dependencies,
      ids,
      path,
      units: undefined,
      outline: catalog
        .getCourseModules(id)
        .map((m) => ({ id: m.id, title: m.title, size: count(m.lessonIds).total })),
      length: lengthOf(id),
      ...count(path),
      active: ids.length > 0 && ids.every(progress.isTargetLesson),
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
                query: { field: $route.query.field },
              }
        "
        :aria-label="course.title"
      >
        <SubjectArt :subject="course.subject" />
        <div class="eyebrow">
          {{ course.length === 1 ? t('1 lesson') : t('{n} lessons', { n: course.length }) }}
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
          :to="{ name: 'graph', query: { field: course.fieldId, course: course.id } }"
          :aria-label="t('Graph for {title}', { title: course.title })"
          >{{ t('Graph') }}</RouterLink
        >
        <RouterLink
          v-if="$router.hasRoute('workshop-' + course.id)"
          :to="{ name: 'workshop-' + course.id }"
          >{{ t('Open lab') }}</RouterLink
        >
      </div>
      <RouterLink v-if="course.active" class="ui-button primary start" to="/learn">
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
      <div class="progress">
        <span v-if="course.total && course.done === course.total">{{ t('✓ Studied') }}</span>
        <progress :value="course.done" :max="course.total" :aria-label="course.title" />
        {{
          course.total > course.length + 1
            ? t('{done} of {total} with everything it needs', {
                done: course.done,
                total: course.total,
              })
            : t('{done} of {total}', { done: course.done, total: course.total })
        }}
      </div>
      <details @toggle="content?.load([OUTLINES])">
        <summary>{{ t('Course outline') }}</summary>
        <p>{{ course.description }}</p>
        <p v-if="course.entry">{{ course.entry }}</p>
        <div v-if="course.dependencies.length" class="shared">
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
        <ol v-if="course.outline.length">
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
.subject[data-art='materials-science'],
.subject[data-art='linear-algebra'],
.subject[data-art='computer-science'] {
  background: #e8e4ff;
}
.subject[data-art='data-science'] {
  background: #d3f4e3;
}
.subject[data-art='machine-learning'] {
  background: #cff3f1;
}
.subject[data-art='artificial-intelligence'] {
  background: #ffe4cf;
}
.subject[data-art='economics'],
.subject[data-art='school-math'] {
  background: #fff1be;
}
.subject[data-art='chemistry'],
.subject[data-art='engineering-math'] {
  background: #ffebcc;
}
.subject[data-art='civil-engineering'],
.subject[data-art='measurement'],
.subject[data-art='calculus'],
.subject[data-art='physics-1'] {
  background: #dceeff;
}
.subject[data-art='psychology'],
.subject[data-art='anatomy'],
.subject[data-art='medicine'],
.subject[data-art='physics-2'] {
  background: #ffe0e8;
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
