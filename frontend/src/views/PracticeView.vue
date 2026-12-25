<script setup lang="ts">
import { computed, watchEffect } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import LessonCheck from '../components/LessonCheck.vue'
import { t } from '../lib/language'
import { useLearningProgress, useLearningWorkspace } from '../lib/workspace'

const { catalog, session } = useLearningWorkspace()
const route = useRoute()
const router = useRouter()
const { touchLesson, isLessonUnlocked } = useLearningProgress()
const lesson = computed(() => catalog.getLesson(String(route.params.lessonSlug ?? '')))
const assessment = computed(() =>
  lesson.value ? catalog.getAssessment(lesson.value.assessmentId) : undefined,
)
watchEffect(() => {
  if (!lesson.value || !assessment.value) {
    void router.replace('/learn')
    return
  }
  if (isLessonUnlocked(lesson.value.id)) touchLesson(lesson.value.id)
})
let continuing = false
function continueSession() {
  if (continuing) return
  continuing = true
  session.complete()
  void router.replace({ name: 'learn', query: { session: 'active' } })
}
</script>
<template>
  <article v-if="lesson && assessment" class="practice">
    <RouterLink :to="`/learn/${lesson.id}`">{{ t('← Read the lesson') }}</RouterLink>
    <div>
      <p class="eyebrow">{{ t('Unaided practice') }}</p>
      <h1 class="page-title">{{ lesson.title }}</h1>
      <p class="muted">
        {{
          t('Answer {count} different questions correctly in a row to complete this lesson.', {
            count: assessment.passRule.minCorrect,
          })
        }}
      </p>
    </div>
    <LessonCheck class="panel practice-card" :lesson="lesson" @next="continueSession" />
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
