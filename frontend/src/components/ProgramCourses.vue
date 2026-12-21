<script setup lang="ts">
import { computed, ref, watch } from 'vue'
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
const completed = (id: string) => progress.progressState.completedModules?.includes(id) ?? false

function stageTitle(semester: number) {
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
    if (!item.title.toLowerCase().includes(title)) continue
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
  <details v-if="modules.length" :key="fieldId" class="program">
    <summary>
      <svg
        class="books"
        aria-hidden="true"
        viewBox="0 0 42 42"
        width="42"
        height="42"
        fill="none"
        stroke="#154f40"
        stroke-width="1.8"
        stroke-linejoin="round"
        stroke-linecap="round"
      >
        <rect x="1" y="1" width="40" height="40" rx="13" fill="#dcf4df" stroke="none" />
        <path d="M11 12h6v18h-6z" fill="#82d8ac" />
        <path d="M17 16h6v14h-6z" fill="#fff" />
        <path d="m23 13 5-1.5L33 29l-5 1.5Z" fill="#ffce72" />
        <path d="M9 31h25M13 16h2m4 10h2m6-10 2-.6" />
      </svg>
      <span class="summary-label">
        <strong>University modules</strong>
        <span>{{ stages.join(' · ') }}</span>
      </span>
      <span class="count">{{ modules.length }}</span>
      <svg
        class="chevron"
        aria-hidden="true"
        width="18"
        height="18"
        viewBox="0 0 18 18"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path d="m4 7 5 5 5-5" />
      </svg>
    </summary>
    <div class="browser">
      <p class="muted">
        Open any short module for a worked example, four flashcards and a self-check.
        <template v-if="isMedicine"> All stages cover concepts only.</template>
        <RouterLink class="module-map" :to="{ name: 'graph', query: { field: fieldId } }"
          >See module connections →</RouterLink
        >
      </p>
      <div class="filters">
        <input
          v-model="query"
          type="search"
          aria-label="Search modules"
          placeholder="Search modules"
        />
        <select v-model="stage" aria-label="Study stage">
          <option value="">All stages</option>
          <option v-for="name in stages" :key="name" :value="name">{{ name }}</option>
        </select>
      </div>
      <div v-if="!sections.size" class="empty">
        <span role="status">No modules match these filters.</span>
        <button type="button" class="ui-button" @click="clearFilters">Clear filters</button>
      </div>
      <section v-for="[name, terms] in sections" :key="name">
        <h3>{{ name }}</h3>
        <div v-for="[semester, items] in terms" :key="semester" class="term">
          <h4 class="eyebrow">
            {{ isMedicine ? 'Year ' + Math.ceil(semester / 2) + ' · ' : '' }}Semester {{ semester }}
          </h4>
          <ul>
            <li v-for="item in items" :key="item.id">
              <RouterLink :to="{ name: 'module', params: { id: item.id } }">
                <span>{{ item.title }}</span>
                <span v-if="completed(item.id)" class="complete">✓ Studied</span>
              </RouterLink>
              <button
                type="button"
                class="toggle"
                :aria-label="(selected(item.id) ? 'Remove module, ' : 'Add module, ') + item.title"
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
  </details>
</template>

<style scoped>
.module-map {
  display: block;
  width: fit-content;
  font-weight: 700;
  padding: 8px 0;
}
.program {
  --gutter: clamp(12px, 3vw, 22px);
  container-type: inline-size;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-card);
  color: var(--color-heading);
  font-size: 14px;
}
summary {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 66px;
  cursor: pointer;
  padding: 11px var(--gutter);
  list-style: none;
  border-radius: inherit;
}
summary::-webkit-details-marker {
  display: none;
}
summary:hover {
  background: #f1faf4;
}
summary svg {
  flex: none;
}
.summary-label {
  display: grid;
  gap: 3px;
  margin-right: auto;
  line-height: 1.35;
}
.summary-label strong {
  font-size: 16px;
  letter-spacing: -0.02em;
}
.summary-label span {
  color: var(--color-text-soft);
  font-size: 12px;
}
.count {
  padding: 2px 9px;
  font-size: 13px;
  color: var(--color-accent);
  background: #e6f4eb;
  border-radius: 1rem;
  font-weight: 720;
}
.program[open] .chevron {
  transform: rotate(180deg);
}
.browser {
  padding: 0 var(--gutter) 14px;
}
.browser > p {
  margin: 4px 0 14px;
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
  list-style: none;
  padding: 0;
}
li {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 5px 0;
}
li + li {
  border-top: 1px solid #eef2ed;
}
li a {
  display: flex;
  align-items: center;
  gap: 5px 12px;
  flex-wrap: wrap;
  flex: 1;
  min-width: 0;
  min-height: 44px;
  color: var(--color-accent-strong);
  line-height: 1.35;
  font-weight: 680;
  text-decoration: none;
  overflow-wrap: anywhere;
}
li a:hover span:first-child {
  text-decoration: underline;
}
.complete {
  font-size: 12px;
  color: var(--color-accent);
}
.toggle {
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
@container (min-width: 720px) {
  ul {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 10px;
    margin-top: 8px;
  }
  ul li {
    padding: 5px 5px 5px 12px;
    border: 1px solid var(--color-border);
    background: #f9fbf8;
    border-radius: 14px;
    gap: 6px;
  }
  .toggle {
    min-width: 72px;
  }
}
@container (max-width: 360px) {
  summary {
    gap: 7px;
  }
  .summary-label strong {
    font-size: 14px;
  }
  .summary-label span {
    font-size: 11px;
  }
  .books {
    width: 34px;
  }
  .toggle {
    min-width: 76px;
  }
}
</style>
