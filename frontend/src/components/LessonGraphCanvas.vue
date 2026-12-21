<script setup lang="ts">
import { computed, onMounted, ref, useId, watch } from 'vue'
import type { LessonGraphEdge, LessonGraphNode } from '../content'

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

const byLevel = computed(() => {
  const groups = new Map<number, LessonGraphNode[]>()
  for (const node of props.nodes) {
    const group = groups.get(node.level) ?? []
    group.push(node)
    groups.set(node.level, group)
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a - b)
    .map(([, group]) => group.sort((a, b) => a.order - b.order))
})
const rowHeight = 100
const nodeHeight = 70
const gutter = 10
const nodeSpan = 126
const arrowId = `lesson-arrow-${useId()}`
const board = ref<HTMLElement>()
const focus = computed(() => (props.focusIds ? new Set(props.focusIds) : null))
const boardWidth = computed(
  () => Math.max(0, ...byLevel.value.map((group) => group.length)) * nodeSpan,
)
const layout = computed(() =>
  byLevel.value.flatMap((group, rank) =>
    group.map((node, column) => ({
      ...node,
      x: ((column + 0.5) * 100) / group.length,
      width: 100 / group.length,
      y: rank * rowHeight + gutter,
    })),
  ),
)
const height = computed(() => (byLevel.value.length - 1) * rowHeight + nodeHeight + gutter * 2)
const positions = computed(() => new Map(layout.value.map((node) => [node.lessonId, node])))
const path = computed(() => new Set(props.pathIds))
const activeEdges = computed(() =>
  props.edges.flatMap((edge) => {
    const from = positions.value.get(edge.fromLessonId)
    const to = positions.value.get(edge.toLessonId)
    if (!from || !to) return []
    const a = from.y + nodeHeight
    const b = to.y
    const mid = (a + b) / 2
    return [
      {
        id: edge.id,
        d: `M ${from.x * 10} ${a} C ${from.x * 10} ${mid}, ${to.x * 10} ${mid}, ${to.x * 10} ${b - 3}`,
        highlighted: path.value.has(from.lessonId) && path.value.has(to.lessonId),
        context: Boolean(
          focus.value && (!focus.value.has(from.lessonId) || !focus.value.has(to.lessonId)),
        ),
      },
    ]
  }),
)
function revealSelection(): void {
  const scroller = board.value
  const node = Array.from(scroller?.querySelectorAll<HTMLButtonElement>('.graph-node') ?? []).find(
    (button) => button.dataset.lessonId === props.selectedId,
  )
  if (!scroller || !node || !scroller.clientWidth || !scroller.clientHeight) return
  const viewport = scroller.getBoundingClientRect()
  const bounds = node.getBoundingClientRect()
  const margin = 6
  const x =
    bounds.left < viewport.left + margin
      ? bounds.left - viewport.left - margin
      : Math.max(0, bounds.right - viewport.right + margin)
  const y =
    bounds.top < viewport.top + margin
      ? bounds.top - viewport.top - margin
      : Math.max(0, bounds.bottom - viewport.bottom + margin)
  if (x || y) scroller.scrollBy({ left: x, top: y })
}
onMounted(revealSelection)
watch(() => props.selectedId, revealSelection, { flush: 'post' })

const labels: Record<Status, string> = {
  locked: 'Locked',
  ready: 'Ready',
  learning: 'In progress',
  mastered: 'Mastered',
}
</script>

<template>
  <div
    v-if="layout.length"
    ref="board"
    class="map-scroll"
    role="region"
    aria-label="Scrollable knowledge graph"
    tabindex="0"
  >
    <div
      class="map-layer"
      :style="{
        height: `${height}px`,
        minWidth: `${boardWidth}px`,
      }"
      role="group"
      aria-label="Connected lessons"
    >
      <svg
        class="map-arrows"
        :viewBox="`0 0 1000 ${height}`"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <marker
            :id="arrowId"
            viewBox="0 0 14 14"
            refX="10"
            refY="7"
            markerWidth="7"
            markerHeight="7"
            orient="auto-start-reverse"
          >
            <path d="M2 2l8 5-8 5" fill="none" stroke="#71917c" stroke-width="2" />
          </marker>
        </defs>
        <path
          v-for="edge in activeEdges"
          :key="edge.id"
          :d="edge.d"
          :data-edge-id="edge.id"
          :class="{ 'on-path': edge.highlighted, 'context-edge': edge.context }"
          :marker-end="`url(#${arrowId})`"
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
          top: `${node.y}px`,
          width: `min(176px, calc(${node.width}% - 10px))`,
        }"
        :class="[
          `status-${statuses[node.lessonId] ?? 'locked'}`,
          {
            'on-path': path.has(node.lessonId),
            'focus-node': focus?.has(node.lessonId),
            'context-node': focus && !focus.has(node.lessonId),
          },
        ]"
        :aria-pressed="node.lessonId === selectedId"
        @click="emit('select', node.lessonId)"
      >
        <span class="node-title">{{ node.title }}</span>
        <span v-if="focus && !focus.has(node.lessonId)" class="sr-note"
          >Outside focused course</span
        >
        <small
          >{{ labels[statuses[node.lessonId] ?? 'locked']
          }}<span v-if="targetIds.includes(node.lessonId)"> · Goal</span></small
        >
      </button>
    </div>
  </div>
</template>

<style scoped>
.map-scroll {
  overflow: auto;
  max-height: min(60vh, 590px);
  max-height: min(60dvh, 590px);
  overscroll-behavior-x: contain;
  padding: 5px;
  border: 1px solid var(--color-border);
  border-radius: 12px;
  background: #f8faf6;
  scrollbar-color: #9eb4a1 #f5f8f2;
}
.map-layer {
  position: relative;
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
  stroke: #9eb4a1;
  stroke-width: 1.65px;
}
.map-arrows > path.context-edge {
  stroke: #b6c4b8;
  stroke-dasharray: 4 3;
}
.map-arrows > path.on-path {
  stroke: #35644c;
  stroke-width: 2.5px;
}
.graph-node {
  position: absolute;
  display: grid;
  align-content: center;
  justify-items: center;
  gap: 2px;
  min-height: 70px;
  height: 70px;
  transform: translateX(-50%);
  border: 1px solid #b6cbb9;
  border-radius: 12px;
  padding: 4px;
  color: var(--color-heading);
  background: white;
  font-size: 13px;
  font-weight: 690;
  line-height: 1.2;
  text-wrap: balance;
  overflow-wrap: anywhere;
}
.sr-note {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}
.node-title {
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.graph-node small {
  color: var(--color-text-muted);
  font-weight: 550;
  font-size: 10px;
}
.graph-node:hover,
.graph-node.on-path {
  border-color: #6d9479;
}
.graph-node.status-locked {
  background: #f1f3ed;
}
.graph-node.status-mastered {
  background: #e2eee3;
}
.graph-node.context-node {
  border-style: dashed;
  border-color: #a4b0a5;
  color: #526457;
  background: #f4f6f1;
}
.graph-node.focus-node {
  border-color: #6f9579;
}
.graph-node[aria-pressed='true'] {
  background: #29563f;
  border-color: #29563f;
  border-style: solid;
  color: #fff;
  box-shadow: 0 2px 6px #19382826;
}
.graph-node[aria-pressed='true'] small {
  color: #e2f1e4;
}
@media (max-width: 530px) {
  .graph-node {
    font-size: 12px;
    border-radius: 8px;
  }
  .graph-node small {
    font-size: 9px;
  }
}
</style>
