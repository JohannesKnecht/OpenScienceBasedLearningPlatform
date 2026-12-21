<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import type { LessonGraphEdge, LessonGraphNode } from '../content/catalog'
import {
  FIT,
  MAX_ZOOM,
  keepOnScreen,
  zoomBetween,
  type Point,
  type View,
} from '../lib/graphViewport'

type Status = 'locked' | 'ready' | 'learning' | 'mastered'
const props = defineProps<{
  nodes: LessonGraphNode[]
  edges: LessonGraphEdge[]
  statuses: Record<string, Status>
  selectedId: string
  pathIds: string[]
  targetIds: string[]
  focusIds: string[] | null
}>()
const emit = defineEmits<{ select: [id: string] }>()

const columns = ref(4)
const spacing = computed(() => 100 / columns.value)
const rows = computed(() => {
  const levels = new Map<number, LessonGraphNode[]>()
  for (const n of props.nodes) {
    const row = levels.get(n.level) ?? []
    row.push(n)
    levels.set(n.level, row)
  }
  const lines: LessonGraphNode[][] = []
  const parentX = new Map<string, number>()
  for (const [, group] of [...levels.entries()].sort(([a], [b]) => a - b)) {
    const centre = (n: LessonGraphNode) => {
      const known = n.prerequisiteLessonIds.flatMap((id) =>
        parentX.has(id) ? [parentX.get(id)!] : [],
      )
      return known.length ? known.reduce((a, b) => a + b, 0) / known.length : 50
    }
    const ordered = group.slice().sort((a, b) => centre(a) - centre(b) || a.order - b.order)
    const rowCount = Math.ceil(ordered.length / columns.value)
    const perRow = Math.ceil(ordered.length / rowCount)
    for (let from = 0; from < ordered.length; from += perRow) {
      const row = ordered.slice(from, from + perRow)
      row.forEach((n, i) =>
        parentX.set(n.lessonId, 50 + (i - (row.length - 1) / 2) * spacing.value),
      )
      lines.push(row)
    }
  }
  return lines
})
const height = computed(() => Math.max(1, rows.value.length) * 100)
const layout = computed(() =>
  rows.value.flatMap((row, i) =>
    row.map((node, column) => ({
      ...node,
      x: 50 + (column - (row.length - 1) / 2) * spacing.value,
      y: i * 100 + 50,
    })),
  ),
)
const positions = computed(() => new Map(layout.value.map((node) => [node.lessonId, node])))
const path = computed(() => new Set(props.pathIds))
const focus = computed(() => (props.focusIds ? new Set(props.focusIds) : null))
const edges = computed(() =>
  props.edges.flatMap((edge) => {
    const from = positions.value.get(edge.fromLessonId),
      to = positions.value.get(edge.toLessonId)
    if (!from || !to) return []
    const middle = (from.y + to.y) / 2
    return [
      {
        id: edge.id,
        d: `M ${from.x * 10} ${from.y} C ${from.x * 10} ${middle}, ${to.x * 10} ${middle}, ${to.x * 10} ${to.y}`,
        highlighted: path.value.has(from.lessonId) && path.value.has(to.lessonId),
        context:
          !!focus.value && (!focus.value.has(from.lessonId) || !focus.value.has(to.lessonId)),
      },
    ]
  }),
)
const labels: Record<Status, string> = {
  locked: 'Locked',
  ready: 'Ready',
  learning: 'In progress',
  mastered: 'Mastered',
}

const viewport = ref<HTMLElement>()
const view = ref<View>({ ...FIT })
type Gesture = { scroll: number; start: View; origin: Point; distance: number } | null
let pinch: Gesture = null
let drag: { scroll: number; origin: Point; start: View; active: boolean } | null = null
let suppressUntil = 0

