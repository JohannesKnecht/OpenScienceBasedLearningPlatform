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
  return [...groups.entries()].sort(([a], [b]) => a - b).map(([, group]) => group)
})
const height = computed(() => Math.max(1, byLevel.value.length) * 100)
const layout = computed(() => {
  const point = new Map<string, number>()
  const maxColumns = Math.max(1, ...byLevel.value.map((group) => group.length))
  const step = 100 / maxColumns
  const side = step / 2
  return byLevel.value.flatMap((group, rank) => {
    const ordered = group
      .map((node) => {
        const parentX = node.prerequisiteLessonIds.flatMap((id) => {
          const x = point.get(id)
          return x === undefined ? [] : [x]
        })
        return {
          ...node,
          preferred: parentX.length ? parentX.reduce((a, b) => a + b, 0) / parentX.length : 50,
        }
      })
      .sort((a, b) => a.preferred - b.preferred || a.order - b.order)
    const span = (ordered.length - 1) * step
    const centre = ordered.reduce((sum, node) => sum + node.preferred, 0) / ordered.length
    const start = Math.min(100 - side - span, Math.max(side, centre - span / 2))
    return ordered.map((node, column) => {
      const x = start + step * column
      point.set(node.lessonId, x)
      return { ...node, x, y: rank * 100 + 50, hitWidth: step }
    })
  })
})
const positions = computed(() => new Map(layout.value.map((node) => [node.lessonId, node])))
const path = computed(() => new Set(props.pathIds))
const focus = computed(() => (props.focusIds ? new Set(props.focusIds) : null))
const edges = computed(() =>
  props.edges.flatMap((edge) => {
    const from = positions.value.get(edge.fromLessonId)
    const to = positions.value.get(edge.toLessonId)
    if (!from || !to) return []
    const middle = (from.y + to.y) / 2
    return [
      {
        id: edge.id,
        d: `M ${from.x * 10} ${from.y} C ${from.x * 10} ${middle}, ${to.x * 10} ${middle}, ${to.x * 10} ${to.y}`,
        highlighted: path.value.has(from.lessonId) && path.value.has(to.lessonId),
        context: Boolean(
          focus.value && (!focus.value.has(from.lessonId) || !focus.value.has(to.lessonId)),
        ),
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
  <div
    v-if="layout.length"
    class="map-overview"
    role="group"
    aria-label="Complete knowledge graph"
    :style="{ '--graph-rows': byLevel.length }"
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
        '--hit-width': `${node.hitWidth}%`,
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
      :title="node.title"
      @click="emit('select', node.lessonId)"
    >
      <span class="graph-dot" aria-hidden="true"
        ><span v-if="statuses[node.lessonId] === 'mastered'">✓</span></span
      >
    </button>
  </div>
</template>

<style scoped>
.map-overview {
  position: relative;
  width: 100%;
  min-width: 0;
  height: min(calc(var(--graph-rows) * 3.15rem), 51svh);
  background: #f7faf6;
  background-image: radial-gradient(#abbdad45 0.7px, transparent 0.7px);
  background-size: 15px 15px;
  border: 1px solid #e1ebe0;
  border-radius: 17px;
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
  stroke: #9eb4a3;
  stroke-width: 1.15px;
}
.map-arrows > path.context-edge {
  stroke: #cfd9cf;
  stroke-dasharray: 2 3;
}
.map-arrows > path.on-path {
  stroke: #367153;
  stroke-width: 1.9px;
}
.graph-node {
  position: absolute;
  display: grid;
  place-items: center;
  width: min(52px, var(--hit-width));
  height: min(44px, calc(51svh / var(--graph-rows)));
  transform: translate(-50%, -50%);
  background: transparent;
  padding: 0;
  border: 0;
  border-radius: 14px;
  cursor: pointer;
}
.graph-dot {
  display: grid;
  place-content: center;
  width: 15px;
  height: 15px;
  border-radius: 50%;
  border: 1.5px solid #73937a;
  background: #eff5ee;
  color: white;
  font: 10px/1 system-ui;
  box-shadow: 0 0 0 2px #f7faf6;
}
.graph-node.context-node .graph-dot {
  border-color: #9faea1;
  background: #f8faf6;
}
.graph-node.status-ready:not(.context-node) .graph-dot,
.graph-node.status-learning:not(.context-node) .graph-dot {
  border-color: #517d5e;
  background: #b7d4be;
}
.graph-node.status-mastered:not(.context-node) .graph-dot {
  border-color: #367153;
  background: #367153;
}
.graph-node.is-goal .graph-dot {
  outline: 1.5px dashed #5e6d52;
  outline-offset: 3px;
}
.graph-node.on-path .graph-dot {
  border-color: #386e51;
}
.graph-node:hover .graph-dot,
.graph-node[aria-pressed='true'] .graph-dot {
  width: 20px;
  height: 20px;
  background: #29563f;
  border-color: #29563f;
  box-shadow:
    0 0 0 2px #f7faf6,
    0 0 0 4px #29563f80;
}
.graph-node[aria-pressed='true'] {
  z-index: 1;
}
@media (min-width: 901px) {
  .map-overview {
    height: min(calc(var(--graph-rows) * 4.7rem), 64svh);
  }
}
@media (orientation: landscape) and (max-height: 480px) {
  .map-overview {
    height: calc(var(--graph-rows) * 2.45rem);
  }
}
</style>
