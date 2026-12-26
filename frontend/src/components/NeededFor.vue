<script setup lang="ts">
import { computed } from 'vue'
import { t } from '../lib/language'
import { useLearningWorkspace } from '../lib/workspace'

/** Says why the next lesson comes from another subject. */
const props = defineProps<{ course?: string }>()
const { catalog } = useLearningWorkspace()
const title = computed(() => {
  const courses = [...catalog.allCourses, ...(catalog.curriculum.degreeModules ?? [])]
  return courses.find((course) => course.id === props.course)?.title
})
</script>

<template>
  <p v-if="title">{{ t('You need this for “{title}”.', { title }) }}</p>
</template>
