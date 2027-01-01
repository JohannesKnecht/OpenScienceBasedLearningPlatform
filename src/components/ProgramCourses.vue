<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { t } from '../lib/language'
import { educationGroup, educationGroups, hasStudyPath, termName } from '../lib/programCourse'
import { useLearningWorkspace } from '../lib/workspace'
import CourseList from './CourseList.vue'

const props = defineProps<{ fieldId?: string }>()
const { catalog, content } = useLearningWorkspace()

const query = ref('')
const stage = ref('')
const batchSize = 32
const limits = ref({ school: batchSize, university: batchSize })
const field = computed(() => (props.fieldId ? catalog.getTrack(props.fieldId) : undefined))
const isSchool = computed(() => !!field.value?.grades)
const studyPath = computed(() => hasStudyPath(catalog, props.fieldId))
const courses = computed(() => {
  void content?.state.loaded
  if (props.fieldId && !field.value) return []
  const shared = (field.value ? catalog.getTrackCourses(field.value.id) : catalog.allCourses).map(
    (course) => ({
      id: course.id,
      education: educationGroup(catalog.getTrack(course.trackId)),
      semester: field.value?.grades?.[course.id] ??
        (studyPath.value ? field.value?.semesters?.[course.id] : undefined),
      title: searchable(course.title),
      topics: [
        ...course.moduleIds.map((id) => catalog.getModule(id)?.title),
        ...(course.later ?? []).map(row => row.title),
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
      education: educationGroup(catalog.getTrack(course.fieldId)),
      semester: course.semester,
      title: searchable(course.title),
      topics: [course.caseTitle, ...(course.units ?? []).map((u) => u.title)],
    }))
  const list = [...shared, ...other]
  return field.value ? list.sort((a, b) => (a.semester ?? -1) - (b.semester ?? -1)) : list
})

function stageTitle(semester?: number) {
  if (semester === undefined) return ''
  const bachelorSemesters = field.value?.bachelorSemesters
  if (bachelorSemesters !== undefined) return semester <= bachelorSemesters ? 'Bachelor' : 'Master'
  if (!isSchool.value) return ''
  return semester < 6 ? 'Elementary school' : semester < 9 ? 'Middle school' : 'High school'
}

const stages = computed(() => [
  ...new Set(courses.value.map((item) => stageTitle(item.semester)).filter(Boolean)),
])
function searchable(text: string) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/ß/g, 'ss')
    .replace(/[\s·–—-]+/g, ' ')
    .trim()
}

const search = computed(() => searchable(query.value))
const matches = computed(() => {
  const term = search.value
  const list = courses.value.filter(
    (item) =>
      (!stage.value || stageTitle(item.semester) === stage.value) &&
      (!term ||
        item.title.includes(term) ||
        item.topics.some((text) => text && searchable(text).includes(term))),
  )

  if (!term || field.value) return list
  const rank = (title: string) => (title === term ? 0 : title.includes(term) ? 1 : 2)
  return list.sort((a, b) => rank(a.title) - rank(b.title))
})
const groups = computed(() => educationGroups.map((group) => ({
  ...group,
  courses: matches.value.filter((course) => course.education === group.id),
})).filter((group) => group.courses.length))

