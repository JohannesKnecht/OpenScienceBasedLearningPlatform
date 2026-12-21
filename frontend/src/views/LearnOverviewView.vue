<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import AcademyShell from '../components/AcademyShell.vue'
import AssessmentRunner from '../components/AssessmentRunner.vue'
import type { AssessmentRunResult } from '../content/model'
import {
  allCourses,
  allSkills,
  getAssessment,
  getLesson,
  getOrderedCourseLessons,
  getSkill,
} from '../content'
import { useLearningProgress } from '../lib/progress'

const {
  dueReviewSkillIds,
  nextRecommendedAction,
  targetLessons,
  targetPathLessons,
  targetPathCompletedLessonCount,
  targetPathTotalLessonCount,
  masteredSkillCount,
  getLessonState,
  removeTargetLesson,
  resetProgress,
  skipDiagnostic,
  completeAssessment,
} = useLearningProgress()
const confirmReset = ref(false)
const quickResult = ref<AssessmentRunResult | null>(null)
const firstDemoLesson = allCourses[0] ? getOrderedCourseLessons(allCourses[0].id)[0] : undefined
const quickAssessment = firstDemoLesson ? getAssessment(firstDemoLesson.assessmentId) : undefined
const showQuickStart = computed(
  () =>
    quickResult.value ||
    (masteredSkillCount.value === 0 &&
      !dueReviewSkillIds.value.length &&
      !targetLessons.value.length),
)

function checkQuickStart(result: AssessmentRunResult): void {
  if (!quickAssessment) return
  quickResult.value = result
  completeAssessment(quickAssessment.id, result)
}

const courses = computed(() =>
  allCourses.map((course) => {
    const lessons = getOrderedCourseLessons(course.id)
    return {
      ...course,
      total: lessons.length,
      mastered: lessons.filter((lesson) => getLessonState(lesson.id) === 'mastered').length,
    }
  }),
)
const next = computed(() => {
  const action = nextRecommendedAction.value
  const isReady = (id: string) => ['ready', 'learning'].includes(getLessonState(id))
  const lesson =
    action.type === 'diagnostic'
      ? targetPathLessons.value.find((item) => isReady(item.id))
      : action.type === 'target'
        ? allCourses
            .flatMap((course) => getOrderedCourseLessons(course.id))
            .find((item) => isReady(item.id))
        : undefined
  if (lesson)
    return {
      title: lesson.title,
      description: lesson.summary,
      route: `/learn/${lesson.id}`,
      label: masteredSkillCount.value ? 'Continue learning' : 'Start lesson',
      skipPlacement: action.type === 'diagnostic',
    }
  const labels = {
    target: 'Explore lessons',
    diagnostic: 'Check my starting point',
    lesson: 'Open lesson',
    review: 'Start review',
    complete: 'Explore the graph',
  }
  return { ...action, label: labels[action.type], skipPlacement: false }
})

function reset(): void {
  resetProgress()
  quickResult.value = null
  confirmReset.value = false
}
</script>

