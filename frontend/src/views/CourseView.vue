<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import MaterialFlashcards from '../components/MaterialFlashcards.vue'
import MaterialQuestions from '../components/MaterialQuestions.vue'
import MaterialReader from '../components/MaterialReader.vue'
import StudyText from '../components/StudyText.vue'
import SubjectArt from '../components/SubjectArt.vue'
import LessonTopic from '../components/LessonTopic.vue'
import CourseTabs from '../components/CourseTabs.vue'
import CourseFilter from '../components/CourseFilter.vue'
import { useLearningWorkspace } from '../lib/workspace'
import { courseContents } from '../lib/courseContents'
import { t } from '../lib/language'

const workspace = useLearningWorkspace()
const { catalog } = workspace
const route = useRoute()
const course = computed(() => catalog.getCourse(String(route.params.courseId)))
const rows = computed(() => (course.value ? courseContents(workspace, course.value.id) : []))
const views = computed(() =>
  [
    { id: 'lessons', label: t('Lessons'), count: rows.value.length },
    {
      id: 'exercises',
      label: t('Exercises'),
      count: rows.value.reduce((n, r) => n + r.questions.length, 0),
    },
    {
      id: 'flashcards',
      label: t('Flashcards'),
      count: rows.value.reduce((n, r) => n + r.cards.length, 0),
    },
    { id: 'challenges', label: t('Challenges'), count: course.value?.challenges?.length ?? 0 },
  ].filter((v) => v.count),
)
const mode = computed(() => views.value.find((v) => v.id === route.query.view)?.id ?? 'lessons')
const search = ref('')
const selected = computed(() => rows.value.find((r) => r.lesson.id === route.query.lesson))
const visible = computed(() => {
  const term = search.value.toLowerCase().trim()
  return rows.value.filter((r) => {
    if (mode.value === 'flashcards' && !r.cards.length) return false
    if (mode.value === 'exercises' && !r.questions.length) return false
    if (!term) return true
    if (catalog.getModule(r.lesson.moduleId)?.title.toLowerCase().includes(term)) return true
    if (r.lesson.title.toLowerCase().includes(term)) return true
    const text =
      mode.value === 'flashcards'
        ? r.cards.flatMap((c) => [c.front, c.back])
        : mode.value === 'exercises'
          ? r.questions.map((q) => q.item.prompt)
          : [r.lesson.summary, r.lesson.objective, ...r.lesson.definitions.map((d) => d.term)]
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
const opened = ref(new Set<string>())
const allOpen = computed(() => visible.value.every((r) => opened.value.has(r.lesson.id)))
function toggleAll() {
  opened.value = new Set(allOpen.value ? [] : visible.value.map((row) => row.lesson.id))
}
function toggle(id: string) {
  if (opened.value.has(id)) opened.value.delete(id)
  else opened.value.add(id)
}
watch(
  () => route.fullPath,
  () => {
    search.value = ''
    opened.value = new Set(selected.value ? [selected.value.lesson.id] : [])
  },
  { immediate: true },
)
const field = computed(() => catalog.allTracks.find((track) => track.id === route.query.field)?.id)
</script>

<template>
  <div v-if="course" class="reader">
    <div class="top">
      <RouterLink :to="{ name: 'courses', query: { field } }">{{ t('← Courses') }}</RouterLink>
      <RouterLink :to="{ name: 'graph', query: { course: course.id } }">{{
        t('Course graph ↗')
      }}</RouterLink>
    </div>
    <header>
      <div>
        <p class="eyebrow">{{ t('Course library') }}</p>
        <h1 class="page-title">{{ course.title }}</h1>
        <p>{{ course.description }}</p>
      </div>
      <SubjectArt :subject="course.id" />
    </header>
    <p class="hint">
      {{
        t(
          'Browse freely. Opening lessons, answers and cards here leaves your study plan and review dates unchanged.',
        )
      }}
    </p>
    <CourseTabs :tabs="views" :current="mode" />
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
        :matches="visible.length"
        :all-open="allOpen"
        @toggle="toggleAll"
      />
      <div v-if="selected && !search" class="jump">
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
        <h2>{{ group.title }}</h2>
        <LessonTopic
          v-for="{ lesson, questions, cards } in group.items"
          :key="lesson.id"
          :lesson-id="lesson.id"
          :title="lesson.title"
          :expanded="opened.has(lesson.id)"
          :badge="
            mode === 'lessons'
              ? t('{n} min', { n: lesson.estimatedMinutes })
              : mode === 'exercises'
                ? questions.length
                : cards.length
          "
          @toggle="toggle(lesson.id)"
        >
          <MaterialReader v-if="mode === 'lessons'" :lesson="lesson" :cards="cards" />
          <MaterialQuestions v-else-if="mode === 'exercises'" :questions="questions" />
          <MaterialFlashcards v-else-if="mode === 'flashcards'" :cards="cards" />
        </LessonTopic>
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
.top,
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.top,
.jump,
.hint {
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
header {
  border-radius: 24px;
  padding: var(--pad);
  background: linear-gradient(110deg, #ddf5e6, #ecf4dc);
}
header svg {
  width: clamp(72px, 16vw, 135px);
  flex: none;
}
header h1 {
  font-size: clamp(22px, 3vw, 32px);
  margin: 7px 0;
}
.hint {
  color: var(--color-text-soft);
}
.group {
  gap: 9px;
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
@media (max-width: 660px) {
  header {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 6px;
    align-items: start;
  }
  header div {
    display: contents;
  }
  header svg {
    grid-column: 2;
    grid-row: 1/3;
  }
  header div p:last-child {
    grid-column: 1/-1;
    font-size: 14px;
  }
}
</style>
