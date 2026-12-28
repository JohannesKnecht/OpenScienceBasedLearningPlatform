<script setup lang="ts">
import { computed, nextTick, ref, useId } from 'vue'
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import type { CourseUnit, Lesson } from '../runtime/model'
import { goalOf } from '../lib/abilities'
import { practicePage } from '../lib/round'
import { nextInRow, playRoute, solvedRows } from '../lib/smallLessons'
import { useLearningWorkspace } from '../lib/workspace'
import StudyText from './StudyText.vue'
import SkillSymbol from './SkillSymbol.vue'
import { t } from '../lib/language'
import type { LessonPreview } from '../lib/remote'
const props = defineProps<{
  as?: 'article' | 'li'
  topic?: { courseId: string; row: Lesson | CourseUnit }
  remote?: {
    minutes: number
    flashcards: number
    placed: boolean
    reading?: RouteLocationRaw
    learn?: RouteLocationRaw
    practise?: RouteLocationRaw
    prerequisite?: RouteLocationRaw
  }
  remotePreview?: LessonPreview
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
  <component :is="as ?? 'article'" class="topic panel" :class="{ 'remote-topic': remote }" :id="'topic-' + lessonId">
    <button
      type="button"
      class="topic-title"
      :aria-expanded="expanded"
      :aria-controls="expanded ? bodyId : undefined"
      @click="$emit('toggle')"
    >
      <SkillSymbol :id="lessonId" :index="index" :field="field" :title="title" />
      <span :id="bodyId + '-title'" class="title-label"
        >{{ title
        }}<span v-if="solved && !skipped" class="solved" :aria-label="t('Solved')"> ✓</span></span
      >
      <small v-if="!remote && (skipped || badge !== '')">{{ skipped ? t('Taken as known') : badge }}</small>
      <svg
        class="chevron"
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
    <div v-if="remote" class="remote-details">
      <ul class="lesson-facts" role="list">
        <li>{{ t('{n} min', { n: remote.minutes }) }}</li>
        <li v-if="remotePreview?.questions">
          {{ remotePreview.questions === 1 ? t('{n} exercise', { n: 1 }) : t('{n} exercises', { n: remotePreview.questions }) }}
        </li>
        <li v-if="remote.flashcards">
          {{ remote.flashcards === 1 ? t('{n} flashcard', { n: 1 }) : t('{n} flashcards', { n: remote.flashcards }) }}
        </li>
        <li v-if="remote.placed" class="placement">{{ t('Taken as known') }}</li>
      </ul>
      <p v-if="!expanded && remotePreview?.goal" class="aim remote-aim">
        <span>{{ t('Learning objective') }}</span>
        <StudyText :text="remotePreview.goal" :lang="remotePreview.english ? 'en' : undefined" />
      </p>
      <div v-if="!expanded" class="topic-actions remote-actions">
        <RouterLink v-if="remote.reading" class="practise-topic" :to="remote.reading" :aria-describedby="bodyId + '-title'">
          {{ t('Read this') }}
        </RouterLink>
        <button v-else type="button" class="practise-topic" :aria-describedby="bodyId + '-title'" @click="read">
          {{ t('Read this') }}
        </button>
        <RouterLink v-if="remote.learn" class="learn-topic" :to="remote.learn" :aria-describedby="bodyId + '-title'">
          {{ t('Learn this') }}
        </RouterLink>
        <RouterLink v-if="remote.practise && remotePreview?.questions" class="practise-topic" :to="remote.practise" :aria-describedby="bodyId + '-title'">
          {{ t('Practise this') }}
        </RouterLink>
        <RouterLink v-if="remote.prerequisite" class="practise-topic" :to="remote.prerequisite" :aria-describedby="bodyId + '-title'">
          {{ t('Prerequisites') }}
        </RouterLink>
      </div>
    </div>
    <div v-else-if="preview" class="preview">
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
    <div v-if="expanded" ref="body" :id="bodyId" class="body" tabindex="-1" role="region" :aria-labelledby="bodyId + '-title'">
      <slot />
    </div>
  </component>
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
.topic-title[aria-expanded='true'] .chevron {
  transform: rotate(180deg);
}
.chevron { margin-inline-start: auto; }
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
.remote-topic {
  --symbol-size: 40px;
  --title-gap: 12px;
}
.remote-topic .topic-title {
  gap: var(--title-gap);
  min-height: 60px;
  padding-block: 12px 8px;
  line-height: 1.35;
  scroll-margin-block: 12px;
}
.remote-topic .topic-title :deep(.lesson-symbol) {
  width: var(--symbol-size);
  height: var(--symbol-size);
  padding: 8px;
  border-radius: 12px;
  background: #e7f2e8;
}
.remote-details {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 10px;
  padding: 0 var(--pad) 14px calc(var(--pad) + var(--symbol-size) + var(--title-gap));
}
.remote-topic .topic-title[aria-expanded='true'] + .remote-details {
  padding-top: 10px;
  padding-bottom: 0;
}
.lesson-facts {
  display: flex;
  flex-wrap: wrap;
  gap: 5px 7px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.lesson-facts li {
  padding: 2px 8px;
  border-radius: 7px;
  background: var(--color-surface-subtle);
  color: var(--color-text-soft);
  font-size: 12px;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
}
.lesson-facts .placement { color: var(--color-accent-strong); }
.remote-aim { max-width: 62ch; margin: 0; font-size: 14px; }
.remote-aim > :deep(.study-text) {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  overflow: hidden;
}
.remote-actions { max-width: none; flex-wrap: wrap; }
.remote-actions :is(a, button) { flex: 0 1 auto; padding-inline: 14px; }
.solved {
  color: var(--color-accent);
}
@media (min-width: 840px) {
  .topic-title[aria-expanded='false'] + .remote-details {
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    column-gap: 20px;
    padding-bottom: 20px;
  }
  .remote-actions {
    grid-column: 2;
    grid-row: 1 / span 2;
    justify-content: flex-end;
    max-width: 21rem;
  }
  .remote-actions :is(a, button) { padding-inline: 16px; }
}
@media (max-width: 660px) {
  .topic-title {
    gap: 7px;
    font-size: 14px;
  }
}
@media (max-width: 520px) {
  .remote-topic { --symbol-size: 36px; --title-gap: 9px; }
  .remote-details { padding-inline: var(--pad); }
  .remote-actions :is(a, button) { flex: 1 1 auto; padding-inline: 8px; font-size: 13px; }
}
</style>