<template>
  <AcademyShell
    eyebrow="Learning workspace"
    title="Learn"
    subtitle="See what’s due, pick up a lesson or find a new goal in the graph."
  >
    <article
      v-if="showQuickStart && firstDemoLesson && quickAssessment"
      class="quick-start panel"
      aria-labelledby="quick-start"
    >
      <div class="quick-intro">
        <div>
          <p class="eyebrow">Try a mini-lesson · about 1 min</p>
          <h2 id="quick-start">{{ firstDemoLesson.title }}</h2>
          <p>
            Spin a chair without moving it across the floor. The chair changes which way it faces.
            That turn is a <strong>rotation</strong>. The imaginary line it turns around is its
            <strong>axis</strong>.
          </p>
        </div>
        <svg
          v-if="firstDemoLesson.id === 'rotation'"
          class="rotation-example"
          viewBox="0 0 124 124"
          role="img"
          aria-labelledby="rotation-image"
        >
          <title id="rotation-image">
            View from above: the chair turns, but the dot at its axis stays still.
          </title>
          <circle cx="62" cy="62" r="52" fill="#eaf0e6" />
          <circle cx="62" cy="62" r="42" stroke="#91aa96" stroke-dasharray="3 5" fill="none" />
          <path d="M92 34l9 1-1 9" stroke="#35644c" stroke-width="2" fill="none" />
          <g class="chair">
            <rect
              x="42"
              y="46"
              width="40"
              height="36"
              rx="8"
              fill="#fdfcf9"
              stroke="#35644c"
              stroke-width="2.5"
            />
            <rect x="39" y="36" width="46" height="14" rx="6" fill="#35644c" />
          </g>
          <circle cx="62" cy="62" r="4" fill="#243d2f" />
        </svg>
      </div>
      <AssessmentRunner
        :assessment="quickAssessment"
        submit-label="Check answer"
        @complete="checkQuickStart"
      />
      <RouterLink
        v-if="quickResult?.passed"
        class="ui-button primary quick-continue"
        :to="next.route"
        >Continue to
        {{ getLesson(next.route.split('/').pop() ?? '')?.title ?? 'the next lesson' }} →</RouterLink
      >
    </article>
    <article v-else class="hero" aria-labelledby="next-up">
      <div>
        <p class="eyebrow">Next up</p>
        <h2 id="next-up">{{ next.title }}</h2>
        <p class="muted">{{ next.description }}</p>
      </div>
      <div class="hero-actions">
        <RouterLink
          class="ui-button primary"
          :to="next.route"
          @click="next.skipPlacement && skipDiagnostic()"
          >{{ next.label }} <span aria-hidden="true">→</span></RouterLink
        >
      </div>
    </article>

    <section
      v-if="!showQuickStart || quickResult?.passed"
      class="summary"
      aria-label="Learning progress"
    >
      <article class="panel stat">
        <p class="muted">Skills mastered</p>
        <p class="stat-number">
          {{ masteredSkillCount }}<span> / {{ allSkills.length }}</span>
        </p>
        <p class="muted">Across both demo courses</p>
      </article>
      <article class="panel stat">
        <p class="muted">Reviews due</p>
        <p class="stat-number">{{ dueReviewSkillIds.length }}</p>
        <RouterLink to="/review">View reviews →</RouterLink>
      </article>
      <article class="panel stat">
        <p class="muted">Goal path</p>
        <p class="stat-number">
          {{ targetPathCompletedLessonCount }}<span> / {{ targetPathTotalLessonCount }}</span>
        </p>
        <p class="muted">
          {{ targetLessons.length ? 'Required lessons mastered' : 'No goal selected yet' }}
        </p>
      </article>
    </section>

    <section v-if="!showQuickStart || quickResult?.passed" class="dashboard-grid">
      <div>
        <div class="section-head">
          <h2>Courses</h2>
          <span class="muted">Science demo</span>
        </div>
        <div class="panel">
          <article v-for="course in courses" :key="course.id" class="dashboard-row course-row">
            <div class="course-info">
              <h3>{{ course.title }}</h3>
              <p class="muted">{{ course.mastered }} of {{ course.total }} lessons mastered</p>
              <progress
                :value="course.mastered"
                :max="course.total"
                :aria-label="`${course.title} progress`"
              />
            </div>
            <RouterLink class="ui-button" :to="{ name: 'graph', query: { course: course.id } }"
              >View path →</RouterLink
            >
          </article>
        </div>
      </div>
      <div>
        <div class="section-head">
          <h2>Study queue</h2>
          <RouterLink to="/graph">Edit goals</RouterLink>
        </div>
        <div class="panel">
          <div
            v-if="!targetLessons.length && !dueReviewSkillIds.length"
            class="dashboard-row muted"
          >
            No reviews or goals yet. Choose a goal in the graph to build a learning path.
          </div>
          <div v-for="skillId in dueReviewSkillIds" :key="skillId" class="dashboard-row">
            <div>
              <p class="eyebrow">Review due</p>
              <strong>{{ getSkill(skillId)?.title }}</strong>
            </div>
            <RouterLink class="ui-button" :to="`/review/${skillId}`">Review</RouterLink>
          </div>
          <div v-for="lesson in targetLessons" :key="lesson.id" class="dashboard-row">
            <div>
              <p class="eyebrow">Goal</p>
              <RouterLink :to="{ name: 'graph', query: { lesson: lesson.id } }">{{
                lesson.title
              }}</RouterLink>
            </div>
            <button
              type="button"
              class="ui-button"
              :aria-label="`Remove goal: ${lesson.title}`"
              @click="removeTargetLesson(lesson.id)"
            >
              Remove
            </button>
          </div>
        </div>
      </div>
    </section>
    <footer class="dashboard-footer">
      <details>
        <summary>More options</summary>
        <p class="muted">No account. Progress is saved in this browser.</p>
        <RouterLink to="/diagnostic">Optional placement check</RouterLink>
      </details>
      <button v-if="!confirmReset" class="reset-button" type="button" @click="confirmReset = true">
        Reset progress…
      </button>
      <div v-else class="reset-confirm" role="group" aria-label="Confirm reset">
        <p>Delete all progress saved in this browser?</p>
        <button type="button" class="ui-button" @click="confirmReset = false">Cancel</button>
        <button type="button" class="ui-button" @click="reset">Delete progress</button>
      </div>
    </footer>
  </AcademyShell>
