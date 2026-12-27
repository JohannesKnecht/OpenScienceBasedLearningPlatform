<script setup lang="ts">
import { computed, nextTick, ref, useId } from 'vue'
import { RouterLink } from 'vue-router'
import type { CourseUnit, Lesson } from '../runtime/model'
import { goalOf } from '../lib/abilities'
import { practicePage } from '../lib/round'
import { nextInRow, playRoute, solvedRows } from '../lib/smallLessons'
import { useLearningWorkspace } from '../lib/workspace'
import StudyText from './StudyText.vue'
import SkillSymbol from './SkillSymbol.vue'
import { t } from '../lib/language'
const props = defineProps<{
  topic?: { courseId: string; row: Lesson | CourseUnit }
  lessonId: string
  title: string
  index?: number
  field?: string
  badge: string | number
  expanded: boolean
  solved?: boolean

  skipped?: boolean
}>()
const emit = defineEmits<{ toggle: [] }>()
const { progress } = useLearningWorkspace()
const bodyId = useId()
const body = ref<HTMLElement>()

const preview = computed(() => {
  if (!props.topic) return undefined
  const { courseId, row } = props.topic
  const key = courseId + ':' + row.id
  const question = 'cards' in row && row.cards[0]?.[0]
  const next = row.size && nextInRow(row, solvedRows(progress.progressState.solvedUnits).get(key))
  return {
    ...(goalOf(row) ?? { label: t('Example question'), text: question }),
    learn: next ? playRoute(courseId + ':' + next.id) : undefined,
    practise: { ...practicePage(key), query: { from: 'course' } },
  }
})

async function read() {
  if (!props.expanded) emit('toggle')
  await nextTick()
  body.value?.focus({ preventScroll: true })
  body.value?.scrollIntoView?.({ block: 'start' })
}
</script>
<template>
  <article class="topic panel" :id="'topic-' + lessonId">
    <button
      type="button"
      class="topic-title"
      :aria-expanded="expanded"
      :aria-controls="expanded ? bodyId : undefined"
      @click="$emit('toggle')"
    >
      <SkillSymbol :id="lessonId" :index="index" :field="field" :title="title" />
      <span :id="bodyId + '-title'"
        >{{ title
        }}<span v-if="solved && !skipped" class="solved" :aria-label="t('Solved')"> ✓</span></span
      >
      <small>{{ skipped ? t('Taken as known') : badge }}</small>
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
    <div v-if="preview" class="preview">
      <p v-if="preview.text" class="aim">
        <span>{{ preview.label }}</span>
        <StudyText :text="preview.text" />
      </p>
      <div class="topic-actions">
        <RouterLink
          v-if="preview.learn"
          class="learn-topic"
          :aria-describedby="bodyId + '-title'"
          :to="preview.learn"
          >{{ t('Learn this') }}</RouterLink
        >

        <button
          v-else
          type="button"
          class="learn-topic"
          :aria-describedby="bodyId + '-title'"
          @click="read"
        >
          {{ t('Read this') }}
        </button>
        <RouterLink
          class="practise-topic"
          :aria-describedby="bodyId + '-title'"
          :to="preview.practise"
          >{{ t('Practise this') }}</RouterLink
        >
      </div>
    </div>
    <div v-if="expanded" ref="body" :id="bodyId" class="body" tabindex="-1"><slot /></div>
  </article>
</template>
<style scoped>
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
.topic {
  --pad: clamp(14px, 3vw, 26px);
  min-width: 0;
  overflow-wrap: anywhere;
}
.topic-title {
  line-height: 1.45;
}
.preview {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px 20px;
  padding: 8px var(--pad) var(--pad);
}
.aim {
  flex: 1 1 21rem;
  min-width: 0;
  margin: 0;
  color: var(--color-text-soft);
  font-size: 15px;
  line-height: 1.55;
}
.aim > span:first-child {
  display: block;
  margin-bottom: 3px;
  color: var(--color-accent);
  font-weight: 750;
  font-size: 12px;
}
.topic-actions {
  display: flex;
  flex: 1 1 12rem;
  gap: 8px;
  max-width: 22rem;
}
.learn-topic,
.practise-topic {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  min-width: 0;
  padding: 5px 8px;
  text-align: center;
  border: 1px solid #b6d6c6;
  border-radius: 12px;
  background: var(--color-background);
  color: var(--color-accent);
  cursor: pointer;
  font-size: 14px;
  font-weight: 750;
  line-height: 1.35;
  text-decoration: none;
}
.learn-topic {
  background: #e4f4e7;
  border-color: #e4f4e7;
  color: var(--color-heading);
}
.topic-actions :is(a, button):hover {
  background: #ceefcf;
  color: var(--color-heading);
  border-color: #88b99d;
}
.body {
  padding: var(--pad);
  scroll-margin-top: 16px;
}
.solved {
  color: var(--color-accent);
}
@media (max-width: 660px) {
  .topic-title {
    gap: 7px;
    font-size: 14px;
  }
}
</style>
