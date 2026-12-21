<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { courseStatus, termName } from '../lib/programCourse'
import { useLearningWorkspace } from '../lib/workspace'

const props = defineProps<{ fieldId: string }>()
const { catalog, progress } = useLearningWorkspace()
const isMedicine = computed(() => props.fieldId === 'field-med')
const modules = computed(() =>
  (catalog.curriculum.degreeModules ?? [])
    .filter((item) => item.fieldId === props.fieldId)
    .sort((a, b) => a.semester - b.semester),
)
const query = ref('')
const stage = ref('')
const selected = (id: string) => progress.progressState.selectedModules?.includes(id) ?? false
const results = computed(
  () =>
    new Map(
      modules.value.map((course) => [course.id, courseStatus(course, progress.progressState)]),
    ),
)

function stageTitle(semester: number) {
  if (props.fieldId === 'field-school')
    return semester < 6 ? 'Elementary school' : semester < 9 ? 'Middle school' : 'High school'
  if (!isMedicine.value) return semester <= 6 ? 'Bachelor' : 'Master'
  if (semester <= 4) return 'Preclinical'
  return semester <= 10 ? 'Clinical studies' : 'Practical year'
}

const stages = computed(() => [...new Set(modules.value.map((item) => stageTitle(item.semester)))])
const sections = computed(() => {
  const title = query.value.trim().toLowerCase()
  const groups = new Map<string, Map<number, typeof modules.value>>()
  for (const item of modules.value) {
    const name = stageTitle(item.semester)
    if (stage.value && stage.value !== name) continue
    if (
      ![item.title, item.caseTitle, ...(item.units ?? []).map((u) => u.title)].some((text) =>
        text?.toLowerCase().includes(title),
      )
    )
      continue
    if (!groups.has(name)) groups.set(name, new Map())
    const terms = groups.get(name)!
    if (!terms.has(item.semester)) terms.set(item.semester, [])
    terms.get(item.semester)!.push(item)
  }
  return groups
})

function clearFilters() {
  query.value = ''
  stage.value = ''
}

watch(() => props.fieldId, clearFilters)
</script>

<template>
  <section v-if="modules.length" :key="fieldId" class="program" aria-label="Course sequence">
    <div class="browser">
      <div class="guide">
        <p class="muted">
          Open any module to explore its lessons. Add it on its own or include the full path under
          Prerequisites.
          <RouterLink
            v-if="fieldId === 'field-math'"
            :to="{ name: 'courses', query: { field: 'field-school' } }"
            >Start with K–12 mathematics →</RouterLink
          >
          <template v-if="isMedicine"> Conceptual study only.</template>
        </p>
        <RouterLink class="module-map" :to="{ name: 'graph', query: { field: fieldId } }"
          >View connections →</RouterLink
        >
      </div>
      <div class="filters">
        <input
          v-model="query"
          type="search"
          aria-label="Search courses and topics"
          placeholder="Search courses and topics"
        />
        <select v-model="stage" aria-label="Study stage">
          <option value="">All stages</option>
          <option v-for="name in stages" :key="name" :value="name">{{ name }}</option>
        </select>
      </div>
      <div v-if="!sections.size" class="empty">
        <span role="status">No courses match these filters.</span>
        <button type="button" class="ui-button" @click="clearFilters">Clear filters</button>
      </div>
      <section v-for="[name, terms] in sections" :key="name">
        <h3>{{ name }}</h3>
        <div v-for="[semester, items] in terms" :key="semester" class="term">
          <h4 class="eyebrow">
            {{ termName(fieldId, semester) }}
          </h4>
          <ul>
            <li
              v-for="item in items"
              :key="item.id"
              :data-program="item.id"
              :class="{ added: selected(item.id) }"
            >
              <RouterLink :to="{ name: 'module', params: { id: item.id } }">
                <strong>{{ item.title }}</strong>
                <span v-if="item.units" class="stats">
                  {{ item.units.length }} lessons ·
                  {{ item.units.reduce((n, u) => n + u.cards.length, item.cards.length) }} cards
                  <template v-if="item.challenges?.length"> · Final problem</template>
                </span>
                <span v-else class="stats">Case study · {{ item.cards.length }} cards</span>
                <span class="browse">Browse contents →</span>
              </RouterLink>
              <span v-if="results.get(item.id)?.done" class="complete">✓ Studied</span>
              <span v-else-if="results.get(item.id)?.solved" class="complete"
                >{{ results.get(item.id)?.solved }} solved</span
              >
              <button
                type="button"
                class="toggle"
                :aria-label="(selected(item.id) ? 'Remove course, ' : 'Add course, ') + item.title"
                :aria-pressed="selected(item.id)"
                @click="progress.toggleModule(item.id)"
              >
                <span aria-hidden="true">{{ selected(item.id) ? '✓' : '+' }}</span>
                {{ selected(item.id) ? 'Added' : 'Add' }}
              </button>
            </li>
          </ul>
        </div>
      </section>
    </div>
  </section>
