<script setup lang="ts">
import { computed, ref } from 'vue'
import { useLearningWorkspace } from '../lib/workspace'
import type { Track } from '../runtime/model'
import { t } from '../lib/language'
import { educationGroup, educationGroups, hasStudyPath } from '../lib/programCourse'
import SubjectArt, { fieldArt } from './SubjectArt.vue'

const { catalog, progress } = useLearningWorkspace()
const props = defineProps<{ fields: Track[]; selected?: Track }>()
const expanded = ref(false)
const studyPaths = computed(() => props.fields.every((field) => hasStudyPath(catalog, field.id)))
const studyPathSelected = computed(() => hasStudyPath(catalog, props.selected?.id))

const programs = computed(() =>
  props.selected
    ? [props.selected, ...props.fields.filter((item) => item !== props.selected)]
    : props.fields,
)

const groups = computed(() => educationGroups.map((group) => ({
  ...group,
  fields: programs.value.filter((field) => educationGroup(field) === group.id),
})).filter((group) => group.fields.length))

const count = (id: string) =>
  [
    ...(catalog.curriculum.degreeModules ?? [])
      .filter((course) => course.fieldId === id)
      .flatMap((course) => course.units ?? []),
    ...catalog.getTrackCourses(id).flatMap((course) => catalog.getOrderedCourseLessons(course.id)),
  ].reduce((n, row) => n + (row.size ?? 1), 0) +
  catalog.getTrackCourses(id).reduce((n, course) => n + (course.laterCount ?? 0), 0)
const selection = computed(() =>
  props.selected ? progress.programSelection(props.selected.id) : null,
)
</script>

<template>
  <section v-if="fields.length" aria-labelledby="study-fields">
    <div class="section-title">
      <h2 id="study-fields">{{ t(studyPaths ? 'Study paths' : 'Subject areas') }}</h2>
      <RouterLink v-if="selected" to="/courses">
        {{ t(studyPaths ? 'All study paths' : 'All subject areas') }}
      </RouterLink>
    </div>
    <div id="program-tiles">
      <section
        v-for="group in groups"
        :key="group.id"
        class="subject-group"
        :aria-labelledby="'subjects-' + group.id"
      >
        <h3 :id="'subjects-' + group.id">{{ t(group.label) }}</h3>
        <div class="fields" :class="{ expanded }">
          <RouterLink
            v-for="field in group.fields"
            :key="field.id"
            :to="{ name: 'courses', query: selected === field ? {} : { field: field.id } }"
            :class="{ chosen: selected === field }"
            :aria-current="selected === field ? 'true' : undefined"
            :data-field="field.id"
          >
            <SubjectArt :subject="fieldArt(field)" />
            <span class="field-title"
              >{{ field.title
              }}<small aria-hidden="true">{{ t('{n} lessons', { n: count(field.id) }) }}</small></span
            >
          </RouterLink>
        </div>
      </section>
    </div>
    <button
      type="button"
      class="show-programs"
      aria-controls="program-tiles"
      :aria-expanded="expanded"
      @click="expanded = !expanded"
    >
      {{
        expanded
          ? t(studyPaths ? 'Show fewer study paths' : 'Show fewer subject areas')
          : t(studyPaths ? 'Show all {n} study paths' : 'Show all {n} subject areas', { n: fields.length })
      }}
      <svg
        aria-hidden="true"
        width="16"
        height="16"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
      >
        <path d="m3 6 5 5 5-5" />
      </svg>
    </button>
    <div
      v-if="selected && selection"
      class="program-selection"
      role="group"
      :aria-label="t(studyPathSelected ? 'Whole study path' : 'All courses in this subject area')"
    >
      <div>
        <strong v-if="!progress.hasExplicitSelection.value">{{
          t('All {total} courses included by default', { total: selection.total })
        }}</strong>
        <strong v-else>{{
          t('{selected} / {total} courses selected', {
            selected: selection.selected,
            total: selection.total,
          })
        }}</strong>
        <p class="muted">
          {{
            t(
              studyPathSelected
                ? 'Select every course in {title}, including all stages. Shared courses are selected once.'
                : 'Select every course in {title}. Shared courses are selected once.',
              { title: selected.title },
            )
          }}
        </p>
      </div>
      <button
        type="button"
        class="ui-button"
        :class="{ primary: !selection.all }"
        :aria-pressed="selection.all"
        @click="progress.toggleProgram(selected.id)"
      >
        {{
          !progress.hasExplicitSelection.value
            ? t(studyPathSelected ? 'Focus on this path' : 'Focus on this subject area')
            : selection.all
              ? t(studyPathSelected ? 'Remove the courses of this path' : 'Remove courses in this subject area')
              : t(studyPathSelected ? 'Add the whole path' : 'Add all courses in this subject area')
        }}
      </button>
    </div>
  </section>
