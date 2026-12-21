<script setup lang="ts">
import ExampleTrace from '../components/ExampleTrace.vue'
import { computed, watchEffect } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import StudyText from '../components/StudyText.vue'
import { useLearningProgress, useLearningWorkspace } from '../lib/workspace'

const { catalog } = useLearningWorkspace()
const {
  getCourse,
  getLesson,
  getLessonGraphPathLessonIds,
  getLessonModule,
  getLessonPrerequisites,
} = catalog

const route = useRoute()
const router = useRouter()
const { recordEvidence, touchLesson, isLessonUnlocked, isSkillMastered, getLessonState } =
  useLearningProgress()
const lessonId = computed(() => String(route.params.lessonSlug))
const lesson = computed(() => getLesson(lessonId.value))
const course = computed(() => {
  const module = getLessonModule(lessonId.value)
  return module ? getCourse(module.courseId) : undefined
})
const missingPrerequisites = computed(() =>
  getLessonPrerequisites(lessonId.value).filter((skill) => !isSkillMastered(skill.id)),
)
const firstRequiredLesson = computed(() =>
  getLessonGraphPathLessonIds([lessonId.value])
    .filter((id) => id !== lessonId.value)
    .find((id) => ['ready', 'learning'].includes(getLessonState(id))),
)

watchEffect(() => {
  if (!lesson.value) {
    void router.replace('/learn')
    return
  }
  if (isLessonUnlocked(lesson.value.id)) touchLesson(lesson.value.id)
})
</script>

<template>
  <article v-if="lesson" class="study-flow">
    <header>
      <RouterLink to="/learn">← Learn</RouterLink>
      <p class="eyebrow">{{ course?.title ?? 'Lesson' }} · {{ lesson.estimatedMinutes }} min</p>
      <h1 class="page-title">{{ lesson.title }}</h1>
    </header>

    <section v-if="!isLessonUnlocked(lesson.id)" class="panel study-card">
      <h2>Learn these first</h2>
      <ul>
        <li v-for="skill in missingPrerequisites" :key="skill.id">{{ skill.title }}</li>
      </ul>
      <RouterLink
        v-if="firstRequiredLesson"
        class="ui-button primary"
        :to="`/learn/${firstRequiredLesson}`"
        >Start prerequisite →</RouterLink
      >
    </section>

    <template v-else>
      <div class="study-steps" aria-label="Lesson steps">
        <span>1 · Understand</span><span>2 · See an example</span><span>3 · Recall</span>
      </div>
      <section v-if="lesson.sections[0]" class="panel study-card">
        <p class="eyebrow">{{ lesson.sections[0].title }}</p>
        <p class="objective"><strong>Goal:</strong> {{ lesson.objective }}</p>
        <p v-for="(paragraph, index) in lesson.sections[0]?.body ?? []" :key="index">
          <StudyText :text="paragraph" />
        </p>
      </section>
      <section v-if="lesson.sections[1]" class="panel study-card">
        <p class="eyebrow">{{ lesson.sections[1].title }}</p>
        <dl class="term-list">
          <div v-for="definition in lesson.definitions" :key="definition.term">
            <dt>{{ definition.term }}</dt>
            <dd><StudyText :text="definition.meaning" /></dd>
          </div>
        </dl>
        <p v-for="(paragraph, index) in lesson.sections[1]?.body ?? []" :key="index">
          <StudyText :text="paragraph" />
        </p>
      </section>
      <section
        v-for="example in lesson.workedExamples"
        :key="example.id"
        class="panel study-card study-example"
      >
        <p class="eyebrow">Worked example</p>
        <h2><StudyText :text="example.prompt" /></h2>
        <ExampleTrace
          v-if="example.trace?.length"
          :example="example"
          @prediction="
            (n, correct, helped) =>
              recordEvidence(
                { skillId: lesson!.skillIds[0]!, itemId: example.id + '-' + n, correct },
                'guided',
                helped,
              )
          "
        />
        <ol v-else class="worked-steps">
          <li v-for="(step, index) in example.steps" :key="index"><StudyText :text="step" /></li>
        </ol>
      </section>
      <RouterLink class="ui-button primary study-action" :to="`/practice/${lesson.id}`"
        >Start practice →</RouterLink
      >
      <a
        v-if="lesson.metadata.project"
        class="ui-button study-action"
        :href="lesson.metadata.project.url"
        target="_blank"
        rel="noopener noreferrer"
        >{{ lesson.metadata.project.label }} ↗</a
      >
      <details v-if="lesson.metadata.source" class="study-details">
        <summary>Source &amp; background</summary>
        <a :href="lesson.metadata.source.url" target="_blank" rel="noopener noreferrer"
          >{{ lesson.metadata.source.label }} ↗</a
        >
      </details>
    </template>

    <RouterLink :to="{ name: 'graph', query: { lesson: lesson.id } }"
      >See this lesson in the graph</RouterLink
    >
  </article>
</template>

<style scoped>
.study-flow {
  display: grid;
  gap: 14px;
  max-width: 700px;
  margin: 0 auto;
}
.study-flow header .eyebrow {
  margin-top: 12px;
}
.study-flow .page-title {
  margin-bottom: 4px;
}
.study-steps {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  color: var(--color-text-soft);
  font-size: 12px;
}
.study-steps span {
  padding: 5px 9px;
  border-radius: 6px;
  background: var(--color-surface-strong);
}
.study-card {
  display: grid;
  gap: 8px;
  padding: clamp(16px, 3vw, 24px);
}
.study-card h2 {
  font-size: 19px;
}
.study-card .ui-button,
.study-action {
  justify-self: start;
}
.study-example {
  background: #eaf0e6;
}
.term-list {
  display: grid;
  gap: 9px;
  margin: 3px 0 7px;
}
.term-list > div {
  background: var(--color-surface-subtle);
  padding: 7px 10px;
  border-radius: 6px;
}
.term-list dt {
  font-weight: 680;
}
.term-list dd {
  margin: 0;
}
.worked-steps {
  display: grid;
  gap: 7px;
  padding-left: 1.4rem;
}
.study-details summary {
  cursor: pointer;
}
</style>
