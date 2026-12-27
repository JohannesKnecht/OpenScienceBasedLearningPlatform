<script setup lang="ts">
import { computed } from 'vue'
import { MANY, useCoursePlace } from '../lib/coursePlace'
import { useRoute } from 'vue-router'
import BackLink from '../components/BackLink.vue'
import MaterialFlashcards from '../components/MaterialFlashcards.vue'
import MaterialQuestions from '../components/MaterialQuestions.vue'
import RemoteMaterials from '../components/RemoteMaterials.vue'
import MaterialReader from '../components/MaterialReader.vue'
import StudyText from '../components/StudyText.vue'
import CountHint from '../components/CountHint.vue'
import CourseHeader from '../components/CourseHeader.vue'
import LessonTopic from '../components/LessonTopic.vue'
import type { Lesson } from '../runtime/model'
import CourseTabs from '../components/CourseTabs.vue'
import CourseFilter from '../components/CourseFilter.vue'
import StepList from '../components/StepList.vue'
import StepMaterial from '../components/StepMaterial.vue'
import { useLearningWorkspace } from '../lib/workspace'
import { courseContents } from '../lib/courseContents'
import { t } from '../lib/language'
import { wayBack } from '../lib/round'
import { nextInRow, playRoute, solvedInRow, solvedRows } from '../lib/smallLessons'

const workspace = useLearningWorkspace()
const { catalog, progress, content } = workspace
const route = useRoute()
const course = computed(() => catalog.getCourse(String(route.params.courseId)))
const rows = computed(() => (course.value ? courseContents(workspace, course.value.id) : []))
function lessonLabel(lesson: Lesson) {
  const { untranslated } = workspace
  return untranslated?.has(lesson.moduleId + ':' + lesson.id) && !untranslated.has(lesson.moduleId)
    ? t('{title} (in English)', { title: lesson.title })
    : lesson.title
}
function available(lesson: Lesson) {
  return !content || content.canOpen(lesson.moduleId + ':' + lesson.id)
}
const accessible = computed(() => rows.value.filter(r => available(r.lesson)))
const lessonIds = computed(() => accessible.value.map(({ lesson }) => lesson.id))
const inPlan = computed(
  () => lessonIds.value.length > 0 && lessonIds.value.every(progress.isTargetLesson),
)
const divided = computed(() => rows.value.some((row) => row.lesson.size))
const total = computed(() => rows.value.reduce((n, r) => n + (r.lesson.size ?? 1), course.value?.laterCount ?? 0))
const views = computed(() => {
  if (content) {
    const cards = accessible.value.reduce((n, r) => n + r.cards.length, 0)
    return [
      { id: 'lessons', label: t('Lessons'), count: total.value },
      ...(accessible.value.length ? [{ id: 'exercises', label: t('Exercises') }] : []),
      ...(cards ? [{ id: 'flashcards', label: t('Flashcards'), count: cards }] : []),
    ]
  }
  const count = (n: number) => (divided.value && n ? undefined : n)
  return [
    {
      id: 'lessons',
      label: t('Lessons'),
      count: total.value,
    },
    {
      id: 'exercises',
      label: t('Exercises'),
      count: count(rows.value.reduce((n, r) => n + r.questions.length, 0)),
    },
    {
      id: 'flashcards',
      label: t('Flashcards'),
      count: count(rows.value.reduce((n, r) => n + r.cards.length, 0)),
    },
    { id: 'challenges', label: t('Challenges'), count: course.value?.challenges?.length ?? 0 },
  ].filter((v) => v.count !== 0)
})