</template>
<style scoped>
small {
  display: block;
  font-size: 11px;
  color: var(--color-text-soft);
  font-weight: 540;
  margin-top: 4px;
}
section[aria-labelledby="study-fields"] {
  container-type: inline-size;
}
.section-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 8px;
}
h2 {
  font-size: 21px;
}
.section-title a {
  font-size: 14px;
  font-weight: 650;
}
.muted {
  font-size: 14px;
}
.program-selection {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  padding: 14px;
  border: 1px solid var(--color-border);
  border-radius: 14px;
  background: var(--color-surface);
  margin-top: 12px;
}
.program-selection p {
  margin: 4px 0 0;
}
.subject-group h3 {
  font-size: 15px;
  margin: 0 0 8px;
}
.subject-group + .subject-group {
  margin-top: 16px;
  border-top: 1px solid var(--color-border);
  padding-top: 16px;
}
.fields {
  --columns: 4;
  --gap: 10px;
  display: flex;
  flex-wrap: wrap;
  gap: var(--gap);
}
.fields a {
  flex: 0 0 calc((100% + var(--gap)) / var(--columns) - var(--gap));
  min-width: 0;
  display: flex;
  gap: 10px;
  align-items: center;
  border-radius: 17px;
  background: white;
  border: 1px solid var(--color-border);
  padding: 8px;
  font-size: 14px;
  font-weight: 720;
  line-height: 1.26;
  text-decoration: none;
  color: var(--color-heading);
  min-height: 60px;
}
.field-title {
  min-inline-size: 0;
  hyphens: auto;
  overflow-wrap: break-word;
}
.fields a:hover {
  border-color: var(--color-accent);
}
.fields a.chosen {
  box-shadow: 0 0 0 1px var(--color-accent);
  border-color: var(--color-accent);
  background: #e2f5eb;
}
.fields svg {
  flex: none;
  width: 36px;
}
@container (min-width: 860px) {
  .fields {
    --columns: 4;
  }
  .fields a {
    gap: 8px;
    padding: 10px;
  }
}
.show-programs {
  display: none;
}
@container (max-width: 760px) {
  .fields:not(.expanded) {
    flex-wrap: nowrap;
    justify-content: flex-start;
    overflow-x: auto;
    margin: -6px;
    padding: 6px;
  }
  .fields:not(.expanded) a {
    flex-basis: min(226px, 80%);
  }
  .show-programs {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-height: 44px;
    width: 100%;
    padding: 0;
    background: transparent;
    border: 0;
    color: var(--color-accent-strong);
    font-weight: 700;
    cursor: pointer;
  }
  .show-programs[aria-expanded='true'] svg {
    transform: rotate(180deg);
  }
  .show-programs:hover {
    text-decoration: underline;
  }
  .fields {
    --columns: 3;
  }
}
@container (max-width: 560px) {
  .fields {
    --columns: 2;
    --gap: 8px;
  }
  .fields a {
    padding: 8px;
    min-height: 60px;
    font-size: 13px;
    gap: 7px;
    border-radius: 13px;
  }
  .fields svg {
    width: 32px;
  }
}
@container (max-width: 330px) {
  .fields a {
    font-size: 12px;
    padding: 5px;
    gap: 4px;
  }
  .fields svg {
    width: 25px;
  }
}
</style>
