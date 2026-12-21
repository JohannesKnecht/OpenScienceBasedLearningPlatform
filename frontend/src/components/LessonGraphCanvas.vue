<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { graphColumns, graphLayout, paintEdges, type GraphMode } from '../lib/graphLayout'
import GraphNavigator from './GraphNavigator.vue'
import SkillSymbol from './SkillSymbol.vue'
import SubjectArt from './SubjectArt.vue'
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
  courseByModule: Map<string, { id: string; title: string }>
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
const mode = ref<GraphMode>('Map')
const path = computed(() => new Set(props.pathIds))
const focus = computed(() => (props.focusIds ? new Set(props.focusIds) : null))
const graph = computed(() => graphLayout(props, mode.value, columns.value))
const lines = computed(() => paintEdges(graph.value, props.selectedId, path.value, focus.value))
function changeMode(next: GraphMode) {
  if (mode.value === next) return
  view.value = { ...FIT }
  mode.value = next
}
const labels: Record<Status, string> = {
  locked: 'Locked',
  ready: 'Ready',
  learning: 'In progress',
  mastered: 'Mastered',
}

const viewport = ref<HTMLElement>()
const navigatorBar = ref<InstanceType<typeof GraphNavigator>>()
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
// The whole map occupies a single tab stop. Arrows move focus in its spatial
// layout. Enter or Space inspects the focused lesson without trapping Tab.
function navigate(e: KeyboardEvent, id: string) {
  if (e.altKey || e.ctrlKey || e.metaKey) return
  const nodes = graph.value.layout
  const current = nodes.find((n) => n.lessonId === id)
  if (!current) return
  const vertical = e.key === 'ArrowUp' || e.key === 'ArrowDown'
  const horizontal = e.key === 'ArrowLeft' || e.key === 'ArrowRight'
  const direction = e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 1
  let next
  if (vertical || horizontal) {
    const candidates = nodes.filter((n) =>
      vertical
        ? (n.y - current.y) * direction > 0
        : n.y === current.y && (n.x - current.x) * direction > 0,
    )
    next = candidates.sort(
      (a, b) =>
        Math.abs(a.y - current.y) - Math.abs(b.y - current.y) ||
        Math.abs(a.x - current.x) - Math.abs(b.x - current.x),
    )[0]
  } else if (e.key === 'Home') next = nodes[0]
  else if (e.key === 'End') next = nodes[nodes.length - 1]
  else return
  e.preventDefault()
  const el = viewport.value
  if (!el || !next) return
  const target = el.querySelectorAll<HTMLButtonElement>('.graph-node')[nodes.indexOf(next)]
  target?.focus({ preventScroll: true })
  if (target) reveal(target, el, false)
}
let observer: ResizeObserver | undefined
function locate() {
  fit()
  nextTick(() => revealSelection(true))
}
defineExpose({ locate })