const records = computed(() => solvedRows(progress.progressState.solvedUnits))
const open = computed(() =>
  rows.value
    .map((r) => r.lesson)
    .filter((lesson) => progress.getLessonState(lesson.id) !== 'mastered'),
)
const next = computed(() => {
  const row = open.value.find(item => progress.isLessonUnlocked(item.id))
  if (!row?.size || !course.value) return undefined
  const lesson = nextInRow(row, records.value.get(course.value.id + ':' + row.id))
  return { row: row.id, title: lesson.title, key: course.value.id + ':' + lesson.id }
})
function solvedOf(lesson: Lesson) {
  if (progress.getLessonState(lesson.id) === 'mastered') return lesson.size ?? 1
  return solvedInRow(lesson, records.value.get(course.value!.id + ':' + lesson.id))
}
const solved = computed(() => rows.value.reduce((n, r) => n + solvedOf(r.lesson), 0))
const mode = computed(() => views.value.find((v) => v.id === route.query.view)?.id ?? 'lessons')
const selected = computed(() => rows.value.find((r) => r.lesson.id === route.query.lesson))
const visible = computed(() => {
  const term = search.value.toLowerCase().trim()
  void content?.state.loaded
  return accessible.value.filter((r) => {
    if (content && mode.value === 'flashcards' && !r.cards.length) return false
    if (mode.value === 'flashcards' && !r.cards.length && !r.lesson.size) return false
    if (mode.value === 'exercises' && !r.questions.length && !r.lesson.size) return false
    if (!term) return true
    if (catalog.getModule(r.lesson.moduleId)?.title.toLowerCase().includes(term)) return true
    if (r.lesson.title.toLowerCase().includes(term)) return true
    if (r.lesson.steps?.some((step) => step.title.toLowerCase().includes(term))) return true
    const text =
      mode.value === 'flashcards'
        ? r.cards.flatMap((c) => [c.front, c.back])
        : mode.value === 'exercises'
          ? [
              ...r.questions.map((q) => q.item.prompt),
              ...(catalog.getAssessment(r.lesson.assessmentId)?.items.map(item => item.prompt) ?? []),
              ...(r.lesson.reviews ?? []).map(review => review.task),
            ]
          : [
              r.lesson.summary,
              r.lesson.objective,
              r.lesson.can ?? '',
              ...r.lesson.definitions.map((d) => d.term),
            ]
    return text.some((value) => value.toLowerCase().includes(term))
  })
})
const groups = computed(() =>
  (course.value?.moduleIds ?? [])
    .map((id) => ({
      id,
      title: catalog.getModule(id)?.title,
      items: visible.value.filter((r) => r.lesson.moduleId === id),
    }))
    .filter((group) => group.items.length),
)
const { search, expanded: opened } = useCoursePlace(
  () => selected.value?.lesson.id ?? (!content && mode.value === 'lessons' ? next.value?.row : undefined),
)
const later = computed(() => {
  if (content && mode.value !== 'lessons') return []
  void content?.state.loaded
  const term = search.value.toLowerCase().trim()
  const locked = content ? rows.value.filter(r => !available(r.lesson)).map(r => r.lesson) : []
  return [...locked, ...(course.value?.later ?? [])].filter(row => row.title.toLowerCase().includes(term))
})
// A saved page from an earlier version can contain multiple expanded rows.
// Only one remote lesson can ever mount, even when restoring such a page.
const currentId = computed(() => opened.value.values().next().value)
const allOpen = computed(() => visible.value.every((r) => opened.value.has(r.lesson.id)))
function toggleAll() {
  if (content) return
  opened.value = new Set(allOpen.value ? [] : visible.value.map((row) => row.lesson.id))
}
const hasPreview = (id: string) =>
  !content &&
  mode.value === 'lessons' &&
  (visible.value.length <= MANY || opened.value.has(id) || id === open.value[0]?.id)
function toggle(id: string) {
  if (content) opened.value = new Set(currentId.value === id ? [] : [id])
  else if (opened.value.has(id)) opened.value.delete(id)
  else opened.value.add(id)
}
const field = computed(() => catalog.allTracks.find((track) => track.id === route.query.field)?.id)

const visiting = computed(() => wayBack(route))
const visited = computed(() => (visiting.value && !workspace.content ? selected.value : undefined))
</script>

