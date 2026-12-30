<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, shallowRef, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import AssessmentRunner from '../components/AssessmentRunner.vue'
import { createCoursePlacement, type CoursePlacementResult } from '../lib/coursePlacement'
import { t } from '../lib/language'
import { lessonPage } from '../lib/round'
import { useLearningWorkspace } from '../lib/workspace'
import type { Assessment, AssessmentRunResult } from '../runtime/model'

const route = useRoute()
const workspace = useLearningWorkspace()
const { catalog, content, progress, session } = workspace
const course = computed(() => typeof route.params.courseId === 'string'
  ? catalog.getCourse(route.params.courseId)
  : undefined)
const lessons = computed(() => course.value
  ? catalog.getOrderedCourseLessons(course.value.id).filter(lesson => lesson.metadata.status !== 'unpublished')
  : [])
const available = computed(() => !!content && !content.state.readOnly && lessons.value.length > 0)

const heading = ref<HTMLElement>()
const phase = ref<'ready' | 'loading' | 'question' | 'unavailable' | 'review'>('ready')
const assessment = shallowRef<Assessment>()
const current = ref<string>()
const probeNumber = ref(0)
const result = shallowRef<CoursePlacementResult>()
const failure = ref<'load' | 'invalid' | 'save'>()
const saved = ref(false)
let selector: ReturnType<typeof createCoursePlacement> | undefined
let generation = 0

watch(course, () => {
  generation++
  selector = undefined
  assessment.value = undefined
  current.value = undefined
  result.value = undefined
  probeNumber.value = 0
  failure.value = undefined
  saved.value = false
  phase.value = 'ready'
}, { flush: 'sync' })
onUnmounted(() => { generation++ })

const passed = computed(() => result.value?.passed.flatMap(id => catalog.getLesson(id) ?? []) ?? [])
const recommendation = computed(() => {
  const suggested = result.value?.nextLesson
  if (!suggested) return undefined
  return lessons.value.find(lesson => lesson.id === suggested)
})

async function focusStep() {
  await nextTick()
  heading.value?.focus()
}

function review() {
  if (!selector) return
  generation++
  result.value = selector.result()
  current.value = undefined
  assessment.value = undefined
  failure.value = undefined
  phase.value = 'review'
  void focusStep()
}

watch(() => content?.state.readOnly, readOnly => {
  if (readOnly && selector && phase.value !== 'review') review()
})

async function probe() {
  const id = selector?.next()
  const courseId = course.value?.id
  if (!id || !courseId || !content || content.state.readOnly) {
    review()
    return
  }

  if (current.value !== id) probeNumber.value++
  current.value = id
  assessment.value = undefined
  failure.value = undefined
  phase.value = 'loading'
  const request = ++generation
  let loaded = false
  try {
    loaded = await content.load([courseId + ':' + id])
  } catch {
    // Use the same retry path for an unavailable response and a rejected load.
  }
  if (request !== generation || course.value?.id !== courseId) return
  if (content.state.readOnly) {
    review()
    return
  }

  const lesson = catalog.getLesson(id)
  const check = lesson && catalog.getAssessment(lesson.assessmentId)
  if (!loaded || !check || check.type !== 'lesson-check' || check.lessonId !== id ||
      check.items.length < 2 || check.items.some(item => item.type === 'problem') ||
      new Set(check.items.map(item => item.id)).size !== check.items.length ||
      !Number.isInteger(check.passRule.minCorrect) || check.passRule.minCorrect < 2 ||
      check.passRule.minCorrect > check.items.length) {
    failure.value = loaded ? 'invalid' : 'load'
    phase.value = 'unavailable'
  } else {
    assessment.value = check
    phase.value = 'question'
  }
  void focusStep()
}

function start() {
  if (!available.value || phase.value !== 'ready') return
  session.begin()
  const courseId = course.value?.id
  if (!courseId || content?.state.readOnly) return
  const nodes = lessons.value.map(({ id }) => ({
    id,
    parents: catalog.getLessonGraphNode(id)?.prerequisiteLessonIds ?? [],
    eligible: content?.canOpen(courseId + ':' + id) === true,
  }))
  const known = new Set(nodes.flatMap(node => [node.id, ...node.parents]).filter(progress.isLessonKnown))
  selector = createCoursePlacement(nodes, known)
  void probe()
}

function skip() {
  if (phase.value !== 'question' && phase.value !== 'unavailable') return
  if (current.value && selector?.record(current.value, 'skip')) void probe()
}

function complete(outcome: AssessmentRunResult) {
  const check = assessment.value
  const id = current.value
  if (phase.value !== 'question' || !check || !id || content?.state.readOnly) return

  const expected = new Map(check.items.map(item => [item.id, item.skillId]))
  const distinct = new Set(outcome.itemResults.map(item => item.itemId))
  if (outcome.totalCount !== expected.size || outcome.itemResults.length !== expected.size ||
      distinct.size !== expected.size ||
      outcome.itemResults.some(item => expected.get(item.itemId) !== item.skillId)) return
  const right = outcome.itemResults.filter(item => item.correct).length
  if (selector?.record(id, right >= check.passRule.minCorrect ? 'pass' : 'fail')) void probe()
}

