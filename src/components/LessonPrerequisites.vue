<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { t } from '../lib/language'
import { playRoute } from '../lib/smallLessons'
import { useLearningWorkspace } from '../lib/workspace'

const props = defineProps<{ lessonId: string; inGraph?: boolean }>()
const { catalog, content, progress } = useLearningWorkspace()
const route = useRoute()
const panel = ref<HTMLElement>()

const missing = computed(() => catalog.getLessonGraphPredecessors(props.lessonId)
  .filter(node => !progress.isLessonKnown(node.lessonId))
  .map(node => {
    const id = node.lessonId
    const courseId = catalog.getLessonModule(id)?.courseId
    return {
      id, title: catalog.getLesson(id)?.title ?? node.title,
      courseId: courseId && content?.canOpen(courseId + ':' + id) ? courseId : undefined,
    }
  }))
// A passed prerequisite also ends its branch. Do not prescribe its ancestors.
const nextStep = computed(() => {
  const id = catalog.getLessonStudyOrder([props.lessonId], progress.isLessonKnown)
    .find(id => id !== props.lessonId && progress.isLessonUnlocked(id))
  if (!id) return
  const lesson = catalog.getLesson(id)
  const key = catalog.getLessonModule(id)?.courseId + ':' + id
  if (lesson && content?.canOpen(key)) return { title: lesson.title, to: playRoute(key) }
})

// A study link can return to the same already open lesson.
watch(() => route.fullPath, (_, __, cleanup) => {
  if (props.inGraph || route.query.view !== 'lessons' ||
      route.query.prerequisite !== '1' || route.query.lesson !== props.lessonId) return
  const frame = requestAnimationFrame(() => {
    panel.value?.focus({ preventScroll: true })
    panel.value?.scrollIntoView({ block: 'start' })
  })
  cleanup(() => cancelAnimationFrame(frame))
}, { immediate: true, flush: 'post' })
</script>

<template>
  <section ref="panel" class="prerequisites" tabindex="-1" :aria-label="t('Missing prerequisites')">
    <h3>{{ t('Missing prerequisites') }}</h3>
    <p>{{ t('You can view this lesson now. Complete the missing steps to learn it with progress tracking.') }}</p>
    <ul>
      <li v-for="parent in missing" :key="parent.id">
        <RouterLink
          v-if="parent.courseId"
          :to="{ name: 'course', params: { courseId: parent.courseId }, query: { field: route.query.field, lesson: parent.id } }"
        >{{ parent.title }}</RouterLink>
        <span v-else>{{ parent.title }} · {{ t('Outline only') }}</span>
      </li>
    </ul>
    <RouterLink v-if="nextStep" class="ui-button primary next-step" :to="nextStep.to">
      {{ t('Start with “{title}”', { title: nextStep.title }) }}
    </RouterLink>
    <RouterLink
      v-if="!inGraph"
      class="graph-path"
      :to="{ name: 'graph', query: { field: route.query.field, course: route.params.courseId, lesson: lessonId } }"
    >{{ t('View path in the graph') }}</RouterLink>
    <div class="placement">
      <RouterLink class="placement-link" to="/placement">{{ t('Placement test') }}</RouterLink>
      <span v-if="!content?.placementDigest" class="placement-unavailable">
        {{ t('Not yet available for the current content') }}
      </span>
    </div>
  </section>
</template>

<style scoped>
.prerequisites {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  justify-items: start;
  gap: 8px;
  padding: clamp(12px, 2vw, 18px);
  border-radius: 14px;
  background: var(--color-surface-subtle);
  line-height: 1.5;
  font-size: 14px;
  overflow-wrap: anywhere;
  scroll-margin-block: 16px;
}
h3 { font-size: 16px; }
ul { padding-inline-start: 1.3rem; }
a { font-weight: 650; }
a:not(.ui-button) { display: inline-block; padding-block: 5px; }
.next-step { min-width: 0; white-space: normal; }
.placement {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  column-gap: 8px;
}
.placement-unavailable { color: var(--color-text-soft); font-size: 13px; }
</style>
