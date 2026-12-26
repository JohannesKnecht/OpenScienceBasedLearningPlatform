<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { graphLayout } from '../lib/graphLayout'
import { t } from '../lib/language'

const props = defineProps<{
  viewport: HTMLElement
  graph: ReturnType<typeof graphLayout>
  selectedId: string
  path: Set<string>
  statuses: Record<string, string>
  scale: number
}>()

// Keep points and viewport in the same orientation as the map. All coordinates
// below are fractions of the scrollable stage, independent of display zoom.
type Point = { x: number; y: number }
const frame = ref({ x: 0, y: 0, width: 1, height: 1 })
const preview = ref<Point>()
const pointer = ref<number>()
const clamp = (n: number, max = 1) => Math.min(max, Math.max(0, n))
const percent = (n: number) => n * 100 + '%'
const lanes = computed(() => props.graph.lanes.length)
const canStep = computed(() => lanes.value > 1 && frame.value.width < 1)
const dividers = computed(() =>
  props.graph.headings.filter((h, i, all) => all.findIndex((other) => other.x === h.x) !== i),
)
// The selected point stays visible even when the map is hundreds of rows tall.
const points = computed(() => {
  const others = props.graph.layout.filter((n) => n.lessonId !== props.selectedId)
  const selected = props.graph.layout.find((n) => n.lessonId === props.selectedId)
  if (selected) others.push(selected)
  return others
})
const centre = computed(() => {
  const { x, y, width, height } = frame.value
  return { x: x + width / 2, y: y + height / 2 }
})
const progress = computed(() => {
  const { x, y, width, height } = frame.value
  return {
    x: Math.round((100 * x) / (1 - width || 1)),
    y: Math.round((100 * y) / (1 - height || 1)),
  }
})
const laneAt = (x: number) => Math.min(lanes.value - 1, Math.floor(x * lanes.value))
function headingAt({ x, y }: Point) {
  const index = laneAt(x)
  let title = props.graph.lanes[index]?.title
  for (const heading of props.graph.headings) {
    if (laneAt(heading.x / 100) !== index) continue
    if (heading.y > y * props.graph.height) break
    title = heading.title
  }
  return title ?? props.graph.headings[0]?.title
}

function update() {
  const { scrollLeft, scrollTop, scrollWidth, scrollHeight, clientWidth, clientHeight } =
    props.viewport
  if (!scrollWidth || !scrollHeight) return
  const width = clamp(clientWidth / scrollWidth)
  const height = clamp(clientHeight / scrollHeight)
  frame.value = {
    x: clamp(scrollLeft / scrollWidth, 1 - width),
    y: clamp(scrollTop / scrollHeight, 1 - height),
    width,
    height,
  }
}
defineExpose({ update })
watch(
  () => props.viewport,
  (el, _, onCleanup) => {
    update()
    el.addEventListener('scroll', update, { passive: true })
    onCleanup(() => el.removeEventListener('scroll', update))
  },
  { immediate: true },
)
watch([() => props.graph, () => props.scale], update, { flush: 'post' })

