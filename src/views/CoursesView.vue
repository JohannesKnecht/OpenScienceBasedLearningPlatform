<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import AiNote from '../components/AiNote.vue'
import ProgramCourses from '../components/ProgramCourses.vue'
import FieldPicker from '../components/FieldPicker.vue'
import { useLearningWorkspace } from '../lib/workspace'
import { t } from '../lib/language'

const { catalog, progress } = useLearningWorkspace()
const route = useRoute()
const fields = catalog.allTracks.filter((track) => track.tags.includes('first-semester'))
const field = computed(() => {
  const requested = route.query.field
  const selected = typeof requested === 'string' ? catalog.getTrack(requested) : undefined
  return selected?.tags.includes('first-semester') ? selected : undefined
})
const { targetLessonIds, selectedModules, clearTargetLessons, selectedPaths, toggleSelection } =
  progress
</script>

<template>
  <div class="catalog">
    <header>
      <div class="catalog-heading">
        <h1 class="page-title">{{ t('Courses') }}</h1>
        <button
          v-if="targetLessonIds.length || selectedModules.length"
          class="ui-button"
          @click="clearTargetLessons"
        >
          {{ t('Clear selection') }}
        </button>
      </div>

      <p v-if="route.query.locked === 'unpublished' || route.query.locked === '1'" role="alert">
        {{ route.query.locked === 'unpublished'
          ? t('This lesson is not available yet. Only its title is shown.')
          : t('This lesson is unavailable. Choose another lesson.') }}
      </p>
      <div v-if="catalog.allCourses.length || catalog.curriculum.degreeModules?.length" class="plan">
        <p class="muted" :class="{ chosen: selectedPaths.length || selectedModules.length }">
          {{ t('What do you want to learn? Add a course, then press “Start learning”.') }}
        </p>
        <div
          v-if="selectedPaths.length || selectedModules.length"
          class="active-courses"
          :aria-label="t('In your study plan')"
        >
          <button
            type="button"
            v-for="group in selectedPaths"
            :key="group.courseId"
            :aria-label="
              t('Remove from plan, {title}', {
                title: catalog.getCourse(group.courseId)?.title ?? '',
              })
            "
            @click="toggleSelection(group.targets)"
          >
            {{ catalog.getCourse(group.courseId)?.title }} <span aria-hidden="true">×</span>
          </button>
          <button
            type="button"
            v-for="unit in selectedModules"
            :key="unit.id"
            :aria-label="t('Remove from plan, {title}', { title: unit.title })"
            @click="progress.toggleModule(unit.id)"
          >
            {{ unit.title }} <span aria-hidden="true">×</span>
          </button>
        </div>
      </div>
      <AiNote v-if="catalog.allCourses.length" />
    </header>
    <ProgramCourses :field-id="field?.id">
      <FieldPicker :fields="fields" :selected="field" />
    </ProgramCourses>
  </div>
</template>

<style scoped>
.plan {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  min-height: 47px;
  margin-top: 6px;
}
.plan > * {
  grid-area: 1 / 1;
}
.plan .chosen {
  visibility: hidden;
}
.active-courses {
  display: flex;
  overflow-x: auto;
  max-width: 100%;
  min-width: 0;
  width: 100%;
  padding: 3px 0;
  gap: 6px;
}
.active-courses button {
  flex: 0 0 auto;
  cursor: pointer;
  background: #e4f5ea;
  border: 1px solid #cce4d5;
  color: #165442;
  border-radius: 1rem;
  font-size: 13px;
  font-weight: 650;
  min-height: 40px;
  padding: 5px 12px;
  display: inline-flex;
  align-items: center;
  gap: 10px;
}
.active-courses span {
  font-size: 18px;
}

.catalog {
  max-width: 56rem;
  margin: auto;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  min-width: 0;
  gap: 12px;
}
.catalog-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  min-height: 44px;
}
.catalog-heading h1 {
  margin: 0;
}
.muted {
  margin: 0;
  font-size: 14px;
}
</style>