function revealSelection(force = false) {
  const el = viewport.value
  const node = el?.querySelector<HTMLElement>('.graph-node[aria-pressed="true"]')
  if (!el || !node) return
  reveal(node, el, force || mode.value !== 'Map')
}
function reveal(node: HTMLElement, el: HTMLElement, force: boolean) {
  const rect = node.getBoundingClientRect()
  const box = el.getBoundingClientRect()
  if (rect.left < box.left || rect.right > box.right)
    view.value = keepOnScreen(
      { ...view.value, x: view.value.x + box.left + (box.width - rect.width) / 2 - rect.left },
      box,
    )
  if (force || rect.top < box.top || rect.bottom > box.bottom)
    el.scrollTop += rect.top - box.top - (box.height - rect.height) / 2
}
watch([() => props.selectedId, columns, mode], () => revealSelection(), { flush: 'post' })
onMounted(() => {
  if (viewport.value && typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(([entry]) => {
      if (!entry) return
      navigatorBar.value?.update()
      const count = graphColumns(entry.contentRect.width)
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
  <div v-if="graph.layout.length" class="graph-frame">
    <div class="zoom-row">
      <div class="map-mode" role="group" aria-label="Map view">
        <button
          v-for="name in ['Map', 'Connections', 'Path'] as const"
          :key="name"
          type="button"
          :aria-pressed="mode === name"
          @click="changeMode(name)"
        >
          {{ name }}
        </button>
      </div>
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
      :aria-label="
        mode === 'Connections'
          ? 'Direct lesson connections'
          : mode === 'Path'
            ? 'Prerequisite path'
            : 'Complete knowledge graph'
      "
      :class="{ 'is-zoomed': view.scale > 1.01 }"
      :style="{ '--graph-height': graph.height / 100 }"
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
          :viewBox="`0 0 1000 ${graph.height}`"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            v-for="edge in lines.edges"
            :key="edge.id"
            :d="edge.d"
            :data-edge-id="edge.id"
            :class="{
              'on-path': edge.highlighted,
              'context-edge': edge.context,
              long: edge.long,
            }"
            vector-effect="non-scaling-stroke"
          />
          <!-- Shared rails must not draw pale dashes over the current selection. -->
          <g v-if="lines.direct" class="selected-lines">
            <path :d="lines.direct" vector-effect="non-scaling-stroke" />
          </g>
        </svg>
        <div
          v-for="section in graph.headings"
          :key="section.y"
          class="section-label"
          :class="{ landmark: section.course }"
          :style="{ top: `${(100 * section.y) / graph.height}%` }"
        >
          <SubjectArt v-if="section.course" :subject="section.course" />
          <span>
            {{ section.title }}
            <small v-if="section.course"
              >{{ section.ids.filter((id) => statuses[id] === 'mastered').length }} /
              {{ section.ids.length }} mastered</small
            >
          </span>
        </div>
        <button
          v-for="node in graph.layout"
          :key="node.lessonId"
          type="button"
          class="graph-node"
          :data-lesson-id="node.lessonId"
          :data-subject="courseByModule.get(node.moduleId)?.id"
          :style="{
            left: `${node.x}%`,
            top: `${(100 * node.y) / graph.height}%`,
            '--hit-width': graph.hitWidth + '%',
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
          :tabindex="node.lessonId === selectedId ? 0 : -1"
          @keydown="navigate($event, node.lessonId)"
          @click="pick(node.lessonId, $event)"
        >
          <span class="marker" aria-hidden="true">
            <svg
              v-if="graph.incoming.has(node.lessonId)"
              class="arrow-tip"
              width="12"
              height="8"
              viewBox="0 0 12 8"
            >
              <path
                d="M1 1L6 6 11 1"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                fill="none"
              />
            </svg>
            <SkillSymbol :id="node.lessonId" />
            <svg
              class="badge"
              viewBox="0 0 18 18"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <path v-if="targetIds.includes(node.lessonId)" d="M5 14V4h8l-2 3 2 3H5" />
              <path v-else-if="statuses[node.lessonId] === 'mastered'" d="m4 9 3 3 7-7" />
              <path
                v-else-if="statuses[node.lessonId] === 'ready'"
                fill="currentColor"
                d="M7 5l6 4-6 4z"
              />
              <path
                v-else-if="statuses[node.lessonId] === 'learning'"
                d="M9 4a5 5 0 1 1-5 5m5-4v4l3 2"
              />
              <path v-else d="M5 8h8v6H5zm1.5 0V6a2.5 2.5 0 0 1 5 0v2" />
            </svg>
          </span>
          <span class="compact-name">{{ node.shortTitle ?? node.title }}</span>
          <span class="full-name">{{ node.title }}</span>
        </button>
      </div>
    </div>
    <GraphNavigator
      v-if="mode !== 'Connections' && graph.height > 550 && viewport"
      ref="navigatorBar"
      :viewport="viewport"
      :scale="view.scale"
      :selected-id="selectedId"
      :graph="graph"
      :path="path"
      :statuses="statuses"
    />
  </div>
</template>

<style scoped>
.graph-frame {
  display: grid;
  min-width: 0;
}
.zoom-row,
.map-mode,
.zoom-controls {
  display: flex;
  align-items: center;
}
.zoom-row {
  padding: 9px 12px;
  justify-content: space-between;
  gap: 4px;
  flex-wrap: wrap;
}
.map-mode {
  padding: 3px;
  border-radius: 13px;
  background: #edf3ee;
}
.zoom-row button {
  min-height: 40px;
  padding: 4px 11px;
  font-size: 13px;
  font-weight: 700;
  color: var(--color-accent-strong);
  background: transparent;
  border: none;
  border-radius: 10px;
}
.zoom-row button:hover:not(:disabled) {
  background: #e2f5eb;
}
.zoom-row button[aria-pressed='true'] {
  background: white;
  box-shadow: 0 1px 5px #143f3320;
}
.zoom-controls button {
  min-width: 40px;
  font-size: 18px;
}
.zoom-controls button:last-child {
  font-size: 13px;
  padding: 0 6px;
}
.zoom-controls button:disabled {
  opacity: 0.42;
  cursor: default;
}
.map-overview {
  position: relative;
  width: 100%;
  min-width: 0;
  height: clamp(240px, calc(var(--graph-height) * 8.5rem), min(45svh, 560px));
  background-color: #f7faf4;
  background-image:
    url(../assets/contours.svg), radial-gradient(ellipse at 92% 10%, #f8f7dfb0, transparent 50%),
    radial-gradient(ellipse at 5% 85%, #def1ed, transparent 55%);
  background-size:
    100% auto,
    cover,
    cover;
  border-block: 1px solid #e3ebe5;
  overflow-x: hidden;
  overflow-y: auto;
  overflow-anchor: none;
  touch-action: pan-y;
  scrollbar-color: #aac3b6 transparent;
  scrollbar-width: thin;
}
.map-overview.is-zoomed {
  touch-action: none;
  cursor: grab;
}
.map-stage {
  position: absolute;
  inset: 0 0 auto;
  height: calc(var(--graph-height) * 8.5rem);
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
.map-arrows path {
  fill: none;
  stroke: #8daba0;
  stroke-width: 2px;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.map-arrows > path.long,
.map-arrows > path.context-edge {
  stroke: #c5d6cd;
  stroke-width: 1px;
  stroke-dasharray: 3 3;
}
.map-arrows > path.on-path {
  stroke: #78b296;
  stroke-width: 1.8px;
  stroke-dasharray: none;
}
.map-arrows .selected-lines path {
  stroke: #17644e;
  stroke-width: 2.6px;
  stroke-dasharray: none;
}

.section-label {
  position: absolute;
  left: 50%;
  transform: translate(-50%, -50%);
  background: #edf3e6;
  padding: 5px 13px;
  border-radius: 30px;
  width: max-content;
  max-width: 94%;
  text-align: center;
  line-height: 1.16;
  font-size: 0.73rem;
  font-weight: 750;
  color: #426256;
}
.landmark {
  display: flex;
  align-items: center;
  gap: 15px;
  padding: 10px 22px 10px 14px;
  border: 1px solid #dae7db;
  background: #ffffffee;
  color: #193e35;
  border-radius: 21px;
  box-shadow: 0 4px 12px #19433609;
  text-align: left;
  font-size: 0.92rem;
  max-width: 90%;
  line-height: 1.28;
}
.landmark svg {
  width: 3.75rem;
  flex: none;
}
.landmark small {
  display: block;
  font-size: 0.73rem;
  font-weight: 600;
  color: #537064;
  margin-top: 3px;
}
.arrow-tip {
  position: absolute;
  top: -0.93rem;
  left: calc(50% - 6px);
  color: #89a59a;
}
.on-path .arrow-tip {
  color: #398366;
}
@media (max-width: 480px) {
  .landmark {
    font-size: 0.79rem;
    padding: 8px 13px;
    gap: 9px;
  }
  .landmark svg {
    width: 2.8rem;
  }
}
.graph-node {
  --ink: #075b48;
  --paper: #d3f4dc;
  --state: #6a7d75;
  position: absolute;
  display: flex;
  align-items: center;
  flex-direction: column;
  transform: translate(-50%, -50%);
  width: min(185px, var(--hit-width));
  height: 5.5rem;
  padding: 0;
  background: transparent;
  color: #344944;
  border: none;
  border-radius: 12px;
  text-align: center;
  font-size: 0.81rem;
  line-height: 1.24;
  font-weight: 660;
  overflow-wrap: anywhere;
}
.graph-node[data-subject='computer-science'] {
  --ink: #534997;
  --paper: #e6e2fc;
}
.graph-node[data-subject='calculus'] {
  --ink: #5944aa;
  --paper: #eae5ff;
}
.graph-node[data-subject='discrete'] {
  --ink: #066073;
  --paper: #c9eff5;
}
.graph-node[data-subject='linear-algebra'] {
  --ink: #175799;
  --paper: #deedff;
}
.graph-node[data-subject='chemistry'] {
  --ink: #a44016;
  --paper: #ffe3cb;
}
.graph-node[data-subject='biology'] {
  --ink: #35622b;
  --paper: #d7f2be;
}
.graph-node[data-subject='medicine'] {
  --ink: #9d2147;
  --paper: #ffdce3;
}
.graph-node[data-subject='anatomy'] {
  --ink: #9b3b34;
  --paper: #ffe5df;
}
.graph-node[data-subject='measurement'] {
  --ink: #185b58;
  --paper: #c9eee4;
}
.graph-node[data-subject='engineering-math'] {
  --ink: #9f471c;
  --paper: #ffead8;
}
.graph-node[data-subject='physics-1'] {
  --ink: #245b96;
  --paper: #daeefe;
}
.graph-node[data-subject='physics-2'] {
  --ink: #9a3459;
  --paper: #ffe0e8;
}
.graph-node[data-subject='electrical-engineering'] {
  --ink: #825516;
  --paper: #ffefb6;
}
.marker {
  width: 3rem;
  height: 3rem;
  flex: none;
  position: relative;
  display: grid;
  place-items: center;
  border-radius: 50%;
  background: var(--paper);
  color: var(--ink);
  border: 2px solid #fff;
  box-shadow:
    0 0 0 1px #b6ccc2,
    0 3px 4px #26453417;
  margin-bottom: 0.48rem;
  transition:
    box-shadow 0.15s,
    transform 0.15s;
}
.badge {
  position: absolute;
  right: -0.35rem;
  bottom: -0.2rem;
  width: 1.24rem;
  height: 1.24rem;
  border-radius: 50%;
  color: white;
  background: var(--state);
  border: 1.5px solid white;
}
.status-ready {
  --state: #16834b;
}
.status-learning {
  --state: #bd5b10;
}
.status-mastered {
  --state: #075541;
}
.is-goal .badge {
  background: #c85e14;
}
.graph-node.status-mastered .marker {
  box-shadow: 0 0 0 2px #075541;
}
.graph-node.context-node:not(.on-path) .marker {
  background: #f3f5f2;
  color: #536462;
  box-shadow: 0 0 0 1px #ccd7d3;
}
.graph-node.on-path:not([aria-pressed='true']) .marker {
  box-shadow: 0 0 0 2px #67ab92;
}
.graph-node[aria-pressed='true'] {
  z-index: 1;
  color: #0a4738;
  font-weight: 800;
}
.graph-node:focus-visible {
  outline: 2px solid #24684c;
  outline-offset: 0;
}
.graph-node[aria-pressed='true'] .marker {
  background: #104d40;
  color: #dcffa6;
  border-color: #104d40;
  box-shadow:
    0 0 0 2px #fff,
    0 0 0 4px #388a70,
    0 5px 13px #3165503d;
}
@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .graph-node:hover .marker {
    transform: translateY(-2px);
    box-shadow:
      0 0 0 3px #348166,
      0 5px 10px #0e4b3428;
  }
}
.compact-name,
.full-name {
  max-width: 100%;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  text-wrap: balance;
}
.graph-node .full-name,
.show-full-titles .compact-name {
  display: none;
}
.show-full-titles .full-name {
  display: -webkit-box;
  font-size: 0.92em;
}
@media (min-width: 1001px) {
  .map-overview {
    height: clamp(240px, calc(var(--graph-height) * 8.5rem), min(60svh, 740px));
  }
}
@media (max-width: 490px) {
  .zoom-row {
    padding: 7px;
  }
  .zoom-row button {
    padding-inline: 6px;
    font-size: 12px;
  }
  .zoom-controls button {
    min-width: 32px;
    font-size: 17px;
  }
}
@media (max-width: 350px) {
  .zoom-row {
    padding: 6px 3px;
  }
  .zoom-row button {
    padding-inline: 4px;
  }
  .zoom-controls button {
    min-width: 29px;
  }
  .graph-node {
    font-size: 0.77rem;
  }
}
</style>