function frame(): DOMRect | undefined {
  return viewport.value?.getBoundingClientRect()
}
function point(x: number, y: number, box: DOMRect): Point {
  return { x: x - box.left, y: y - box.top }
}
function pair(touches: TouchList, box: DOMRect) {
  const a = touches[0],
    b = touches[1]
  if (!a || !b) return undefined
  return {
    origin: point((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2, box),
    distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
  }
}
// The browser scrolls the tall graph. Anchor the same content under the
// fingers as its transformed height changes, including when zooming out.
function applyZoom(
  start: View,
  scale: number,
  from: Point,
  to: Point,
  box: DOMRect,
  scroll: number,
) {
  const next = zoomBetween(start, scale, from, to, box)
  view.value = { ...next, y: 0 }
  const top = ((scroll + from.y) * next.scale) / start.scale - to.y
  nextTick(() => {
    if (viewport.value) viewport.value.scrollTop = top
  })
}
function zoomBy(factor: number, x?: number, y?: number): void {
  const box = frame()
  if (!box) return
  const centre =
    x !== undefined && y !== undefined ? point(x, y, box) : { x: box.width / 2, y: box.height / 2 }
  applyZoom(
    view.value,
    view.value.scale * factor,
    centre,
    centre,
    box,
    viewport.value?.scrollTop ?? 0,
  )
}
function fit(): void {
  const box = frame()
  if (box) zoomBy(1 / view.value.scale)
  else view.value = { ...FIT }
  pinch = null
  drag = null
}
function touchStart(e: TouchEvent): void {
  const box = frame()
  if (!box) return
  const next = pair(e.touches, box)
  if (next) {
    if (e.cancelable) e.preventDefault()
    pinch = { scroll: viewport.value?.scrollTop ?? 0, ...next, start: { ...view.value } }
    drag = null
    return
  }
  const only = e.touches[0]
  if (only && view.value.scale > 1)
    drag = {
      scroll: viewport.value?.scrollTop ?? 0,
      origin: point(only.clientX, only.clientY, box),
      start: { ...view.value },
      active: false,
    }
}
function moveDrag(p: Point, box: DOMRect): boolean {
  if (!drag) return false
  const dx = p.x - drag.origin.x,
    dy = p.y - drag.origin.y
  if (!drag.active && Math.hypot(dx, dy) < 6) return false
  drag.active = true
  if (viewport.value) viewport.value.scrollTop = drag.scroll - dy
  view.value = keepOnScreen({ scale: drag.start.scale, x: drag.start.x + dx, y: 0 }, box)
  return true
}
function touchMove(e: TouchEvent): void {
  const box = frame()
  if (!box) return
  const current = pair(e.touches, box)
  if (current) {
    if (e.cancelable) e.preventDefault()
    if (!pinch || !pinch.distance) {
      pinch = { scroll: viewport.value?.scrollTop ?? 0, ...current, start: { ...view.value } }
      return
    }
    applyZoom(
      pinch.start,
      (pinch.start.scale * current.distance) / pinch.distance,
      pinch.origin,
      current.origin,
      box,
      pinch.scroll,
    )
    suppressUntil = Date.now() + 360
    return
  }
  const only = e.touches[0]
  if (only && moveDrag(point(only.clientX, only.clientY, box), box) && e.cancelable)
    e.preventDefault()
}
function gestureEnd(): void {
  if (pinch || drag?.active) suppressUntil = Date.now() + 360
  pinch = null
  drag = null
}
// Older WebKit can also emit its proprietary gesture event during a pinch.
// Suppress browser page magnification only over the graph surface.
function stopBrowserGesture(event: Event): void {
  if (event.cancelable) event.preventDefault()
}
function wheel(e: WheelEvent): void {
  if (!e.ctrlKey) return
  e.preventDefault()
  zoomBy(Math.exp(-e.deltaY * 0.006), e.clientX, e.clientY)
}
function mouseDown(e: PointerEvent): void {
  if (e.pointerType === 'touch' || e.button !== 0 || view.value.scale <= 1) return
  const box = frame()
  if (box)
    drag = {
      scroll: viewport.value?.scrollTop ?? 0,
      origin: point(e.clientX, e.clientY, box),
      start: { ...view.value },
      active: false,
    }
}
function mouseMove(e: PointerEvent): void {
  if (e.pointerType === 'touch') return
  const box = frame()
  if (box && moveDrag(point(e.clientX, e.clientY, box), box)) {
    viewport.value?.setPointerCapture?.(e.pointerId)
    e.preventDefault()
  }
}
function pick(id: string, e: MouseEvent): void {
  if (e.detail !== 0 && Date.now() < suppressUntil) return
  emit('select', id)
}
let observer: ResizeObserver | undefined
function revealSelection() {
  const el = viewport.value
  const node = el?.querySelector<HTMLElement>('.graph-node[aria-pressed="true"]')
  if (!el || !node) return
  const rect = node.getBoundingClientRect()
  const box = el.getBoundingClientRect()
  if (rect.left < box.left || rect.right > box.right)
    view.value = keepOnScreen(
      { ...view.value, x: view.value.x + box.left + (box.width - rect.width) / 2 - rect.left },
      box,
    )
  if (rect.top < box.top || rect.bottom > box.bottom)
    el.scrollTop += rect.top - box.top - (box.height - rect.height) / 2
}
watch([() => props.selectedId, columns], revealSelection, { flush: 'post' })
onMounted(() => {
  if (viewport.value && typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(([entry]) => {
      if (!entry) return
      const count = Math.max(1, Math.min(4, Math.floor(entry.contentRect.width / 134)))
      if (count !== columns.value) {
        view.value = { ...FIT }
        columns.value = count
      }
    })
    observer.observe(viewport.value)
    revealSelection()
  }
  for (const name of ['gesturestart', 'gesturechange', 'gestureend'])
    viewport.value?.addEventListener(name, stopBrowserGesture, { passive: false })
})
onUnmounted(() => {
  observer?.disconnect()
  for (const name of ['gesturestart', 'gesturechange', 'gestureend'])
    viewport.value?.removeEventListener(name, stopBrowserGesture)
})
</script>

<template>
  <div v-if="layout.length" class="graph-frame">
    <div class="zoom-row">
      <span class="zoom-hint">Scroll for more · Pinch to zoom</span>
      <div class="zoom-controls" role="group" aria-label="Graph zoom">
        <button
          type="button"
          aria-label="Zoom out"
          :disabled="view.scale <= 1"
          @click="zoomBy(1 / 1.35)"
        >
          −
        </button>
        <button
          type="button"
          aria-label="Zoom in"
          :disabled="view.scale >= MAX_ZOOM"
          @click="zoomBy(1.35)"
        >
          +
        </button>
        <button type="button" aria-label="Reset zoom" :disabled="view.scale === 1" @click="fit">
          1×
        </button>
      </div>
    </div>
    <div
      ref="viewport"
      class="map-overview"
      role="group"
      aria-label="Complete knowledge graph"
      :class="{ 'is-zoomed': view.scale > 1.01 }"
      :style="{ '--graph-rows': rows.length }"
      @touchstart="touchStart"
      @touchmove="touchMove"
      @touchend="gestureEnd"
      @touchcancel="gestureEnd"
      @pointerdown="mouseDown"
      @pointermove="mouseMove"
      @pointerup="gestureEnd"
      @pointercancel="gestureEnd"
      @pointerleave="gestureEnd"
      @wheel="wheel"
    >
      <div
        class="map-stage"
        :class="{ 'show-full-titles': view.scale >= 1.22 }"
        :style="{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }"
      >
        <svg
          class="map-arrows"
          :viewBox="`0 0 1000 ${height}`"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            v-for="edge in edges"
            :key="edge.id"
            :d="edge.d"
            :data-edge-id="edge.id"
            :class="{ 'on-path': edge.highlighted, 'context-edge': edge.context }"
            vector-effect="non-scaling-stroke"
          />
        </svg>
        <button
          v-for="node in layout"
          :key="node.lessonId"
          type="button"
          class="graph-node"
          :data-lesson-id="node.lessonId"
          :style="{
            left: `${node.x}%`,
            top: `${(100 * node.y) / height}%`,
            '--hit-width': spacing * 0.88 + '%',
          }"
          :class="[
            `status-${statuses[node.lessonId] ?? 'locked'}`,
            {
              'on-path': path.has(node.lessonId),
              'focus-node': focus?.has(node.lessonId),
              'context-node': focus && !focus.has(node.lessonId),
              'is-goal': targetIds.includes(node.lessonId),
            },
          ]"
          :aria-pressed="node.lessonId === selectedId"
          :aria-label="`${node.title}, ${labels[statuses[node.lessonId] ?? 'locked']}${targetIds.includes(node.lessonId) ? ', goal' : ''}`"
          @click="pick(node.lessonId, $event)"
        >
          <span class="compact-name">{{ node.shortTitle ?? node.title }}</span>
          <span class="full-name">{{ node.title }}</span>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.graph-frame {
  display: grid;
  gap: 4px;
  min-width: 0;
}
.zoom-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
}
.zoom-hint {
  font-size: 12px;
  color: var(--color-text-soft);
}
.zoom-controls {
  display: flex;
  gap: 4px;
}
.zoom-controls button {
  min-width: 38px;
  min-height: 40px;
  padding: 3px 7px;
  color: var(--color-accent-strong);
  background: white;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  font-size: 15px;
  font-weight: 690;
  cursor: pointer;
}
.zoom-controls button:disabled {
  opacity: 0.48;
  cursor: default;
}
.map-overview {
  position: relative;
  width: 100%;
  min-width: 0;
  height: clamp(310px, calc(var(--graph-rows) * 2.65rem), 52svh);
  border: 1px solid #dfe9df;
  border-radius: 15px;
  background: #f7faf6;
  overflow-x: hidden;
  overflow-y: auto;
  overflow-anchor: none;
  touch-action: pan-y;
}
.map-overview.is-zoomed {
  touch-action: none;
  cursor: grab;
}
.map-stage {
  position: absolute;
  inset: 0 0 auto;
  height: max(100%, calc(var(--graph-rows) * 4.75rem));
  transform-origin: 0 0;
  user-select: none;
}
.map-arrows {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
.map-arrows > path {
  fill: none;
  stroke: #a0b6a4;
  stroke-width: 1.05px;
}
.map-arrows > path.context-edge {
  stroke: #cfd9cf;
  stroke-dasharray: 2 3;
}
.map-arrows > path.on-path {
  stroke: #377253;
  stroke-width: 1.9px;
}
.graph-node {
  position: absolute;
  display: grid;
  place-items: center;
  transform: translate(-50%, -50%);
  width: min(172px, var(--hit-width));
  height: 3.25rem;
  padding: 2px 3px;
  border: 1px solid #92ae96;
  border-radius: 7px;
  background: #fff;
  color: #233b2c;
  text-align: center;
  font-size: 0.8125rem;
  line-height: 1.15;
  font-weight: 680;
  overflow-wrap: anywhere;
  cursor: pointer;
}
.graph-node.status-ready,
.graph-node.status-learning {
  background: #e4f0e2;
  border-color: #81a089;
}
.graph-node.status-mastered {
  background: #d0e7d5;
  border-color: #528361;
}
.graph-node.context-node {
  border-style: dashed;
  border-color: #bacabb;
  background: #f2f6f0;
  color: #627366;
}
.graph-node.is-goal {
  outline: 1.5px dashed #52745c;
  outline-offset: 2px;
}
.graph-node:hover,
.graph-node[aria-pressed='true'] {
  z-index: 1;
  background: #29563f;
  border-color: #29563f;
  color: white;
}
@media (min-width: 1000px) {
  .map-overview {
    height: min(calc(var(--graph-rows) * 3.75rem), 64svh);
  }
}
.graph-node span {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  overflow: hidden;
  max-width: 100%;
}
.graph-node .full-name,
.show-full-titles .compact-name {
  display: none;
}
.show-full-titles .full-name {
  display: -webkit-box;
  font-size: 0.88em;
}
</style>
