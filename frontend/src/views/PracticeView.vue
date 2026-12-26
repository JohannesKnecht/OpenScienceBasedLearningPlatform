<script setup lang="ts">
import { computed, watchEffect } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import LessonCheck from '../components/LessonCheck.vue'
import { t } from '../lib/language'
import { useLearningProgress, useLearningWorkspace } from '../lib/workspace'

const { catalog, rounds } = useLearningWorkspace()
const route = useRoute()
const router = useRouter()
const { touchLesson } = useLearningProgress()
const lesson = computed(() => catalog.getLesson(String(route.params.lessonSlug ?? '')))
const assessment = computed(() =>
  lesson.value ? catalog.getAssessment(lesson.value.assessmentId) : undefined,
)
const key = computed(() => {
  const id = lesson.value?.id ?? ''
  return catalog.getLessonModule(id)?.courseId + ':' + id
})
watchEffect(() => {
  if (!lesson.value || !assessment.value) {
    void router.replace('/learn')
    return
  }
  touchLesson(lesson.value.id)
})
let leaving = false
function goOn() {
  if (leaving) return
  leaving = true
  void router.replace({ name: 'round' })
}
</script>
<template>
  <article v-if="lesson && assessment" class="practice">
    <RouterLink :to="`/learn/${lesson.id}`">{{ t('← Read the lesson') }}</RouterLink>
    <div>
      <p class="eyebrow">{{ t('Now without help') }}</p>
      <h1 class="page-title">{{ lesson.title }}</h1>
      <p class="muted">
        {{
          t('Answer {count} different questions correctly to complete this lesson.', {
            count: assessment.passRule.minCorrect,
          })
        }}
      </p>
    </div>
    <LessonCheck
      class="panel practice-card"
      :lesson="lesson"
      @passed="rounds.taught(key)"
      @next="goOn"
    />
  </article>
</template>
<style scoped>
.practice {
  display: grid;
  gap: 16px;
  max-width: 720px;
  margin: auto;
}
.practice-card {
  padding: clamp(16px, 3vw, 26px);
}
</style>
