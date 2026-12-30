<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { graphColumns, graphLayout, paintEdges, type GraphMode } from '../lib/graphLayout'
import { glide } from '../lib/intoSight'
import { t } from '../lib/language'
import GraphNavigator from './GraphNavigator.vue'
import SkillSymbol from './SkillSymbol.vue'
import SubjectArt from './SubjectArt.vue'
import type { LessonGraphEdge, LessonGraphNode } from '../runtime/catalog'
import { FIT, MAX_ZOOM, zoomBetween, type Point, type View } from '../lib/graphViewport'

type Status = 'locked' | 'ready' | 'learning' | 'mastered'
const props = defineProps<{
  courseByModule: Map<string, { id: string; title: string; trackId: string; trackTitle?: string }>
  nodes: LessonGraphNode[]
  edges: LessonGraphEdge[]
  statuses: Record<string, Status>
  statusText: (id: string) => string
  showProgress: boolean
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
const targets = computed(() => new Set(props.targetIds))

// Keep the full geometry for navigation, but mount only the rows near the viewport.
// The selected node and the current keyboard target stay reachable outside this window.
const bounds = ref({ top: 0, bottom: 1200 })
const keyboardTarget = ref('')
function measureRows() {
  const el = viewport.value
  if (!el || !el.scrollHeight) return
  const factor = graph.value.height / el.scrollHeight
  const top = Math.floor((el.scrollTop * factor) / 200) * 200 - 300
  const bottom = Math.ceil(((el.scrollTop + el.clientHeight) * factor) / 200) * 200 + 300
  if (top !== bounds.value.top || bottom !== bounds.value.bottom) bounds.value = { top, bottom }
}
const rendered = computed(() => {
  const all = graph.value
  const { top, bottom } = bounds.value
  const nearby = ({ y }: { y: number }) => y >= top && y <= bottom
  const layout = all.layout.filter(
    (node) => nearby(node) || node.lessonId === props.selectedId || node.lessonId === keyboardTarget.value,
  )
  const visible = new Set(layout.map((node) => node.lessonId))
  return {
    ...all,
    layout,
    headings: all.headings.filter(nearby),
    edges: all.edges.filter((edge) => visible.has(edge.fromLessonId) || visible.has(edge.toLessonId)),
  }
})
const lines = computed(() => paintEdges(rendered.value, props.selectedId, path.value, focus.value))

// A dot per vertical interval and lane is enough at the navigator's scale.
const overview = computed(() => {
  const all = graph.value
  if (all.layout.length < 800) return all
  const seen = new Set<number>()
  const layout = all.layout.filter((node) => {
    const cell = node.lane * 64 + Math.floor((node.y * 64) / all.height)
    if (node.lessonId !== props.selectedId && seen.has(cell)) return false
    seen.add(cell)
    return true
  })
  return { ...all, layout }
})
function changeMode(next: GraphMode) {
  if (mode.value === next) return
  view.value = { ...FIT }
  mode.value = next
}
const modeLabels: Record<GraphMode, string> = {
  Map: t('Map'),
  Connections: t('Connections'),
  Path: t('Path'),
}
const viewport = ref<HTMLElement>()
const navigatorBar = ref<InstanceType<typeof GraphNavigator>>()
const view = ref<View>({ ...FIT })
type Gesture = { left: number; scroll: number; start: View; origin: Point; distance: number } | null
let pinch: Gesture = null
let drag: { left: number; scroll: number; origin: Point; start: View; active: boolean } | null =
  null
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

function applyZoom(
  start: View,
  scale: number,
  from: Point,
  to: Point,
  box: DOMRect,
  scroll: number,
  left: number,
) {
  const next = zoomBetween(start, scale, from, to, box)
  view.value = { ...next, x: 0, y: 0 }
  const top = ((scroll + from.y) * next.scale) / start.scale - to.y
  nextTick(() => {
    if (viewport.value)
      viewport.value.scrollTo?.({ top, left: ((left + from.x) * next.scale) / start.scale - to.x })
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
    viewport.value?.scrollLeft ?? 0,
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
    pinch = {
      left: viewport.value?.scrollLeft ?? 0,
      scroll: viewport.value?.scrollTop ?? 0,
      ...next,
      start: { ...view.value },
    }
    drag = null
    return
  }
  const only = e.touches[0]
  if (only && view.value.scale > 1)
    drag = {
      left: viewport.value?.scrollLeft ?? 0,
      scroll: viewport.value?.scrollTop ?? 0,
      origin: point(only.clientX, only.clientY, box),
      start: { ...view.value },
      active: false,
    }
}
function moveDrag(p: Point): boolean {
  if (!drag) return false
  const dx = p.x - drag.origin.x,
    dy = p.y - drag.origin.y
  if (!drag.active && Math.hypot(dx, dy) < 6) return false
  drag.active = true
  if (viewport.value) viewport.value.scrollTop = drag.scroll - dy
  if (viewport.value) viewport.value.scrollLeft = drag.left - dx
  return true
}
function touchMove(e: TouchEvent): void {
  const box = frame()
  if (!box) return
  const current = pair(e.touches, box)
  if (current) {
    if (e.cancelable) e.preventDefault()
    if (!pinch || !pinch.distance) {
      pinch = {
        left: viewport.value?.scrollLeft ?? 0,
        scroll: viewport.value?.scrollTop ?? 0,
        ...current,
        start: { ...view.value },
      }
      return
    }
    applyZoom(
      pinch.start,
      (pinch.start.scale * current.distance) / pinch.distance,
      pinch.origin,
      current.origin,
      box,
      pinch.scroll,
      pinch.left,
    )
    suppressUntil = Date.now() + 360
    return
  }
  const only = e.touches[0]
  if (only && moveDrag(point(only.clientX, only.clientY, box)) && e.cancelable) e.preventDefault()
}
function gestureEnd(): void {
  if (pinch || drag?.active) suppressUntil = Date.now() + 360
  pinch = null
  drag = null
}

function stopBrowserGesture(event: Event): void {
  if (event.cancelable) event.preventDefault()
}
function wheel(e: WheelEvent): void {
  if (!e.ctrlKey) return
  e.preventDefault()
  zoomBy(Math.exp(-e.deltaY * 0.006), e.clientX, e.clientY)
}
function mouseDown(e: PointerEvent): void {
  if (e.pointerType === 'touch' || e.button !== 0) return
  const box = frame()
  if (box)
    drag = {
      left: viewport.value?.scrollLeft ?? 0,
      scroll: viewport.value?.scrollTop ?? 0,
      origin: point(e.clientX, e.clientY, box),
      start: { ...view.value },
      active: false,
    }
}
function mouseMove(e: PointerEvent): void {
  if (e.pointerType === 'touch') return
  const box = frame()
  if (box && moveDrag(point(e.clientX, e.clientY, box))) {
    viewport.value?.setPointerCapture?.(e.pointerId)
    e.preventDefault()
  }
}
function pick(id: string, e: MouseEvent): void {
  if (e.detail !== 0 && Date.now() < suppressUntil) return
  emit('select', id)
}

async function navigate(e: KeyboardEvent, id: string) {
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
  keyboardTarget.value = next.lessonId
  await nextTick()
  const target = el.querySelectorAll<HTMLButtonElement>('.graph-node')[rendered.value.layout.indexOf(next)]
  target?.focus({ preventScroll: true })
  if (target) reveal(target, el, false)
}
let observer: ResizeObserver | undefined
let resizeFrame = 0
function locate() {
  fit()
  nextTick(() => revealSelection(true))
}
function showMap() {
  changeMode('Map')
  nextTick(locate)
}
defineExpose({ locate, showMap })

const laneCount = computed(() => graph.value.lanes.length || 1)
const laneWidth = ref(328)
function jumpToLane(lane: number) {
  const el = viewport.value
  if (!el) return
  const w = el.scrollWidth / laneCount.value
  el.scrollTo({
    left: Math.max(0, lane * w - (el.clientWidth > w * 1.5 ? 10 : (el.clientWidth - w) / 2)),
    top: 0,
    behavior: glide(),
  })
}

function chooseLane(event: Event) {
  const menu = event.target as HTMLSelectElement
  if (menu.selectedIndex > 0) jumpToLane(menu.selectedIndex - 1)
}
function resetPicker(event: Event) {

  const menu = event.target as HTMLSelectElement
  menu.selectedIndex = 0
}

function revealSelection(force = false) {
  const el = viewport.value
  const node = el?.querySelector<HTMLElement>('.graph-node[aria-pressed="true"]')
  if (!el || !node) return
  reveal(node, el, force || mode.value !== 'Map')
}
function reveal(node: HTMLElement, el: HTMLElement, force: boolean) {
  const rect = node.getBoundingClientRect()
  const box = el.getBoundingClientRect()
  if (force || rect.left < box.left || rect.right > box.right) {

    const lane = graph.value.layout.find((n) => n.lessonId === node.dataset.lessonId)?.lane ?? 0
    if (laneCount.value > 1 && view.value.scale === 1) {
      const w = el.scrollWidth / laneCount.value
      el.scrollLeft = (lane + 0.5) * w - el.clientWidth / 2
    } else {
      el.scrollLeft += rect.left - box.left - (box.width - rect.width) / 2
    }
  }
  if (force || rect.top < box.top || rect.bottom > box.bottom)
    el.scrollTop += rect.top - box.top - (box.height - rect.height) / 2
}
watch([() => props.selectedId, columns, mode, () => props.nodes], () => {
  revealSelection()
  measureRows()
}, { flush: 'post' })
watch(() => view.value.scale, measureRows, { flush: 'post' })
onMounted(() => {
  if (viewport.value && typeof ResizeObserver !== 'undefined') {
    let firstMeasurement = true
    observer = new ResizeObserver(([entry]) => {
      const width = entry?.contentRect.width ?? 0
      if (width <= 0) return
      // Vue's layout writes must run after ResizeObserver finishes delivering its entries.
      cancelAnimationFrame(resizeFrame)
      resizeFrame = requestAnimationFrame(() => {
        navigatorBar.value?.update()
        laneWidth.value = Math.max(
          282,
          Math.min(
            364,
            width < 600
              ? Math.round(width * 0.93)
              : Math.round(width / Math.max(2, Math.floor(width / 310))),
          ),
        )
        columns.value = graphColumns(width)
        void nextTick(() => {
          navigatorBar.value?.update()
          revealSelection(firstMeasurement)
          measureRows()
          firstMeasurement = false
        })
      })
    })
    observer.observe(viewport.value)
  }
  for (const name of ['gesturestart', 'gesturechange', 'gestureend'])
    viewport.value?.addEventListener(name, stopBrowserGesture, { passive: false })
})
onUnmounted(() => {
  observer?.disconnect()
  cancelAnimationFrame(resizeFrame)
  for (const name of ['gesturestart', 'gesturechange', 'gestureend'])
    viewport.value?.removeEventListener(name, stopBrowserGesture)
})
</script>

<template>
  <div v-if="graph.layout.length" class="graph-frame">
    <div class="zoom-row">
      <div class="map-mode" role="group" :aria-label="t('Map view')">
        <button
          v-for="name in ['Map', 'Connections', 'Path'] as const"
          :key="name"
          type="button"
          :aria-pressed="mode === name"
          @click="changeMode(name)"
        >
          {{ modeLabels[name] }}
        </button>
      </div>
      <label v-if="graph.lanes.length > 1" class="subject-picker" :title="t('Jump to a subject')">
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-linejoin="round"
          stroke-width="1.8"
          aria-hidden="true"
        >
          <path d="M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3ZM9 2v17M15 5v17" />
        </svg>
        <select :aria-label="t('Jump to a subject')" @change="chooseLane" @blur="resetPicker">
          <option value="" disabled selected>{{ t('Jump to a subject') }}</option>
          <option v-for="lane in graph.lanes" :key="lane.id" :value="lane.id">
            {{ lane.title }}
          </option>
        </select>
      </label>
      <div class="zoom-controls" role="group" :aria-label="t('Graph zoom')">
        <button
          type="button"
          :aria-label="t('Zoom out')"
          :disabled="view.scale <= 1"
          @click="zoomBy(1 / 1.35)"
        >
          −
        </button>
        <button
          type="button"
          :aria-label="t('Zoom in')"
          :disabled="view.scale >= MAX_ZOOM"
          @click="zoomBy(1.35)"
        >
          +
        </button>
        <button
          type="button"
          :aria-label="t('Reset zoom')"
          :disabled="view.scale === 1"
          @click="fit"
        >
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
          ? t('Direct lesson connections')
          : mode === 'Path'
            ? t('Prerequisite path')
            : t('Complete knowledge graph')
      "
      :class="{ 'is-zoomed': view.scale > 1.01 }"
      :style="{
        '--graph-height': graph.height / 100,
        '--board-width': laneCount > 1 ? laneCount * laneWidth + 'px' : '100%',
        '--lanes': laneCount,
      }"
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
      @scroll.passive="measureRows"
    >
      <div
        class="map-stage"
        :class="{ 'show-full-titles': view.scale >= 1.22 }"
        :style="{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }"
      >
        <div v-if="graph.lanes.length > 1" class="columns" aria-hidden="true">
          <div v-for="lane in graph.lanes" :key="lane.id" :data-lane="lane.id" class="column"></div>
        </div>
        <svg
          class="map-arrows"
          :viewBox="`0 0 ${graph.width} ${graph.height}`"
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
              cross: edge.cross,
            }"
            vector-effect="non-scaling-stroke"
          />

          <g v-if="lines.direct" class="selected-lines">
            <path :d="lines.direct" vector-effect="non-scaling-stroke" />
          </g>
        </svg>
        <div
          v-for="section in rendered.headings"
          :key="section.x + '-' + section.y"
          class="section-label"
          :class="{ landmark: section.course }"
          :data-lane="graph.lanes[Math.floor((section.x * laneCount) / 100)]?.id"
          :style="{ top: `${(100 * section.y) / graph.height}%`, left: section.x + '%' }"
        >
          <SubjectArt v-if="section.course" :subject="section.course" />
          <span>
            <span class="subject-title" v-if="laneCount > 1 && section.y < 50">{{
              graph.lanes[Math.floor((section.x * laneCount) / 100)]?.title
            }}</span>
            {{ section.title }}
            <small v-if="section.course && showProgress">{{
              t('{done} / {total} mastered', {
                done: section.ids.filter((id) => statuses[id] === 'mastered').length,
                total: section.ids.length,
              })
            }}</small>
          </span>
        </div>
        <button
          v-for="node in rendered.layout"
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
              'is-goal': targets.has(node.lessonId),
            },
          ]"
          :aria-pressed="node.lessonId === selectedId"
          :aria-label="`${node.title}, ${statusText(node.lessonId)}${targets.has(node.lessonId) ? ', ' + t('goal') : ''}`"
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
              <path v-if="targets.has(node.lessonId)" d="M5 14V4h8l-2 3 2 3H5" />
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
      v-if="mode !== 'Connections' && (laneCount > 1 || graph.height > 550) && viewport"
      ref="navigatorBar"
      :viewport="viewport"
      :scale="view.scale"
      :selected-id="selectedId"
      :graph="overview"
      :path="path"
      :statuses="statuses"
    />
  </div>