function centreOn({ x, y }: Point) {
  const el = props.viewport
  el.scrollLeft = x * el.scrollWidth - el.clientWidth / 2
  el.scrollTop = y * el.scrollHeight - el.clientHeight / 2
  update()
}
function step(direction: number) {
  const lane = laneAt(centre.value.x) + direction
  centreOn({ x: (lane + 0.5) / lanes.value, y: 0 })
}
function scrub(e: PointerEvent) {
  if (pointer.value !== undefined && pointer.value !== e.pointerId) return
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
  const point = {
    x: clamp((e.clientX - rect.left) / rect.width),
    y: clamp((e.clientY - rect.top) / rect.height),
  }
  preview.value = point
  if (pointer.value !== undefined) centreOn(point)
}
function start(e: PointerEvent) {
  if (e.button !== 0 || pointer.value !== undefined) return
  pointer.value = e.pointerId
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  scrub(e)
}
function release(e: PointerEvent) {
  if (e.pointerId !== pointer.value) return
  pointer.value = undefined
  preview.value = undefined
}
function keyboard(e: KeyboardEvent) {
  if (e.ctrlKey || e.metaKey || e.altKey) return
  const { x, y } = centre.value
  const { width, height } = frame.value
  if (e.key === 'Home') centreOn({ x: 0, y: 0 })
  else if (e.key === 'End') centreOn({ x: 1, y: 1 })
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
    centreOn({ x: x + (e.key === 'ArrowLeft' ? -1 : 1) * width * 0.8, y })
  else if (e.key === 'ArrowUp' || e.key === 'PageUp') centreOn({ x, y: y - height * 0.8 })
  else if (e.key === 'ArrowDown' || e.key === 'PageDown') centreOn({ x, y: y + height * 0.8 })
  else return
  preview.value = undefined
  e.preventDefault()
}
</script>
<template>
  <div v-show="frame.width < 1 || frame.height < 1" class="navigator">
    <button
      v-if="canStep"
      type="button"
      :aria-label="t('Previous discipline')"
      :disabled="frame.x <= 0"
      @click="step(-1)"
    >
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
        <path d="M11 4 6 9l5 5" />
      </svg>
    </button>
    <div
      class="strip"
      role="slider"
      :aria-label="t('Scroll through the lesson map')"
      tabindex="0"
      :aria-orientation="frame.width < 1 ? 'horizontal' : 'vertical'"
      :aria-valuenow="frame.width < 1 ? progress.x : progress.y"
      :aria-valuetext="
        [headingAt(centre), t('{x}% across', { x: progress.x }), t('{y}% down', { y: progress.y })]
          .filter(Boolean)
          .join(', ')
      "
      @keydown="keyboard"
      @pointerdown="start"
      @pointermove="scrub"
      @pointerup="release"
      @pointercancel="release"
      @pointerleave="pointer === undefined && (preview = undefined)"
      @lostpointercapture="release"
    >
      <svg width="100%" height="100%" aria-hidden="true">
        <line
          v-for="i in Math.max(0, lanes - 1)"
          :key="i"
          :x1="percent(i / lanes)"
          :x2="percent(i / lanes)"
          y1="0"
          y2="100%"
        />
        <line
          v-for="h in dividers"
          :key="h.title"
          :x1="percent(h.x / 100 - 0.5 / (lanes || 1))"
          :x2="percent(h.x / 100 + 0.5 / (lanes || 1))"
          :y1="percent(h.y / graph.height)"
          :y2="percent(h.y / graph.height)"
        />
        <circle
          v-for="n in points"
          :key="n.lessonId"
          :cx="n.x + '%'"
          :cy="percent(n.y / graph.height)"
          :r="n.lessonId === selectedId ? 3.2 : path.has(n.lessonId) ? 1.8 : 1.3"
          :class="[
            statuses[n.lessonId],
            { included: path.has(n.lessonId), selected: n.lessonId === selectedId },
          ]"
        />
      </svg>
      <span
        class="window"
        :style="{
          left: percent(frame.x),
          top: percent(frame.y),
          width: percent(frame.width),
          height: percent(frame.height),
        }"
      ></span>
      <span v-if="preview && headingAt(preview)" class="location">{{ headingAt(preview) }}</span>
    </div>
    <button
      v-if="canStep"
      type="button"
      :aria-label="t('Next discipline')"
      :disabled="frame.x + frame.width >= 1"
      @click="step(1)"
    >
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
        <path d="m7 4 5 5-5 5" />
      </svg>
    </button>
  </div>
</template>
<style scoped>
.navigator {
  display: flex;
  align-items: center;
  min-width: 0;
  gap: 6px;
  padding: 4px 10px;
  background: #fbfcfa;
  border-bottom: 1px solid #e6ede8;
}
/* A phone held sideways has hardly enough room for the map itself. */
@media (max-height: 540px) {
  .navigator {
    display: none;
  }
}
button {
  display: grid;
  place-items: center;
  width: 40px;
  height: 44px;
  background: transparent;
  border: none;
  border-radius: 12px;
  color: #295e4d;
  stroke: currentColor;
  fill: none;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
button:hover:not(:disabled) {
  background: #e6f1ea;
}
button:disabled {
  opacity: 0.32;
}
.strip {
  flex: 1;
  min-width: 0;
  height: 44px;
  position: relative;
  cursor: crosshair;
  touch-action: none;
  user-select: none;
  background: #f0f5f1;
  border-radius: 7px;
}
.strip:active {
  cursor: grabbing;
}
.strip svg {
  display: block;
  overflow: visible;
  fill: #a7bdb2;
}
line {
  stroke: #dae6df;
}
.ready {
  fill: #619781;
}
.learning {
  fill: #b77529;
}
.included {
  fill: #2b836b;
}
.mastered {
  fill: #155745;
}
.selected {
  fill: #ffc462;
  stroke: #6a4316;
  stroke-width: 1.25;
}
.window {
  position: absolute;
  background: #33986d14;
  outline: 1.5px solid #297054;
  border-radius: 4px;
  pointer-events: none;
}
.location {
  position: absolute;
  pointer-events: none;
  z-index: 2;
  bottom: calc(100% + 6px);
  width: max-content;
  max-width: 100%;
  background: #133b32;
  color: white;
  font-size: 12px;
  font-weight: 650;
  padding: 6px 12px;
  border-radius: 10px;
  transform: translateX(-50%);
  left: 50%;
}
</style>
