<script setup lang="ts">
import { computed } from 'vue'
import type { LessonGraphEdge, LessonGraphNode } from '../content'

type Status = 'locked' | 'ready' | 'learning' | 'mastered'
const props = defineProps<{
  nodes: LessonGraphNode[]
  edges: LessonGraphEdge[]
  statuses: Record<string, Status>
  selectedId: string
  pathIds: string[]
  targetIds: string[]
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
const rowHeight = 99
const nodeHeight = 68
const gutter = 9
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
</script>

<template>
  <div v-if="layout.length" class="map-scroll">
    <div
      class="map-layer"
      :style="{
        height: `${height}px`,
        minWidth: `${Math.max(...byLevel.map((group) => group.length)) * 92}px`,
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
            id="map-arrow"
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
          :class="{ 'on-path': edge.highlighted }"
          marker-end="url(#map-arrow)"
          vector-effect="non-scaling-stroke"
        />
      </svg>
      <button
        v-for="node in layout"
        :key="node.lessonId"
        type="button"
        class="graph-node"
        :style="{
          left: `${node.x}%`,
          top: `${node.y}px`,
          width: `min(190px, calc(${node.width}% - 10px))`,
        }"
        :class="[
          `status-${statuses[node.lessonId] ?? 'locked'}`,
          { 'on-path': path.has(node.lessonId) },
        ]"
        :aria-pressed="node.lessonId === selectedId"
        @click="emit('select', node.lessonId)"
      >
        <span>{{ node.title }}</span>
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
  overflow-x: auto;
  padding: 4px;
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
  min-height: 68px;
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
.graph-node[aria-pressed='true'] {
  background: #29563f;
  border-color: #29563f;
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