<template>
  <div v-if="visited" class="reader">
    <h1 class="page-title"><StudyText :text="visited.lesson.title" /></h1>

    <MaterialReader :lesson="visited.lesson" :cards="[]" />
    <BackLink class="ui-button back" :to="visiting!.to">{{ visiting!.says }}</BackLink>
  </div>
  <div v-else-if="course" class="reader">
    <div class="top">
      <RouterLink :to="{ name: 'courses', query: { field } }">{{ t('← Courses') }}</RouterLink>
      <RouterLink :to="{ name: 'graph', query: { course: course.id } }">{{
        t('Course graph ↗')
      }}</RouterLink>
    </div>
    <CourseHeader
      :title="course.title"
      :eyebrow="t('Course library')"
      :subject="course.id"
      :goal="course.description"
      :solved="solved"
      :total="workspace.session.active ? total : undefined"
      :selected="lessonIds.length ? inPlan : undefined"
      @toggle="progress.toggleSelection(lessonIds)"
    >
      <RouterLink v-if="next" class="ui-button primary start" :to="playRoute(next.key)">{{
        solved
          ? t('Continue with “{title}”', { title: next.title })
          : t('Start with “{title}”', { title: next.title })
      }}</RouterLink>
      <RouterLink v-else-if="!workspace.content && inPlan && open.length" class="ui-button primary start" to="/learn">{{
        t('Start learning')
      }}</RouterLink>
    </CourseHeader>
    <p v-if="rows.length && rows.every(r => r.lesson.metadata.status === 'unpublished')" class="muted" role="status">{{ t('This course has an outline, but its lessons are not available yet.') }}</p>
    <details v-if="course.foundations?.length" class="foundations">
      <summary>{{ t('Recommended background') }}</summary>
      <RouterLink v-for="id in course.foundations" :key="id" :to="{ name: 'course', params: { courseId: id } }">{{ catalog.getCourse(id)?.title }}</RouterLink>
    </details>
    <CourseTabs :tabs="views" :current="mode" />
    <CountHint
      v-if="mode === 'lessons' && open.some((lesson) => !lesson.size)"
      :course="course.id"
      >{{ t('You can read all lessons here.') }}</CountHint
    >
    <section v-if="mode === 'challenges'" class="challenges" :aria-label="t('Course challenges')">
      <article v-for="challenge in course.challenges" :key="challenge.title" class="panel">
        <p class="eyebrow">{{ challenge.parts?.length ? t('Final problem') : t('Challenge') }}</p>
        <h2><StudyText :text="challenge.title" /></h2>
        <p><StudyText :text="challenge.task" /></p>
        <details v-if="challenge.checks.length" class="reveal">
          <summary>{{ t('Show worked solution') }}</summary>
          <ol>
            <li v-for="(check, i) in challenge.checks" :key="i"><StudyText :text="check" /></li>
          </ol>
        </details>
        <div v-for="(part, i) in challenge.parts" :key="i" class="part">
          <h3 class="eyebrow">{{ t('Part {n}', { n: i + 1 }) }}</h3>
          <p><StudyText :text="part.prompt" /></p>
          <details class="reveal">
            <summary>{{ t('Show solution') }}</summary>
            <p><StudyText :text="part.solution" /></p>
          </details>
        </div>
      </article>
    </section>
    <template v-else>
      <CourseFilter
        v-model="search"
        :mode="mode"
        :matches="visible.length + later.length"
        :outline-only="!!content || !!later.length"
        :all-open="allOpen"
        @toggle="toggleAll"
      />
      <div v-if="selected && !search && visible.includes(selected)" class="jump">
        <a
          :href="'#topic-' + selected.lesson.id"
          @click.prevent="
            ($event.currentTarget as HTMLElement).ownerDocument
              .getElementById('topic-' + selected.lesson.id)
              ?.scrollIntoView()
          "
          >{{ t('Go to {title} ↓', { title: selected.lesson.title }) }}</a
        >
      </div>
      <section v-for="group in groups" :key="group.id" class="group">
        <h2 v-if="group.title !== course.title">{{ group.title }}</h2>
        <LessonTopic
          v-for="{ lesson, questions, cards } in group.items"
          :key="lesson.id"
          :lesson-id="lesson.id"
          :topic="hasPreview(lesson.id) ? { courseId: course.id, row: lesson } : undefined"
          :title="lessonLabel(lesson)"
          :expanded="content ? currentId === lesson.id : opened.has(lesson.id)"
          :badge="
            content
              ? mode === 'flashcards' ? cards.length : t('{n} min', { n: lesson.estimatedMinutes })
              : mode === 'lessons'
              ? lesson.size
                ? solvedOf(lesson) + ' / ' + lesson.size
                : t('{n} min', { n: lesson.estimatedMinutes })
              : lesson.size
                ? ''
                : mode === 'exercises'
                  ? questions.length
                  : cards.length
          "
          :solved="progress.isUnitSolved(course.id + ':' + lesson.id)"
          :skipped="!!progress.progressState.ideas?.[course.id + ':' + lesson.id]?.assumed"
          @toggle="toggle(lesson.id)"
        >
          <RemoteMaterials
            v-if="content"
            :key="course.id + ':' + lesson.id + ':' + mode"
            :course-id="course.id"
            :lesson="lesson"
            :cards="cards"
            :mode="mode"
          />
          <StepList v-else-if="lesson.size && mode === 'lessons'" :course-id="course.id" :row="lesson" />
          <StepMaterial
            v-else-if="lesson.size"
            :course-id="course.id"
            :row="lesson"
            :view="mode"
            :cards="cards"
          >
            <MaterialQuestions :questions="questions" />
          </StepMaterial>
          <MaterialReader
            v-else-if="mode === 'lessons'"
            :lesson="lesson"
            :cards="cards"
            hide-objective
          />
          <MaterialQuestions v-else-if="mode === 'exercises'" :questions="questions" />
          <MaterialFlashcards v-else-if="mode === 'flashcards'" :cards="cards" />
        </LessonTopic>
      </section>
      <section v-if="later.length" class="upcoming" aria-labelledby="later-heading">
        <h2 id="later-heading">{{ t('Later lessons') }}</h2>
        <p>{{ t('These lessons are locked. Only their titles are available.') }}</p>
        <ol :start="accessible.length + 1">
          <li v-for="entry in later" :key="entry.id">
            <span><StudyText :text="entry.title" /></span><small>{{ t('Locked') }}</small>
          </li>
        </ol>
      </section>
    </template>
    <RouterLink
      v-if="$router.hasRoute('workshop-' + course.id)"
      class="ui-button"
      :to="{ name: 'workshop-' + course.id }"
      >{{ t('Open lab') }}</RouterLink
    >
  </div>
  <div v-else class="reader">
    <h1>{{ t('Course unavailable') }}</h1>
    <RouterLink to="/courses">{{ t('Browse courses') }}</RouterLink>
  </div>
