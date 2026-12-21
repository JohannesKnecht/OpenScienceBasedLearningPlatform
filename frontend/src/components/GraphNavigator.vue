<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import type { graphLayout } from '../lib/graphLayout'

const props = defineProps<{
  viewport: HTMLElement
  graph: ReturnType<typeof graphLayout>
  selectedId: string
  path: Set<string>
  statuses: Record<string, string>
  scale: number
}>()

// Rotate the same layout onto a horizontal strip. The window represents the
// visible rows, even after zooming, reflowing or moving into the large dialog.
const position = ref(0)
const extent = ref(1)
const preview = ref<number>()
const dragging = ref(false)
const center = computed(() => position.value + extent.value / 2)
const nearest = computed(() => {
  const y = (preview.value ?? center.value) * props.graph.height
  const headings = props.graph.headings
  return (
    headings
      .slice()
      .reverse()
      .find((h) => h.y <= y) ?? headings[0]
  )
})
function update() {
  const { scrollHeight, scrollTop, clientHeight } = props.viewport
  if (!scrollHeight) return
  extent.value = clientHeight / scrollHeight
  position.value = Math.max(0, Math.min(1 - extent.value, scrollTop / scrollHeight))
}
function scrub(e: PointerEvent) {
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
  preview.value = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
  if (dragging.value)
    props.viewport.scrollTo({
      top: (preview.value - extent.value / 2) * props.viewport.scrollHeight,
    })
}
function start(e: PointerEvent) {
  if (e.button !== 0) return
  dragging.value = true
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  scrub(e)
}
function release() {
  dragging.value = false
  preview.value = undefined
}
function keyboard(e: KeyboardEvent) {
  const el = props.viewport
  if (e.key === 'Home') el.scrollTop = 0
  else if (e.key === 'End') el.scrollTop = el.scrollHeight
  else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) el.scrollTop -= el.clientHeight * 0.8
  else if (['ArrowRight', 'ArrowDown', 'PageDown'].includes(e.key))
    el.scrollTop += el.clientHeight * 0.8
  else return
  e.preventDefault()
}
defineExpose({ update })
watch([() => props.graph.height, () => props.scale], update, { flush: 'post' })
onMounted(() => {
  update()
  props.viewport.addEventListener('scroll', update, { passive: true })
})
onUnmounted(() => {
  props.viewport.removeEventListener('scroll', update)
})
</script>
<template>
  <div class="navigator" v-show="extent < 1">
    <div
      class="strip"
      role="slider"
      aria-label="Scroll through the lesson map"
      tabindex="0"
      :aria-valuenow="Math.round((position * 100) / (1 - extent || 1))"
      :aria-valuetext="nearest?.title"
      @keydown="keyboard"
      @pointerdown="start"
      @pointermove="scrub"
      @pointerup="release"
      @pointercancel="release"
      @pointerleave="!dragging && release()"
      @lostpointercapture="release"
    >
      <svg width="100%" height="32" aria-hidden="true">
        <line
          v-for="h in graph.headings.slice(1)"
          :key="h.y"
          :x1="(h.y / graph.height) * 100 + '%'"
          :x2="(h.y / graph.height) * 100 + '%'"
          y1="5"
          y2="27"
          stroke="#dbe6dd"
        />
        <circle
          v-for="n in graph.layout"
          :key="n.lessonId"
          :cx="(n.y / graph.height) * 100 + '%'"
          :cy="n.x * 0.27 + 2.5"
          :r="n.lessonId === selectedId ? 3.8 : 1.65"
          :class="{
            mastered: statuses[n.lessonId] === 'mastered',
            included: path.has(n.lessonId),
            selected: n.lessonId === selectedId,
          }"
        />
      </svg>
      <span
        class="window"
        :style="{ left: position * 100 + '%', width: extent * 100 + '%' }"
      ></span>
      <span v-if="preview != null && nearest" class="location">{{ nearest.title }}</span>
    </div>
  </div>
</template>
<style scoped>
.navigator {
  padding: 0 15px;
  background: #fbfcfa;
  border-bottom: 1px solid #edf2eb;
}
.strip {
  position: relative;
  cursor: ew-resize;
  display: grid;
  align-items: center;
  height: 40px;
  touch-action: none;
  user-select: none;
}
.strip svg {
  overflow: visible;
  fill: #a6bbb0;
}
.included {
  fill: #408c72;
}
.mastered {
  fill: #0d5845;
}
.selected {
  fill: #efa441;
  stroke: #68421e;
  stroke-width: 1;
}
.window {
  position: absolute;
  height: 30px;
  background: #33986d12;
  outline: 1.5px solid #388266;
  border-radius: 5px;
}
.location {
  position: absolute;
  pointer-events: none;
  z-index: 2;
  bottom: 100%;
  width: max-content;
  max-width: 90%;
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
