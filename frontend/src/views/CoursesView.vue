<script setup lang="ts">
import CourseList from '../components/CourseList.vue'
import SemesterPicker from '../components/SemesterPicker.vue'
import { useLearningProgress } from '../lib/workspace'

const { targetLessonIds, clearTargetLessons } = useLearningProgress()
</script>

<template>
  <div class="catalog">
    <header>
      <div class="catalog-heading">
        <h1 class="page-title">Courses</h1>
        <button v-if="targetLessonIds.length" class="ui-button" @click="clearTargetLessons">
          Clear goal
        </button>
      </div>
    </header>
    <SemesterPicker v-slot="{ courses, field }">
      <div v-if="field || courses.length > 1">
        <h2>{{ field ? field.title + ' · Semester 1' : 'All courses' }}</h2>
        <p class="muted">Setting a goal includes the lessons you need first.</p>
      </div>
      <CourseList :course-ids="courses.map((c) => c.id)" />
    </SemesterPicker>
  </div>
</template>

<style scoped>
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