</template>

<style scoped>
.graph-frame {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  container-type: inline-size;
}
[data-lane] {
  --tint: #237765;
}
.columns {
  position: absolute;
  inset: 0;
  display: flex;
  pointer-events: none;
}
.column {
  flex: 1;
  border-right: 1px dashed color-mix(in srgb, var(--tint) 20%, transparent);
  background: linear-gradient(
    to bottom,
    color-mix(in srgb, var(--tint) 8%, transparent),
    color-mix(in srgb, var(--tint) 2%, transparent) 48rem
  );
}
.column:last-child {
  border: 0;
}
.subject-title {
  display: block;
  color: var(--tint);
  font-size: 10px;
  line-height: 1.55;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  font-weight: 800;
}
.subject-picker {
  position: relative;
  display: grid;
  grid-template-columns: 20px minmax(0, 1fr);
  align-items: center;
  gap: 8px;
  min-width: 0;
  max-width: 18rem;
  padding-inline-start: 10px;
  color: var(--color-accent-strong);
  background: #f5f8f6;
  border: 1px solid #dce8df;
  border-radius: 12px;
  cursor: pointer;
}
.subject-picker:focus-within {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}
.subject-picker::after {
  content: '';
  position: absolute;
  right: 14px;
  width: 7px;
  height: 7px;
  border: solid currentColor;
  border-width: 0 2px 2px 0;
  transform: translateY(-2px) rotate(45deg);
  pointer-events: none;
}
.subject-picker select {
  appearance: none;
  cursor: pointer;
  min-width: 0;
  width: 100%;
  min-height: 42px;
  padding: 6px 32px 6px 0;
  color: inherit;
  background: transparent;
  border: none;
  font-size: 13px;
  font-weight: 700;
  text-overflow: ellipsis;
}
@container (max-width: 680px) {
  .subject-picker {
    flex: none;
    grid-template-columns: 1fr;
    justify-items: center;
    width: 40px;
    height: 40px;
    padding: 0;
    background: #edf3ee;
  }
  .subject-picker::after { display: none; }
  .subject-picker select {
    position: absolute;
    inset: 0;
    min-height: 0;
    height: 100%;
    padding: 0;
    opacity: 0;
  }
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
  flex-shrink: 0;
}
.map-mode {
  padding: 3px;
  white-space: nowrap;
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
  flex: 1;
  min-height: 0;
  background-color: #f7faf4;
  background-image:
    radial-gradient(ellipse at 92% 10%, #f8f7dfb0, transparent 50%),
    radial-gradient(ellipse at 5% 85%, #def1ed, transparent 55%);
  background-size:
    100% auto,
    cover,
    cover;
  border-block: 1px solid #e3ebe5;
  overflow: auto;
  overscroll-behavior: contain;
  cursor: grab;
  overflow-anchor: none;
  touch-action: pan-x pan-y;
  scrollbar-color: #aac3b6 transparent;
  scrollbar-width: thin;
}
.map-overview.is-zoomed {
  touch-action: none;
  cursor: grab;
}
.map-stage {
  position: absolute;
  top: 0;
  left: 0;
  width: max(100%, var(--board-width));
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
.map-arrows > path.cross:not(.on-path) {
  opacity: 0;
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
  max-width: calc(94% / var(--lanes));
  line-height: 1.28;
}
.landmark[data-lane] {
  font-size: 0.8rem;
  padding: 8px 13px;
  gap: 10px;
  border-top: 3px solid color-mix(in srgb, var(--tint) 78%, white);
}
.landmark[data-lane] svg {
  width: 2.8rem;
}
.landmark svg {
  width: 3.75rem;
  flex: none;
}
.landmark > span {
  min-width: 0;
  overflow-wrap: anywhere;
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
  .landmark[data-lane] {
    font-size: 0.8rem;
    padding: 8px 13px;
    gap: 10px;
    border-top: 3px solid color-mix(in srgb, var(--tint) 78%, white);
  }
  .landmark[data-lane] svg {
    width: 2.8rem;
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
@container (max-width: 420px) {
  .zoom-row {
    padding: 4px;
  }
  .zoom-row button {
    min-height: 36px;
    padding-inline: 4px;
    font-size: 12px;
  }
  .zoom-row .map-mode button {
    padding-inline: 3px;
  }
  .zoom-controls button {
    min-width: 30px;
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
