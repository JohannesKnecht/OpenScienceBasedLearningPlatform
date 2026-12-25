<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import type { SmallSteps } from '../content/model'
import { t } from '../lib/language'
import { playRoute, solvedRows } from '../lib/smallLessons'
import { useLearningWorkspace } from '../lib/workspace'
import StudyText from './StudyText.vue'

/** The small lessons of a topic. The last one puts them together. */
const props = defineProps<{
  courseId: string
  row: SmallSteps & { id: string; title: string }
}>()
const { progress } = useLearningWorkspace()
const items = computed(() => {
  const key = props.courseId + ':' + props.row.id
  const record = solvedRows(progress.progressState.solvedUnits).get(key)
  const all = progress.isUnitSolved(key)
  return [...(props.row.steps ?? []), props.row].map((item) => ({
    id: item.id,
    title: item.title,
    last: item === props.row,
    key: props.courseId + ':' + item.id,
    solved: all || !!record?.steps.has(item.id),
  }))
})
const next = computed(() => items.value.find((item) => !item.solved)?.id)
</script>

<template>
  <ol class="steps">
    <li v-for="item in items" :key="item.id">
      <RouterLink
        :to="playRoute(item.key)"
        :class="{ solved: item.solved, next: item.id === next }"
      >
        <span class="mark" aria-hidden="true">{{ item.solved ? '✓' : '' }}</span>
        <span class="name">
          <small v-if="item.last && items.length > 1">{{ t('Put it together') }}</small>
          <StudyText :text="item.title" />
          <span v-if="item.solved" class="visually-hidden">{{ t('Solved') }}</span>
        </span>
        <span v-if="item.id === next" class="go">{{ t('Start') }}</span>
      </RouterLink>
    </li>
  </ol>
</template>

<style scoped>
.steps {
  display: grid;
  gap: 4px;
  margin: 0;
  padding: 0;
  list-style: none;
}
a {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 48px;
  padding: 7px 10px;
  border-radius: 12px;
  color: var(--color-heading);
  font-weight: 600;
  line-height: 1.4;
  text-decoration: none;
}
a:hover,
a.next {
  background: #e6f5eb;
}
.mark {
  flex: none;
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border: 2px solid var(--color-border);
  border-radius: 50%;
  color: white;
  font-size: 13px;
}
.next .mark {
  border-color: var(--color-accent);
}
.solved .mark {
  border-color: #2f8f63;
  background: #2f8f63;
}
.name {
  flex: 1;
  min-width: 0;
}
small {
  display: block;
  color: var(--color-text-muted);
  font-size: 12px;
  font-weight: 650;
}
.go {
  flex: none;
  padding: 5px 13px;
  border-radius: 99px;
  background: var(--color-accent);
  color: white;
  font-size: 13px;
}
.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
</style>
