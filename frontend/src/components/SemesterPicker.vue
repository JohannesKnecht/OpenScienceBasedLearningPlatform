<script setup lang="ts">
import { computed } from 'vue'
import { useLearningWorkspace } from '../lib/workspace'
import { useRoute } from 'vue-router'
import SubjectArt from './SubjectArt.vue'

const { catalog, progress } = useLearningWorkspace()
const route = useRoute()
const illustrations: Record<string, string> = {
  'field-physics': 'physics-1',
  'field-math': 'calculus',
  'field-ee': 'electrical-engineering',
  'field-med': 'medicine',
}
const fields = catalog.allTracks.filter((track) => track.tags.includes('first-semester'))
const selected = computed(() => fields.find((track) => track.id === route.query.field))
const courses = computed(() =>
  selected.value ? catalog.getTrackCourses(selected.value.id) : catalog.allCourses,
)
const ids = computed(() =>
  courses.value.flatMap((c) => catalog.getOrderedCourseLessons(c.id).map((l) => l.id)),
)
const active = computed(
  () =>
    ids.value.length === progress.targetLessonIds.value.length &&
    ids.value.every(progress.isTargetLesson),
)
</script>

<template>
  <section v-if="fields.length" aria-labelledby="study-fields">
    <div class="section-title">
      <h2 id="study-fields">First semester</h2>
      <RouterLink v-if="selected" to="/courses">All fields</RouterLink>
    </div>
    <p class="muted">
      Choose a field for a suggested course plan. Shared lessons count across fields.
    </p>
    <div class="fields">
      <RouterLink
        v-for="field in fields"
        :key="field.id"
        :to="{ name: 'courses', query: selected === field ? {} : { field: field.id } }"
        :class="{ chosen: selected === field }"
        :aria-current="selected === field ? 'true' : undefined"
        :data-field="field.id"
      >
        <SubjectArt :subject="illustrations[field.id] ?? field.courseIds[0]!" />
        <span>{{ field.title }}</span>
      </RouterLink>
    </div>
    <div v-if="selected" class="plan" aria-live="polite">
      <div>
        <p>{{ selected.description }}</p>
        <small
          >{{ courses.length }} courses ·
          {{ catalog.getLessonGraphPathLessonIds(ids).length }} lessons including
          prerequisites</small
        >
      </div>
      <RouterLink v-if="active" class="ui-button primary" to="/learn">Open study plan →</RouterLink>
      <button v-else type="button" class="ui-button primary" @click="progress.setLearningGoal(ids)">
        Set semester goal
      </button>
    </div>
  </section>
  <slot :courses="courses" :field="selected" />
</template>
<style scoped>
.section-title,
.plan {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
}
h2 {
  font-size: 21px;
}
.section-title a {
  font-size: 14px;
  font-weight: 650;
}
.muted {
  margin: 6px 0 15px;
  font-size: 14px;
}
.fields {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}
.fields a {
  display: flex;
  gap: 10px;
  align-items: center;
  border-radius: 17px;
  background: white;
  border: 1px solid var(--color-border);
  padding: 12px 10px;
  font-size: 14px;
  font-weight: 720;
  line-height: 1.26;
  text-decoration: none;
  color: var(--color-heading);
  overflow-wrap: anywhere;
  min-height: 72px;
}
.fields a:hover {
  border-color: var(--color-accent);
}
.fields a.chosen {
  box-shadow: 0 0 0 1px var(--color-accent);
  border-color: var(--color-accent);
  background: #e2f5eb;
}
.fields svg {
  flex: none;
  width: 45px;
}
.plan {
  background: #eaf4ea;
  border: 1px solid #d5e7d9;
  border-radius: 18px;
  padding: 16px;
  margin-top: 14px;
  color: #153c34;
}
.plan div {
  flex: 1 1 270px;
}
.plan p {
  font-weight: 620;
  line-height: 1.4;
  margin-bottom: 4px;
}
@media (max-width: 1020px) {
  .fields {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (max-width: 570px) {
  .fields {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }
  .fields a {
    padding: 8px;
    min-height: 60px;
    font-size: 13px;
    gap: 7px;
    border-radius: 13px;
  }
  .fields svg {
    width: 32px;
  }
  .plan .ui-button {
    width: 100%;
  }
}
@media (max-width: 370px) {
  .fields a {
    font-size: 12px;
    padding: 5px;
    gap: 4px;
  }
  .fields svg {
    width: 25px;
  }
}
</style>
