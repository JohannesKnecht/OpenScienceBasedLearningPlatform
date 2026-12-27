<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import type { CourseUnit } from '../runtime/model'
import { intoSight } from '../lib/intoSight'
import { t } from '../lib/language'
import { marks, shuffled } from '../lib/screens'
import LessonScreen from './LessonScreen.vue'
import StudyText from './StudyText.vue'

const props = defineProps<{
  courseId: string
  unit: CourseUnit

  start?: number
}>()
const emit = defineEmits<{ solved: [count: number] }>()

const screens = computed(() => props.unit.screens ?? [])
const marked = computed(() => marks(screens.value, props.unit.words))

const start = Math.min(props.start ?? 0, screens.value.length)
const solved = ref(start)
const open = ref(Math.min(screens.value.length, start + 1))
const list = ref<HTMLElement>()
const done = computed(() => solved.value >= screens.value.length)

async function next(index: number) {
  if (index !== solved.value) return
  solved.value++
  open.value = Math.min(screens.value.length, solved.value + 1)
  emit('solved', solved.value)
  await go()
}

onMounted(() => {
  if (!start) return
  const back = () => requestAnimationFrame(() => solved.value === start && void go('instant'))
  back()

  void document.fonts?.ready.then(back)
})
async function go(behavior?: ScrollBehavior) {
  await nextTick()
  const steps = list.value?.querySelectorAll<HTMLElement>(':scope > li, :scope > .keep')
  const target = steps?.[solved.value]
  target?.focus({ preventScroll: true })
  intoSight(target, 'start', behavior)
}
</script>

<template>
  <ol ref="list">
    <li v-for="(screen, i) in screens.slice(0, open)" :key="i" tabindex="-1">
      <LessonScreen
        :screen="screen"
        :words="unit.words"
        :marks="marked[i]!"
        :mix="shuffled(courseId + ':' + unit.id + ':' + i, screen)"
        :current="i === solved"
        :solved="i < start"
        @next="next(i)"
      />
    </li>
    <li v-if="done" class="keep" tabindex="-1">
      <h3 class="eyebrow">{{ t('Keep this') }}</h3>
      <p><StudyText :text="unit.lesson" /></p>
    </li>
  </ol>
</template>

<style scoped>
ol {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 22px;
  padding: 0;
  margin: 0;
  list-style: none;
}
li {
  scroll-margin-top: 72px;
  outline: none;
}
li + li {
  padding-top: 22px;
  border-top: 1px solid var(--color-border);
}
.keep {
  padding: 16px !important;
  border: 0 !important;
  border-radius: 16px;
  background: #fdf3dc;
  color: #4d3b12;
  font-size: 17px;
}
.keep h3 {
  margin-bottom: 4px;
  color: #8a6414;
}
</style>
