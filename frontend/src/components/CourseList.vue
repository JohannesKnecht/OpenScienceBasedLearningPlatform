<script setup lang="ts">
import SubjectArt from './SubjectArt.vue'
import { computed } from 'vue'
import { useLearningWorkspace } from '../lib/workspace'

const { catalog, progress } = useLearningWorkspace()
const courses = computed(() =>
  catalog.allCourses.map((course) => {
    const ids = catalog.getOrderedCourseLessons(course.id).map((l) => l.id)
    const path = catalog.getLessonGraphPathLessonIds(ids)
    const done = path.filter((id) => progress.getLessonState(id) === 'mastered').length
    return {
      ...course,
      modules: catalog.getCourseModules(course.id),
      ids,
      path,
      done,
      active:
        ids.length === progress.targetLessonIds.value.length && ids.every(progress.isTargetLesson),
    }
  }),
)
</script>

<template>
  <section class="library" aria-labelledby="course-heading">
    <div class="heading">
      <h2 id="course-heading">Courses</h2>
      <button
        v-if="progress.targetLessonIds.value.length"
        class="ui-button"
        @click="progress.setLearningGoal([])"
      >
        Clear goal
      </button>
    </div>
    <div class="courses">
      <article
        v-for="course in courses"
        :key="course.id"
        class="panel"
        :class="{ active: course.active }"
      >
        <div class="subject" :data-course="course.id">
          <SubjectArt :subject="course.id" />
          <div class="eyebrow">
            {{ course.ids.length }} lessons
            <span v-if="course.ids.length !== course.path.length"
              >· {{ course.path.length - course.ids.length }} prerequisites</span
            >
          </div>
          <h3>{{ course.title }}</h3>
        </div>
        <p>{{ course.description }}</p>
        <details v-if="course.modules.length > 1">
          <summary>{{ course.modules.length }} modules</summary>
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
            @click="progress.setLearningGoal(course.active ? [] : course.ids)"
          >
            {{ course.active ? '✓ Current goal' : 'Set goal' }}
          </button>
          <RouterLink :to="{ name: 'graph', query: { course: course.id } }">Graph</RouterLink>
          <RouterLink
            v-if="$router.hasRoute('workshop-' + course.id)"
            :to="{ name: 'workshop-' + course.id }"
            >Open lab</RouterLink
          >
        </div>
      </article>
    </div>
  </section>
</template>
<style scoped>
summary {
  cursor: pointer;
  color: var(--color-accent-strong);
  font-weight: 600;
}
details {
  font-size: 14px;
}
ol {
  padding-left: 1.3rem;
  margin: 8px 0;
}
.library {
  width: 100%;
  max-width: 46rem;
  margin: auto;
}
.heading,
.progress,
.links {
  display: flex;
  align-items: center;
  gap: 12px;
}
.heading {
  justify-content: space-between;
  margin: 10px 0 16px;
}
.courses {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 19rem), 1fr));
  gap: 14px;
}
article {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 20px;
}
.active {
  border-color: var(--color-accent);
  box-shadow: inset 0 0 0 1px var(--color-accent);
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
}
.subject {
  margin: -20px -20px 4px;
  padding: 20px;
  min-height: 132px;
  border-radius: 19px 19px 0 0;
  background: #d6f5df;
  display: flex;
  flex-direction: column;
  justify-content: center;
  position: relative;
  padding-right: 34%;
}
.subject[data-course='computer-science'] {
  background: #e8e4ff;
}
.subject[data-course='engineering-math'] {
  background: #ffebcc;
}
.subject[data-course='physics-1'] {
  background: #dceeff;
}
.subject[data-course='physics-2'] {
  background: #ffe0e8;
}
.subject svg {
  width: 30%;
  position: absolute;
  right: 4%;
}
.subject h3 {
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
summary {
  cursor: pointer;
  font-weight: 700;
}
.links a {
  font-weight: 700;
  text-decoration: none;
}
.links a:hover {
  text-decoration: underline;
}
</style>
