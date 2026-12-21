<script setup lang="ts">
import { computed } from 'vue'
import { useLearningWorkspace } from '../lib/workspace'
import { useRoute } from 'vue-router'
import SubjectArt, { fieldArt } from './SubjectArt.vue'

const { catalog } = useLearningWorkspace()
const route = useRoute()
const fields = catalog.allTracks.filter((track) => track.tags.includes('first-semester'))
const count = (id: string) =>
  (catalog.curriculum.degreeModules ?? [])
    .filter((course) => course.fieldId === id && course.units)
    .reduce((n, course) => n + (course.units?.length ?? 0), 0) +
  catalog
    .getTrackCourses(id)
    .reduce((n, course) => n + catalog.getOrderedCourseLessons(course.id).length, 0)
const selected = computed(() => fields.find((track) => track.id === route.query.field))
const courses = computed(() =>
  selected.value ? catalog.getTrackCourses(selected.value.id) : catalog.allCourses,
)
</script>

<template>
  <section v-if="fields.length" aria-labelledby="study-fields">
    <div class="section-title">
      <h2 id="study-fields">Study programs</h2>
      <RouterLink v-if="selected" to="/courses">All programs</RouterLink>
    </div>
    <p class="muted">
      Choose a program or search all courses below. You can mix subjects in the same session.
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
        <SubjectArt :subject="fieldArt(field)" />
        <span
          >{{ field.title }}<small aria-hidden="true">{{ count(field.id) }} lessons</small></span
        >
      </RouterLink>
    </div>
  </section>
  <slot :courses="courses" :field="selected" />
</template>
<style scoped>
small {
  display: block;
  font-size: 11px;
  color: var(--color-text-soft);
  font-weight: 540;
  margin-top: 4px;
}
section {
  container-type: inline-size;
}
.section-title {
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
  --columns: 4;
  --gap: 10px;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--gap);
}
.fields a {
  flex: 0 0 calc((100% + var(--gap)) / var(--columns) - var(--gap));
  min-width: 0;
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
  text-wrap: balance;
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
@container (min-width: 860px) {
  .fields {
    --columns: 5;
  }
  .fields a {
    gap: 8px;
    padding: 10px;
  }
  .fields svg {
    width: 36px;
  }
}
@container (max-width: 760px) {
  .fields {
    --columns: 3;
  }
}
@container (max-width: 560px) {
  .fields {
    --columns: 2;
    --gap: 8px;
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
}
@container (max-width: 330px) {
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