</template>

<style scoped>
.quick-start {
  padding: clamp(17px, 3vw, 29px);
  display: grid;
  gap: 16px;
  max-width: 760px;
}
.quick-start h2 {
  font-size: clamp(24px, 3vw, 34px);
  font-weight: 630;
  margin: 6px 0;
}
.quick-start p {
  max-width: 64ch;
}
.quick-intro {
  display: grid;
  grid-template-columns: minmax(0, 1fr) clamp(58px, 13vw, 105px);
  align-items: center;
  gap: 12px;
}
.rotation-example {
  width: 100%;
  height: auto;
}
.chair {
  transform-origin: 50% 50%;
  animation: chair-turn 2.8s ease-in-out 1 both;
}
@keyframes chair-turn {
  0%,
  19% {
    transform: rotate(0deg);
  }
  75%,
  100% {
    transform: rotate(100deg);
  }
}
@media (prefers-reduced-motion: reduce) {
  .chair {
    animation: none;
    transform: rotate(35deg);
  }
}
.quick-continue {
  justify-self: start;
}
.hero {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 20px;
  padding: clamp(20px, 3vw, 32px);
  background: #e7eee2;
  border: 1px solid #dce5d8;
  border-radius: var(--radius-card);
}
.hero h2 {
  font-size: clamp(22px, 3vw, 32px);
  font-weight: 620;
  margin: 8px 0;
}
.hero p {
  max-width: 62ch;
}
.hero-actions {
  flex: none;
  display: grid;
  justify-items: center;
  gap: 8px;
}
.summary,
.dashboard-grid {
  display: grid;
  gap: 14px;
}
.summary {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}
.dashboard-grid {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.stat {
  padding: clamp(12px, 2.2vw, 21px);
  font-size: 13px;
}
.stat-number {
  color: var(--color-heading);
  font-weight: 620;
  font-size: 31px;
  letter-spacing: -0.05em;
}
.stat-number span {
  font-size: 16px;
  color: var(--color-text-muted);
}
.section-head {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  align-items: baseline;
  margin-bottom: 10px;
}
.section-head h2,
.dashboard-row h3 {
  font-size: 17px;
}
.section-head > :not(h2) {
  font-size: 13px;
}
.dashboard-row {
  padding: 14px 16px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}
.dashboard-row + .dashboard-row {
  border-top: 1px solid var(--color-border);
}
.course-info {
  flex: 1;
  min-width: 0;
}
.course-info p {
  margin: 3px 0;
  font-size: 13px;
}
.course-info progress {
  height: 8px;
  width: min(100%, 210px);
  accent-color: var(--color-accent);
}
.dashboard-footer,
.reset-confirm {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}
.dashboard-footer {
  justify-content: space-between;
  font-size: 13px;
}
.reset-button {
  padding: 9px 0;
  border: 0;
  background: none;
  text-decoration: underline;
  color: var(--color-text-soft);
}
@media (max-width: 1000px) {
  .dashboard-grid {
    grid-template-columns: 1fr;
  }
}
@media (max-width: 580px) {
  .quick-start {
    padding: clamp(17px, 3vw, 29px);
    display: grid;
    gap: 16px;
    max-width: 760px;
  }
  .quick-start h2 {
    font-size: clamp(24px, 3vw, 34px);
    font-weight: 630;
    margin: 6px 0;
  }
  .quick-start p {
    max-width: 64ch;
  }
  .quick-intro {
    display: grid;
    grid-template-columns: minmax(0, 1fr) clamp(58px, 13vw, 105px);
    align-items: center;
    gap: 12px;
  }
  .rotation-example {
    width: 100%;
    height: auto;
  }
  .chair {
    transform-origin: 50% 50%;
    animation: chair-turn 2.8s ease-in-out 1 both;
  }
  @keyframes chair-turn {
    0%,
    19% {
      transform: rotate(0deg);
    }
    75%,
    100% {
      transform: rotate(100deg);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .chair {
      animation: none;
      transform: rotate(35deg);
    }
  }
  .quick-continue {
    justify-self: start;
  }
  .hero {
    display: grid;
  }
  .hero-actions {
    justify-items: start;
  }
  .summary {
    gap: 7px;
  }
  .stat {
    font-size: 12px;
  }
  .stat-number {
    font-size: 26px;
  }
}
</style>