const sections = computed(() => {
  const groups = new Map<string, Map<number | undefined, string[]>>()
  for (const item of matches.value) {
    const name = stageTitle(item.semester)
    if (!groups.has(name)) groups.set(name, new Map())
    const terms = groups.get(name)!
    if (!terms.has(item.semester)) terms.set(item.semester, [])
    terms.get(item.semester)!.push(item.id)
  }
  return groups
})
function resetLimits() {
  limits.value = { school: batchSize, university: batchSize }
}
function clearFilters() {
  query.value = ''
  stage.value = ''
  resetLimits()
}
watch(() => props.fieldId, clearFilters)
watch(query, resetLimits)
</script>
<template>
  <section :key="fieldId" class="program" :aria-label="t('Course catalog')">
    <div class="filters">
      <label class="search">
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          aria-hidden="true"
        >
          <circle cx="10" cy="10" r="7" />
          <path d="m15 15 6 6" />
        </svg>
        <input
          v-model="query"
          type="search"
          :aria-label="t('Search courses and topics')"
          :placeholder="t('Search courses and topics')"
        />
      </label>
      <select v-if="field && stages.length > 1" v-model="stage" :aria-label="t('Study stage')">
        <option value="">{{ t('All stages') }}</option>
        <option v-for="name in stages" :key="name" :value="name">{{ t(name) }}</option>
      </select>
    </div>

    <slot v-if="!search" />
    <div class="count">
      <h2>{{ field?.title ?? t('All courses') }}</h2>
      <p v-if="matches.length" class="muted" role="status">
        {{ matches.length === 1 ? t('1 course') : t('{n} courses', { n: matches.length }) }}
      </p>
    </div>
    <p v-if="field && !isSchool" class="path-note">
      {{ t(studyPath
        ? 'This is the app’s own study plan, not a university program. It leads to no degree.'
        : 'These courses are for self-study. They are not a university program and do not lead to a degree.') }}
    </p>
    <div v-if="field && studyPath" class="guide">
      <p class="muted">
        {{ t('Follow the suggested order or choose any courses you like.') }}
      </p>
      <RouterLink
        class="module-map"
        :to="{ name: 'graph', query: { field: fieldId } }"
        >{{ t('View connections →') }}</RouterLink
      >
    </div>
    <div v-if="!courses.length" class="empty">
      <span role="status">{{ content?.state.unavailable
        ? t('The course list could not be loaded.')
        : t('No courses are available right now.') }}</span>
      <button v-if="content?.state.unavailable" type="button" class="ui-button" @click="content.retry()">{{ t('Try again') }}</button>
      <RouterLink to="/learn">{{ t('← Start page') }}</RouterLink>
    </div>
    <div v-else-if="!matches.length" class="empty">
      <span role="status">{{ t('No courses match these filters.') }}</span>
      <button type="button" class="ui-button" @click="clearFilters">
        {{ t('Clear filters') }}
      </button>
    </div>
    <template v-else-if="field">
      <section v-for="[name, terms] in sections" :key="name">
        <h3 v-if="name" class="stage">{{ t(name) }}</h3>
        <div v-for="[semester, ids] in terms" :key="semester ?? 'available'" class="term">
          <component :is="name ? 'h4' : 'h3'" class="eyebrow">{{
            semester === undefined ? t('Available courses') :
              termName(isSchool, semester - (name === 'Master' ? (field.bachelorSemesters ?? 0) : 0))
          }}</component>
          <CourseList :course-ids="ids" />
        </div>
      </section>
    </template>
    <template v-else>
      <section
        v-for="group in groups"
        :key="group.id"
        class="course-group"
        :aria-labelledby="'courses-' + group.id"
      >
        <h3 :id="'courses-' + group.id">{{ t(group.label) }}</h3>
        <CourseList :course-ids="group.courses.slice(0, limits[group.id]).map((course) => course.id)" />
        <button
          v-if="group.courses.length > limits[group.id]"
          class="ui-button more"
          type="button"
          @click="limits[group.id] += batchSize"
        >
          {{ t('Show more courses') }}
        </button>
      </section>
    </template>
    <div v-if="search" class="programs-after-results"><slot /></div>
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
.path-note {
  margin-bottom: 6px;
}
.module-map {
  font-weight: 710;
  text-decoration: none;
  padding-block: 8px;
}
.filters {
  margin-bottom: 16px;
}
.filters,
.empty {
  display: flex;
  gap: 9px;
  flex-wrap: wrap;
  align-items: center;
}
.filters input,
.filters select {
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
.search {
  position: relative;
  min-width: 0;
  flex: 3 1 240px;
}
.search svg {
  position: absolute;
  top: 50%;
  left: 12px;
  transform: translateY(-50%);
  color: var(--color-text-soft);
  pointer-events: none;
}
.filters input {
  width: 100%;
  padding-left: 40px;
}
.empty {
  justify-content: space-between;
  margin-top: 15px;
}
.stage {
  font-size: 19px;
  margin-top: 22px;
}
.term {
  margin-top: 15px;
}
.term > .eyebrow {
  letter-spacing: 0.08em;
  display: flex;
  align-items: center;
  gap: 12px;
}
.term > .eyebrow::after {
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
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px 12px;
  margin: 10px 0 12px;
}
.count h2 {
  font-size: 21px;
}
.course-group h3 {
  font-size: 18px;
  margin: 0 0 10px;
}
.course-group + .course-group {
  margin-top: 24px;
  border-top: 1px solid var(--color-border);
  padding-top: 20px;
}
.programs-after-results {
  margin-top: 20px;
}
.more {
  width: 100%;
  margin-top: 20px;
}
</style>
