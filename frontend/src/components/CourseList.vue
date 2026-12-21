<script setup lang="ts">
import CourseChallenges from './CourseChallenges.vue'
import SubjectArt from './SubjectArt.vue'
import { computed, nextTick } from 'vue'
import { useLearningWorkspace } from '../lib/workspace'

const props = defineProps<{ courseIds?: string[] }>()
const { catalog, progress } = useLearningWorkspace()
const courses = computed(() =>
  (props.courseIds?.flatMap((id) => catalog.getCourse(id) ?? []) ?? catalog.allCourses).map(
    (course) => {
      const ids = catalog.getOrderedCourseLessons(course.id).map((l) => l.id)
      const path = catalog.getLessonGraphPathLessonIds(ids)
      const done = path.filter((id) => progress.getLessonState(id) === 'mastered').length
      const shared = new Map<string, string[]>()
      for (const id of path) {
        const owner = catalog.getLessonModule(id)?.courseId
        if (!owner || course.id === owner) continue
        const required = shared.get(owner) ?? []
        required.push(id)
        shared.set(owner, required)
      }
      const dependencies = Array.from(shared, ([courseId, required]) => ({
        id: courseId,
        title: catalog.getCourse(courseId)?.title,
        count: required.length,
        first: required.find((id) => progress.getLessonState(id) !== 'mastered') ?? required[0],
      }))
      return {
        ...course,
        dependencies,
        modules: catalog.getCourseModules(course.id),
        ids,
        path,
        prerequisites: path.length - ids.length,
        done,
        active: ids.length > 0 && ids.every(progress.isTargetLesson),
      }
    },
  ),
)

async function toggleGoal(event: MouseEvent, ids: string[]) {
  const card = (event.currentTarget as HTMLButtonElement).closest('article')
  progress.toggleSelection(ids)
  await nextTick()
  // Keep the new start button above the mobile navigation after the card expands.
  card?.querySelector('.start')?.scrollIntoView?.({ block: 'nearest' })
}
</script>

<template>
  <section class="courses" aria-label="Available courses">
    <article
      v-for="course in courses"
      :key="course.id"
      :aria-labelledby="'course-' + course.id"
      class="panel"
      :class="{ active: course.active }"
    >
      <RouterLink
        class="subject"
        :data-course="course.id"
        :to="{
          name: 'course',
          params: { courseId: course.id },
          query: { field: $route.query.field },
        }"
        :aria-label="course.title"
      >
        <SubjectArt :subject="course.id" />
        <div class="eyebrow">
          {{ course.ids.length }} {{ course.ids.length === 1 ? 'lesson' : 'lessons' }}
          <span v-if="course.prerequisites"
            >· {{ course.prerequisites }}
            {{ course.prerequisites === 1 ? 'prerequisite' : 'prerequisites' }}</span
          >
        </div>
        <h2 :id="'course-' + course.id">{{ course.title }}</h2>
        <span class="browse">Browse contents <span aria-hidden="true">→</span></span>
      </RouterLink>
      <p>{{ course.description }}</p>
      <details v-if="course.dependencies.length" class="shared">
        <summary>
          Prerequisites · {{ course.dependencies.length }}
          {{ course.dependencies.length === 1 ? 'course' : 'courses' }}
        </summary>
        <RouterLink
          v-for="dep in course.dependencies"
          :key="dep.id"
          :to="{ name: 'graph', query: { course: course.id, lesson: dep.first } }"
        >
          <span>{{ dep.title }}</span
          ><span>{{ dep.count }} {{ dep.count === 1 ? 'lesson' : 'lessons' }} ↗</span>
        </RouterLink>
      </details>
      <details v-if="course.entry || course.modules.length > 1">
        <summary>Course outline</summary>
        <p v-if="course.entry">{{ course.entry }}</p>
        <ol>
          <li v-for="unit in course.modules" :key="unit.id">
            {{ unit.title }} · {{ unit.lessonIds.length }}
          </li>
        </ol>
      </details>
      <div class="progress">
        <progress :value="course.done" :max="course.path.length" :aria-label="course.title" />{{
          course.done
        }}
        / {{ course.path.length }}
      </div>
      <div class="links">
        <button
          class="ui-button"
          :aria-pressed="course.active"
          :aria-label="(course.active ? 'Remove course, ' : 'Add course, ') + course.title"
          @click="toggleGoal($event, course.ids)"
        >
          {{ course.active ? '✓ Added' : 'Add course' }}
        </button>
        <RouterLink
          :to="{ name: 'graph', query: { course: course.id } }"
          :aria-label="'Graph for ' + course.title"
          >Graph</RouterLink
        >
        <RouterLink
          v-if="$router.hasRoute('workshop-' + course.id)"
          :to="{ name: 'workshop-' + course.id }"
          >Open lab</RouterLink
        >
      </div>
      <RouterLink
        v-if="course.active"
        class="ui-button primary start"
        :to="{ name: 'learn', query: { session: 'active' } }"
      >
        Start learning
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
      <CourseChallenges
        v-if="course.challenges?.length"
        :course-title="course.title"
        :challenges="course.challenges"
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
  cursor: pointer;
  color: var(--color-accent-strong);
  font-weight: 700;
}
details {
  font-size: 14px;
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
  gap: 20px;
}
article {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 20px;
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
  margin-top: auto;
  padding-top: 6px;
  font-size: 13px;
}
progress {
  flex: 1;
  min-width: 0;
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
  margin-top: 9px;
  font-size: 13px;
  font-weight: 720;
}
.subject {
  color: var(--color-heading);
  text-decoration: none;
  margin: -20px -20px 4px;
  padding: 20px;
  min-height: 132px;
  border-radius: 19px 19px 0 0;
  background: #d6f5df;
  display: flex;
  flex-direction: column;
  justify-content: center;
  position: relative;
  padding-right: 39%;
}
.subject[data-course='materials-science'],
.subject[data-course='linear-algebra'],
.subject[data-course='computer-science'] {
  background: #e8e4ff;
}
.subject[data-course='data-science'] {
  background: #d3f4e3;
}
.subject[data-course='machine-learning'] {
  background: #cff3f1;
}
.subject[data-course='artificial-intelligence'] {
  background: #ffe4cf;
}
.subject[data-course='economics'],
.subject[data-course='school-math'] {
  background: #fff1be;
}
.subject[data-course='chemistry'],
.subject[data-course='engineering-math'] {
  background: #ffebcc;
}
.subject[data-course='civil-engineering'],
.subject[data-course='measurement'],
.subject[data-course='calculus'],
.subject[data-course='physics-1'] {
  background: #dceeff;
}
.subject[data-course='psychology'],
.subject[data-course='anatomy'],
.subject[data-course='medicine'],
.subject[data-course='physics-2'] {
  background: #ffe0e8;
}
.subject svg {
  width: 30%;
  position: absolute;
  right: 4%;
}
.subject h2 {
  margin-top: 7px;
  letter-spacing: -0.03em;
  font-size: 20px;
  font-weight: 800;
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
