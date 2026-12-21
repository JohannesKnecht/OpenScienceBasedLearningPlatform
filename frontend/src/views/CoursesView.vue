<script setup lang="ts">
import CourseList from '../components/CourseList.vue'
import ProgramCourses from '../components/ProgramCourses.vue'
import FieldPicker from '../components/FieldPicker.vue'
import { useLearningWorkspace } from '../lib/workspace'

const { catalog, progress } = useLearningWorkspace()
const { targetLessonIds, selectedModules, clearTargetLessons, selectedPaths, toggleSelection } =
  progress
</script>

<template>
  <div class="catalog">
    <header>
      <div class="catalog-heading">
        <h1 class="page-title">Courses</h1>
        <button
          v-if="targetLessonIds.length || selectedModules.length"
          class="ui-button"
          @click="clearTargetLessons"
        >
          Clear selection
        </button>
      </div>
      <div
        v-if="selectedPaths.length || selectedModules.length"
        class="active-courses"
        aria-label="In your study plan"
      >
        <button
          type="button"
          v-for="group in selectedPaths"
          :key="group.courseId"
          :aria-label="'Remove from plan, ' + catalog.getCourse(group.courseId)?.title"
          @click="toggleSelection(group.targets)"
        >
          {{ catalog.getCourse(group.courseId)?.title }} <span aria-hidden="true">×</span>
        </button>
        <button
          type="button"
          v-for="unit in selectedModules"
          :key="unit.id"
          :aria-label="'Remove from plan, ' + unit.title"
          @click="progress.toggleModule(unit.id)"
        >
          {{ unit.title }} <span aria-hidden="true">×</span>
        </button>
      </div>
    </header>
    <FieldPicker v-slot="{ courses, field }">
      <div v-if="field || courses.length > 1">
        <h2>{{ field ? field.title : 'Foundation courses' }}</h2>
        <p class="muted" v-if="!field">Choose a field above to explore the full course sequence.</p>
      </div>
      <ProgramCourses v-if="field" :field-id="field.id" />
      <h2 v-if="field">Foundation courses</h2>
      <CourseList :course-ids="courses.map((c) => c.id)" />
    </FieldPicker>
  </div>
</template>

<style scoped>
.active-courses {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 12px;
}
.active-courses button {
  cursor: pointer;
  background: #e4f5ea;
  border: 1px solid #cce4d5;
  color: #165442;
  border-radius: 1rem;
  font-size: 13px;
  font-weight: 650;
  min-height: 40px;
  padding: 5px 12px;
  display: inline-flex;
  align-items: center;
  gap: 10px;
}
.active-courses span {
  font-size: 18px;
}

.catalog {
  max-width: 56rem;
  margin: auto;
  display: grid;
  gap: 24px;
}
.catalog-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 10px;
}
.catalog-heading h1 {
  margin: 0;
}
h2 {
  font-size: 21px;
}
.muted {
  margin-top: 5px;
  font-size: 14px;
}
.catalog-heading {
  margin-bottom: 0;
}
</style>