function confirm() {
  const candidate = result.value
  const courseId = course.value?.id
  if (phase.value !== 'review' || !candidate?.passed.length || !courseId || saved.value ||
      !content || content.state.readOnly) return

  session.begin()
  if (course.value?.id === courseId && candidate === result.value && !content.state.readOnly &&
      progress.recordCoursePlacement(courseId, candidate.passed)) {
    saved.value = true
    failure.value = undefined
  } else {
    failure.value = 'save'
  }
  void focusStep()
}
</script>

<template>
  <article class="course-placement panel">
    <h1 class="page-title">{{ t('Placement test') }}</h1>
    <p v-if="course" class="course-name">{{ course.title }}</p>

    <section v-if="phase === 'review'" data-placement-result aria-labelledby="placement-review">
      <h2 id="placement-review" ref="heading" tabindex="-1">{{ t('Review your result') }}</h2>
      <template v-if="passed.length">
        <p>{{ t('Lessons passed in this test:') }}</p>
        <ul>
          <li v-for="lesson in passed" :key="lesson.id" data-placement-lesson>{{ lesson.title }}</li>
        </ul>
        <p v-if="saved" role="status" data-placement-saved>{{ t('Placement result applied.') }}</p>
        <p v-else>{{ t('Only the listed lessons will be skipped. You can still read and practise them.') }}</p>
      </template>
      <p v-else>{{ t('No new lessons to skip.') }}</p>
      <p v-if="failure === 'save'" role="alert">
        {{ t('Could not apply this result. Your progress is unchanged.') }}
      </p>
      <p v-if="recommendation">
        {{ t('Suggested next lesson:') }}
        <RouterLink :to="lessonPage(workspace, recommendation.moduleId + ':' + recommendation.id)">
          {{ recommendation.title }}
        </RouterLink>
      </p>
      <div class="actions">
        <button v-if="passed.length && !saved && available" type="button" class="ui-button primary"
          data-placement-confirm @click="confirm">{{ t('Apply result') }}</button>
        <RouterLink v-if="course" class="ui-button" :to="{ name: 'course', params: { courseId: course.id } }">
          {{ passed.length && !saved ? t('Leave without saving') : t('Back to course') }}
        </RouterLink>
        <RouterLink class="ui-button" to="/graph">{{ t('Knowledge graph') }}</RouterLink>
      </div>
    </section>

    <section v-else-if="!available">
      <h2>{{ t('Not yet available for the current content') }}</h2>
      <div class="actions">
        <RouterLink v-if="course" class="ui-button" :to="{ name: 'course', params: { courseId: course.id } }">
          {{ t('Back to course') }}
        </RouterLink>
        <RouterLink class="ui-button" to="/graph">{{ t('Knowledge graph') }}</RouterLink>
      </div>
    </section>

    <section v-else-if="phase === 'ready'">
      <p>{{ t('Answer questions from up to eight lessons in this course. You can stop and review the result at any time.') }}</p>
      <p>{{ t('Your progress changes only if you apply the result.') }}</p>
      <div class="actions">
        <button type="button" class="ui-button primary" data-placement-start @click="start">
          {{ t('Start placement test') }}
        </button>
        <RouterLink class="ui-button" :to="{ name: 'course', params: { courseId: course!.id } }">
          {{ t('Back to course') }}
        </RouterLink>
      </div>
    </section>

    <section v-else data-placement-question aria-labelledby="placement-probe">
      <h2 id="placement-probe" ref="heading" tabindex="-1">{{ t('Lesson check {n}', { n: probeNumber }) }}</h2>
      <p v-if="phase === 'loading'" role="status">{{ t('Loading lesson check…') }}</p>
      <p v-else-if="phase === 'unavailable'" role="status">
        {{ failure === 'load' ? t('Could not load this lesson check.') : t('This lesson has no suitable placement check.') }}
      </p>
      <AssessmentRunner v-else-if="assessment" :key="assessment.id" :assessment="assessment"
        single-attempt hide-score hide-feedback hide-offer require-all @complete="complete" />
      <div class="actions">
        <button v-if="phase === 'unavailable' && failure === 'load'" type="button" class="ui-button" @click="probe">
          {{ t('Try again') }}
        </button>
        <button v-if="phase !== 'loading'" type="button" class="ui-button" @click="skip">
          {{ t('Skip this check') }}
        </button>
        <button type="button" class="ui-button" @click="review">{{ t('Stop and review') }}</button>
      </div>
    </section>
  </article>
</template>

<style scoped>
.course-placement {
  max-inline-size: 46rem;
}
.course-name {
  font-weight: 600;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.6rem;
  margin-block-start: 1rem;
}
</style>