</template>

<style scoped>
.program {
  container-type: inline-size;
  color: var(--color-heading);
  font-size: 14px;
}
.guide {
  display: flex;
  gap: 8px 18px;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 14px;
}
.module-map {
  font-weight: 710;
  text-decoration: none;
  padding-block: 8px;
}
.filters,
.empty {
  display: flex;
  gap: 9px;
  flex-wrap: wrap;
  align-items: center;
}
.filters > * {
  padding: 8px 11px;
  border: 1px solid var(--color-border);
  color: var(--color-heading);
  background-color: var(--color-surface);
  border-radius: 12px;
  min-width: 0;
  min-height: 44px;
  flex: 1 1 130px;
  font-size: 16px;
}
.filters input {
  flex: 3 1 200px;
}
.empty {
  justify-content: space-between;
  margin-top: 15px;
}
h3 {
  font-size: 19px;
  margin-top: 22px;
}
.term {
  margin-top: 15px;
}
h4 {
  letter-spacing: 0.08em;
  display: flex;
  align-items: center;
  gap: 12px;
}
h4::after {
  content: '';
  height: 1px;
  background: var(--color-border);
  flex: 1;
}
ul {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 246px), 1fr));
  gap: 12px;
  list-style: none;
  padding: 0;
  margin-top: 10px;
}
li {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: 18px;
  padding: 0 15px 13px;
  gap: 6px;
  position: relative;
}
li:hover {
  border-color: #81ae9c;
}
li.added {
  border-color: #85bc9c;
  background: #f6fff8;
}
li a {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 8px;
  grid-column: 1/-1;
  color: var(--color-heading);
  text-decoration: none;
  padding-top: 16px;
  align-self: stretch;
  overflow-wrap: anywhere;
  line-height: 1.35;
}
li a::after {
  position: absolute;
  inset: 0;
  content: '';
  border-radius: 18px;
}
li a strong {
  font-weight: 760;
  font-size: 16px;
  letter-spacing: -0.02em;
}
.stats {
  color: var(--color-text-soft);
  font-size: 13px;
  margin-top: auto;
}
.browse {
  position: absolute;
  bottom: 25px;
  font-size: 13px;
  font-weight: 720;
  color: var(--color-accent);
}
li a:hover .browse {
  text-decoration: underline;
}
.complete {
  font-weight: 700;
  font-size: 12px;
  color: var(--color-accent);
  margin-bottom: 5px;
  grid-column: 1/-1;
}
.toggle {
  position: relative;
  grid-column: 2;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  gap: 4px;
  min-height: 44px;
  min-width: 86px;
  padding: 6px;
  border: 1px solid var(--color-border);
  border-radius: 12px;
  color: var(--color-accent);
  background: var(--color-surface);
  font-weight: 700;
  font-size: 13px;
}
.toggle span {
  font-size: 17px;
  line-height: 1;
}
.toggle:hover {
  border-color: var(--color-accent);
}
.toggle[aria-pressed='true'] {
  background: #e2f5eb;
}
@container (max-width: 300px) {
  .toggle {
    min-width: 66px;
  }
  .browse {
    font-size: 12px;
  }
  li {
    padding-inline: 12px;
  }
}
</style>
