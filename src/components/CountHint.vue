<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { t } from '../lib/language'
import { useLearningWorkspace } from '../lib/workspace'

const props = defineProps<{ course: string }>()
const { catalog, progress } = useLearningWorkspace()
const hint = ref<HTMLElement>()
const lessons = computed(() => catalog.getOrderedCourseLessons(props.course).map((row) => row.id))
const isPlanned = computed(() =>
  lessons.value.length
    ? lessons.value.every(progress.isTargetLesson)
    : !!progress.progressState.selectedModules?.includes(props.course),
)

async function add() {
  if (lessons.value.length) progress.toggleSelection(lessons.value)
  else progress.toggleModule(props.course)
  await nextTick()
  hint.value?.focus({ preventScroll: true })
}
</script>

<template>
  <div ref="hint" class="count-hint" tabindex="-1">
    <template v-if="isPlanned">
      <p>
        {{
          t(
            'This course is in your study plan. You learn it with the big button on the start page. What it builds on or another course can come first.',
          )
        }}
      </p>
      <RouterLink to="/learn">{{ t('Go to the start page') }}</RouterLink>
    </template>
    <template v-else>
      <p>
        <slot />
        {{
          t('A lesson counts as solved when you learn it with the big button on the start page.')
        }}
      </p>
      <button type="button" @click="add">{{ t('Add this course to my study plan') }}</button>
    </template>
  </div>
</template>

<style scoped>
.count-hint {
  color: var(--color-text-soft);
  font-size: 14px;
  line-height: 1.55;
  outline: none;
}
p {
  margin: 0;
}
a,
button {
  display: block;
  width: fit-content;
  padding: 10px 0;
  border: none;
  background: none;
  color: var(--color-accent);
  font: inherit;
  font-weight: 700;
  text-align: left;
  text-decoration: underline;
  cursor: pointer;
}
</style>
