<script setup lang="ts">
import { computed, ref } from 'vue'
import { useLearningWorkspace } from '../lib/workspace'
import type { Track } from '../content/model'
import { t } from '../lib/language'
import SubjectArt, { fieldArt } from './SubjectArt.vue'

const { catalog, progress } = useLearningWorkspace()
const props = defineProps<{ fields: Track[]; selected?: Track }>()
const expanded = ref(false)
// On a phone the chosen program would otherwise be off the right edge after navigation.
const programs = computed(() =>
  props.selected
    ? [props.selected, ...props.fields.filter((item) => item !== props.selected)]
    : props.fields,
)
/** All lessons of a program, the small ones included. */
const count = (id: string) =>
  [
    ...(catalog.curriculum.degreeModules ?? [])
      .filter((course) => course.fieldId === id)
      .flatMap((course) => course.units ?? []),
    ...catalog.getTrackCourses(id).flatMap((course) => catalog.getOrderedCourseLessons(course.id)),
  ].reduce((n, row) => n + (row.size ?? 1), 0)
const selection = computed(() =>
  props.selected ? progress.programSelection(props.selected.id) : null,
)
</script>

<template>
  <section v-if="fields.length" aria-labelledby="study-fields">
    <div class="section-title">
      <h2 id="study-fields">{{ t('Study programs') }}</h2>
      <RouterLink v-if="selected" to="/courses">{{ t('All programs') }}</RouterLink>
    </div>
    <div id="program-tiles" class="fields" :class="{ expanded }">
      <RouterLink
        v-for="field in programs"
        :key="field.id"
        :to="{ name: 'courses', query: selected === field ? {} : { field: field.id } }"
        :class="{ chosen: selected === field }"
        :aria-current="selected === field ? 'true' : undefined"
        :data-field="field.id"
      >
        <SubjectArt :subject="fieldArt(field)" />
        <span
          >{{ field.title
          }}<small aria-hidden="true">{{ t('{n} lessons', { n: count(field.id) }) }}</small></span
        >
      </RouterLink>
    </div>
    <button
      type="button"
      class="show-programs"
      aria-controls="program-tiles"
      :aria-expanded="expanded"
      @click="expanded = !expanded"
    >
      {{ expanded ? t('Show fewer programs') : t('Show all {n} programs', { n: fields.length }) }}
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
      :aria-label="t('Entire study program')"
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
              'Select every course in {title}, including all stages. Shared courses are selected once.',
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
            ? t('Focus this program')
            : selection.all
              ? t('Remove program courses')
              : t('Add entire program')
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
section {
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
.fields {
  --columns: 4;
  --gap: 10px;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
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
  hyphens: auto;
  overflow-wrap: anywhere;
  text-wrap: balance;
  min-height: 60px;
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
    --columns: 5;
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
    flex-basis: min(174px, 72%);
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
