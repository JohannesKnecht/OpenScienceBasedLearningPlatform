<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import MaterialQuestions from '../components/MaterialQuestions.vue'
import MaterialReader from '../components/MaterialReader.vue'
import StudyText from '../components/StudyText.vue'
import SubjectArt from '../components/SubjectArt.vue'
import SkillSymbol from '../components/SkillSymbol.vue'
import { useLearningWorkspace } from '../lib/workspace'
import { courseContents } from '../lib/courseContents'

const workspace = useLearningWorkspace()
const { catalog } = workspace
const route = useRoute()
const course = computed(() => catalog.getCourse(String(route.params.courseId)))
const rows = computed(() => (course.value ? courseContents(workspace, course.value.id) : []))
const views = computed(() =>
  [
    { id: 'lessons', label: 'Lessons', count: rows.value.length },
    {
      id: 'exercises',
      label: 'Exercises',
      count: rows.value.reduce((n, r) => n + r.questions.length, 0),
    },
    {
      id: 'flashcards',
      label: 'Flashcards',
      count: rows.value.reduce((n, r) => n + r.cards.length, 0),
    },
    { id: 'challenges', label: 'Challenges', count: course.value?.challenges?.length ?? 0 },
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
      <RouterLink :to="{ name: 'courses', query: { field } }">← Courses</RouterLink>
      <RouterLink :to="{ name: 'graph', query: { course: course.id } }">Course graph ↗</RouterLink>
    </div>
    <header>
      <div>
        <p class="eyebrow">Course library</p>
        <h1 class="page-title">{{ course.title }}</h1>
        <p>{{ course.description }}</p>
      </div>
      <SubjectArt :subject="course.id" />
    </header>
    <p class="hint">
      Browse freely. Opening lessons, answers and cards here leaves your study plan and review dates
      unchanged.
    </p>
    <nav class="tabs" aria-label="Course contents">
      <RouterLink
        v-for="tab in views"
        :key="tab.id"
        :aria-current="mode === tab.id ? 'page' : undefined"
        :to="{
          name: 'course',
          params: { courseId: course.id },
          query: { field, view: tab.id, lesson: selected?.lesson.id },
        }"
      >
        {{ tab.label }} <span>{{ tab.count }}</span>
      </RouterLink>
    </nav>
    <section v-if="mode === 'challenges'" class="challenges" aria-label="Course challenges">
      <article v-for="challenge in course.challenges" :key="challenge.title" class="panel">
        <p class="eyebrow">{{ challenge.parts?.length ? 'Final problem' : 'Challenge' }}</p>
        <h2><StudyText :text="challenge.title" /></h2>
        <p><StudyText :text="challenge.task" /></p>
        <details v-if="challenge.checks.length" class="reveal">
          <summary>Show worked solution</summary>
          <ol>
            <li v-for="(check, i) in challenge.checks" :key="i"><StudyText :text="check" /></li>
          </ol>
        </details>
        <div v-for="(part, i) in challenge.parts" :key="i" class="part">
          <h3 class="eyebrow">Part {{ i + 1 }}</h3>
          <p><StudyText :text="part.prompt" /></p>
          <details class="reveal">
            <summary>Show solution</summary>
            <p><StudyText :text="part.solution" /></p>
          </details>
        </div>
      </article>
    </section>
    <template v-else>
      <div class="filter">
        <input
          v-model="search"
          type="search"
          :placeholder="'Search ' + mode"
          :aria-label="'Search ' + mode"
        />
        <button class="ui-button" v-if="visible.length" @click="toggleAll">
          {{ allOpen ? 'Collapse all' : 'Expand all' }}
        </button>
      </div>
      <p v-if="!visible.length" role="status">No matches. Try a different term.</p>
      <div v-if="selected && !search" class="jump">
        <a
          :href="'#topic-' + selected.lesson.id"
          @click.prevent="
            ($event.currentTarget as HTMLElement).ownerDocument
              .getElementById('topic-' + selected.lesson.id)
              ?.scrollIntoView()
          "
          >Go to {{ selected.lesson.title }} ↓</a
        >
      </div>
      <section v-for="group in groups" :key="group.id" class="group">
        <h2>{{ group.title }}</h2>
        <article
          class="topic panel"
          v-for="{ lesson, questions, cards } in group.items"
          :key="lesson.id"
          :id="'topic-' + lesson.id"
        >
          <button
            type="button"
            class="topic-title"
            :aria-expanded="opened.has(lesson.id)"
            @click="toggle(lesson.id)"
          >
            <SkillSymbol :id="lesson.id" />
            <span>{{ lesson.title }}</span>
            <small>{{
              mode === 'lessons'
                ? lesson.estimatedMinutes + ' min'
                : mode === 'exercises'
                  ? questions.length
                  : cards.length
            }}</small>
            <svg
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              width="18"
              height="18"
              aria-hidden="true"
            >
              <path d="m5 8 5 5 5-5" />
            </svg>
          </button>
          <div v-if="opened.has(lesson.id)" :key="mode" class="body">
            <MaterialReader v-if="mode === 'lessons'" :lesson="lesson" />
            <MaterialQuestions v-if="mode === 'exercises'" :questions="questions" />
            <div v-if="mode === 'flashcards'" class="cards">
              <details v-for="card in cards" :key="card.id" class="reveal">
                <summary><StudyText :text="card.front" /></summary>
                <p><StudyText :text="card.back" /></p>
                <a
                  v-if="card.source.url.startsWith('https://')"
                  :href="card.source.url"
                  rel="noopener noreferrer"
                  target="_blank"
                  >{{ card.source.label }} ↗</a
                >
              </details>
            </div>
          </div>
        </article>
      </section>
    </template>
    <RouterLink
      v-if="$router.hasRoute('workshop-' + course.id)"
      class="ui-button"
      :to="{ name: 'workshop-' + course.id }"
      >Open lab</RouterLink
    >
  </div>
  <div v-else class="reader">
    <h1>Course unavailable</h1>
    <RouterLink to="/courses">Browse courses</RouterLink>
  </div>
</template>

<style scoped>
.reader,
.group,
.challenges,
.cards,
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
header,
.filter {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.top,
.jump,
.hint,
.reveal a {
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
.tabs {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 9rem), 1fr));
  gap: 5px;
  border-radius: 16px;
  background: #e8eee8;
  padding: 5px;
}
.tabs a {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border-radius: 12px;
  min-height: 44px;
  font-size: 14px;
  font-weight: 700;
  color: var(--color-text-soft);
  text-decoration: none;
}
.tabs span {
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: var(--color-accent);
}
.tabs a[aria-current='page'] {
  background: white;
  box-shadow: 0 1px 5px #254a301c;
  color: var(--color-heading);
}
.filter input {
  border: 1px solid var(--color-border);
  border-radius: 13px;
  font-size: 16px;
  flex: 1;
  min-width: 0;
  min-height: 44px;
  padding: 9px 14px;
}
.filter button {
  font-size: 13px;
  padding-inline: 12px;
}
.group {
  gap: 9px;
}
h2 {
  font-size: 20px;
  margin-block: 6px;
}
.topic {
  padding: 0;
  scroll-margin-top: 12px;
  border-radius: 16px;
}
.topic-title {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px var(--pad);
  text-align: left;
  background: none;
  border: none;
  cursor: pointer;
  font-weight: 700;
  color: var(--color-heading);
  border-radius: 16px;
}
.topic-title:hover,
.topic-title[aria-expanded='true'] {
  background: #f1f7f0;
}
.topic-title[aria-expanded='true'] svg:last-child {
  transform: rotate(180deg);
}
.topic-title svg {
  color: var(--color-accent);
  flex: none;
}
.topic-title small {
  margin-left: auto;
  white-space: nowrap;
  color: var(--color-text-muted);
  font-size: 12px;
  font-weight: 600;
}
.body,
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
.reveal a {
  display: inline-block;
  margin-top: 8px;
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
  .tabs {
    grid-template-columns: 1fr 1fr;
  }
  .tabs a {
    font-size: 13px;
  }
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
  .topic-title {
    gap: 7px;
    font-size: 14px;
  }
}
</style>