</template>

<style scoped>
.reader,
.group,
.challenges,
.challenges article {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 14px;
}
.reader {
  max-width: 53rem;
  margin: auto;
  overflow-wrap: anywhere;
  --pad: clamp(14px, 3vw, 26px);
}
.top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.top,
.jump {
  font-size: 14px;
}
.top a,
.jump a {
  font-weight: 700;
  text-decoration: none;
}
.top a:hover,
.jump a:hover {
  text-decoration: underline;
}
.start,
.back {
  justify-self: start;
  min-height: 50px;
}
.foundations summary, .foundations a {
  display: block;
  padding: 10px 0;
  color: var(--color-accent-strong);
}
.foundations summary {
  display: list-item;
  cursor: pointer;
  font-weight: 650;
}
.upcoming { margin-top: 12px; }
.upcoming p { color: var(--color-muted); font-size: 15px; }
.upcoming ol { padding-left: 2rem; }
.upcoming li {
  padding: 13px 0;
  border-top: 1px solid var(--color-border);
  color: #43584e;
  content-visibility: auto;
  contain-intrinsic-size: auto 3rem;
}
.upcoming li span { display: inline-block; vertical-align: middle; width: calc(100% - 5.2rem); }
.upcoming li small { display: inline-block; text-align: right; width: 5.2rem; font-size: 0.85rem; }
.group {
  gap: 9px;
}
.reader :deep(.tabs:has(> a:nth-child(3):last-child)) {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}
@media (max-width: 430px) {
  .reader :deep(.tabs a) {
    flex-direction: column;
    font-size: clamp(11px, 3.3vw, 13px);
  }
}
h2 {
  font-size: 20px;
  margin-block: 6px;
}
.challenges article {
  padding: var(--pad);
}
.reveal {
  border-radius: 12px;
  padding: 0 14px;
  background: #f2f6f1;
}
.reveal summary {
  padding: 12px 0;
  cursor: pointer;
  font-weight: 660;
  color: var(--color-accent-strong);
}
.reveal[open] {
  padding-bottom: 14px;
}
.reveal ol {
  padding-left: 22px;
}
.reveal li + li {
  margin-top: 12px;
}
.part {
  border-top: 1px solid var(--color-border);
  padding-top: 16px;
}
.part p {
  margin-block: 8px;
}
</style>
