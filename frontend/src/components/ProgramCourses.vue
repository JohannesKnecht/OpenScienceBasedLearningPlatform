<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { OUTLINES } from '../content/split'
import { t } from '../lib/language'
import { termName } from '../lib/programCourse'
import { useLearningWorkspace } from '../lib/workspace'
import CourseList from './CourseList.vue'

const props = defineProps<{ fieldId?: string }>()
const { catalog, content } = useLearningWorkspace()
// The list appears at once. The titles of the lessons follow for the search and the outlines.
onMounted(() => content?.warm([OUTLINES]))
const query = ref('')
const stage = ref('')
const batchSize = 32
const limit = ref(batchSize)
const field = computed(() => (props.fieldId ? catalog.getTrack(props.fieldId) : undefined))
const isMedicine = computed(() => props.fieldId === 'field-med')
const isSchool = computed(() => props.fieldId === 'field-school')
const courses = computed(() => {
  void content?.state.loaded
  if (props.fieldId && !field.value) return []
  const shared = (field.value ? catalog.getTrackCourses(field.value.id) : catalog.allCourses).map(
    (course) => ({
      id: course.id,
      semester: isSchool.value
        ? (field.value?.grades?.[course.id] ?? -1)
        : (field.value?.semesters?.[course.id] ?? 1),
      titles: [
        course.title,
        ...course.moduleIds.map((id) => catalog.getModule(id)?.title),
        ...catalog
          .getOrderedCourseLessons(course.id)
          .flatMap((lesson) => [
            lesson.title,
            ...lesson.definitions.map((definition) => definition.term),
          ]),
      ],
    }),
  )
  const other = (catalog.curriculum.degreeModules ?? [])
    .filter((course) => !props.fieldId || course.fieldId === props.fieldId)
    .map((course) => ({
      id: course.id,
      semester: course.semester,
      titles: [course.title, course.caseTitle, ...(course.units ?? []).map((u) => u.title)],
    }))
  const list = [...shared, ...other]
  return field.value ? list.sort((a, b) => a.semester - b.semester) : list
})

function stageTitle(semester: number) {
  if (semester < 0) return ''
  if (isSchool.value)
    return semester < 6 ? 'Elementary school' : semester < 9 ? 'Middle school' : 'High school'
  if (!isMedicine.value) return semester <= 6 ? 'Bachelor' : 'Master'
  if (semester <= 4) return 'Preclinical'
  return semester <= 10 ? 'Clinical studies' : 'Practical year'
}

const stages = computed(() => [
  ...new Set(courses.value.map((item) => stageTitle(item.semester)).filter(Boolean)),
])
const matches = computed(() => {
  const title = query.value.trim().toLowerCase()
  return courses.value.filter(
    (item) =>
      (!stage.value || stageTitle(item.semester) === stage.value) &&
      (!title || item.titles.some((text) => text?.toLowerCase().includes(title))),
  )
})
const sections = computed(() => {
  const groups = new Map<string, Map<number, string[]>>()
  for (const item of matches.value) {
    const name = stageTitle(item.semester)
    if (!groups.has(name)) groups.set(name, new Map())
    const terms = groups.get(name)!
    if (!terms.has(item.semester)) terms.set(item.semester, [])
    terms.get(item.semester)!.push(item.id)
  }
  return groups
})
function clearFilters() {
  query.value = ''
  stage.value = ''
  limit.value = batchSize
}
watch(() => props.fieldId, clearFilters)
watch(query, () => {
  limit.value = batchSize
  // Without the titles a search finds too little, so tell the learner to wait or to try again.
  if (query.value) void content?.load([OUTLINES])
})
</script>
<template>
  <section v-if="courses.length" :key="fieldId" class="program" :aria-label="t('Course catalog')">
    <div class="guide">
      <p class="muted">
        {{
          field
            ? t('Follow the suggested order or choose any courses you like.')
            : t('Search all courses or choose a study program above.')
        }}
        <RouterLink
          v-if="fieldId === 'field-math'"
          :to="{ name: 'courses', query: { field: 'field-school' } }"
          >{{ t('Explore school courses →') }}</RouterLink
        >
        <template v-if="isMedicine">{{ ' ' + t('Conceptual study only.') }}</template>
      </p>
      <RouterLink
        v-if="field && catalog.curriculum.degreeModules?.some((m) => m.fieldId === fieldId)"
        class="module-map"
        :to="{ name: 'graph', query: { field: fieldId } }"
        >{{ t('View connections →') }}</RouterLink
      >
    </div>
    <div class="filters">
      <input
        v-model="query"
        type="search"
        :aria-label="t('Search courses and topics')"
        :placeholder="t('Search courses and topics')"
      />
      <select v-if="field && stages.length > 1" v-model="stage" :aria-label="t('Study stage')">
        <option value="">{{ t('All stages') }}</option>
        <option v-for="name in stages" :key="name" :value="name">{{ t(name) }}</option>
      </select>
    </div>
    <div v-if="!matches.length" class="empty">
      <span role="status">{{ t('No courses match these filters.') }}</span>
      <button type="button" class="ui-button" @click="clearFilters">
        {{ t('Clear filters') }}
      </button>
    </div>
    <template v-else-if="field">
      <section v-for="[name, terms] in sections" :key="name">
        <h3 v-if="name">{{ t(name) }}</h3>
        <div v-for="[semester, ids] in terms" :key="semester" class="term">
          <h4 v-if="semester >= 0" class="eyebrow">{{ termName(field.id, semester) }}</h4>
          <CourseList :course-ids="ids" />
        </div>
      </section>
    </template>
    <template v-else>
      <p class="count muted" role="status">
        {{ matches.length === 1 ? t('1 course') : t('{n} courses', { n: matches.length }) }}
      </p>
      <CourseList :course-ids="matches.slice(0, limit).map((c) => c.id)" />
      <button
        v-if="matches.length > limit"
        class="ui-button more"
        type="button"
        @click="limit += batchSize"
      >
        {{ t('Show more courses') }}
      </button>
    </template>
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
.term .courses {
  margin-top: 12px;
}
.term + .term {
  margin-top: 32px;
}
.count {
  margin: 12px 0;
}
.more {
  width: 100%;
  margin-top: 20px;
}
</style>
