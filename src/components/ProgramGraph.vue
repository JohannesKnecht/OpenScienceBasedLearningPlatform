<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { courseStatus, hasStudyPath, termName } from '../lib/programCourse'
import { useLearningWorkspace } from '../lib/workspace'
import { t } from '../lib/language'

type Node = {
  id: string
  title: string
  semester?: number
  requires: string[]
  lessonIds?: string[]
}
type Level = { label: string; nodes: Node[] }
const props = defineProps<{ fieldId: string; courseId?: string }>()
const emit = defineEmits<{ select: [id: string] }>()
const { catalog, progress } = useLearningWorkspace()
const viewport = ref<HTMLElement>()
const board = ref<HTMLElement>()
const selection = ref(props.courseId ?? '')
const lines = ref<{ d: string; long: boolean }[]>([])
const modules = computed(() =>
  (catalog.curriculum.degreeModules ?? []).filter((unit) => unit.fieldId === props.fieldId),
)
const track = computed(() => catalog.getTrack(props.fieldId))
function levelName(semester?: number) {
  if (semester === undefined) return t('Available courses')
  const bachelorSemesters = track.value?.bachelorSemesters
  if (bachelorSemesters === undefined) return termName(!!track.value?.grades, semester)
  return semester <= bachelorSemesters
    ? `${t('Bachelor')} · ${termName(false, semester)}`
    : `${t('Master')} · ${termName(false, semester - bachelorSemesters)}`
}
const levels = computed(() => {
  const field = track.value
  const studyPath = hasStudyPath(catalog, props.fieldId)
  const terms = new Map<number | undefined, Node[]>()
  function add(item: Node) {
    if (!terms.has(item.semester)) terms.set(item.semester, [])
    terms.get(item.semester)!.push(item)
  }
  if (field || modules.value.length) {
    const ids = new Set([...(field?.courseIds ?? []), ...modules.value.flatMap((m) => m.requires)])
    for (const id of ids) {
      const course = catalog.getCourse(id)
      if (!course) continue
      const lessonIds = catalog.getOrderedCourseLessons(id).map((lesson) => lesson.id)
      // Course prerequisites are available before individual lessons are published.
      const requires = new Set(course.foundations?.filter((prior) => prior !== id && ids.has(prior)))
      for (const lesson of lessonIds) {
        for (const prior of catalog.getLessonGraphPredecessors(lesson)) {
          const owner = catalog.getModule(prior.moduleId)?.courseId
          if (owner && owner !== id && ids.has(owner)) requires.add(owner)
        }
      }
      add({
        id,
        title: course.title,
        semester: field?.grades?.[id] ?? (studyPath ? field?.semesters?.[id] : undefined),
        requires: [...requires],
        lessonIds,
      })
    }
  }
  modules.value.forEach(add)
  return [...terms]
    .sort(([a], [b]) => (a ?? -1) - (b ?? -1))
    .map(([semester, nodes]) => ({
      label: levelName(semester),
      nodes,
    }))
})
const nodes = computed(() => levels.value.flatMap((level) => level.nodes))
const current = computed(() => nodes.value.find((item) => item.id === selection.value))
const visible = computed<Level[]>(() => {
  const item = current.value
  if (!item) return levels.value
  return [
    {
      label: t('Builds on'),
      nodes: nodes.value.filter((other) => item.requires.includes(other.id)),
    },
    { label: levelName(item.semester), nodes: [item] },
    {
      label: t('Used directly by'),
      nodes: nodes.value.filter((other) => other.requires.includes(item.id)),
    },
  ].filter((group) => group.nodes.length)
})
const planned = (node: Node) =>
  node.lessonIds
    ? node.lessonIds.length > 0 && node.lessonIds.every(progress.isTargetLesson)
    : (progress.progressState.selectedModules?.includes(node.id) ?? false)
const studied = (node: Node) => {
  if (node.lessonIds)
    return (
      !catalog.getCourse(node.id)?.laterCount &&
      node.lessonIds.length > 0 &&
      node.lessonIds.every((id) => progress.getLessonState(id) === 'mastered')
    )
  const course = modules.value.find((m) => m.id === node.id)
  return course && courseStatus(course, progress.progressState).done
}
function toggle(node: Node) {
  if (node.lessonIds) progress.toggleSelection(node.lessonIds)
  else progress.toggleModule(node.id)
}

function draw() {
  const layer = board.value
  if (!layer) return
  const boxes = new Map(
    Array.from(
      layer.querySelectorAll<HTMLElement>('[data-node]'),
      (el) =>
        [
          el.dataset.node!,
          {
            x: el.offsetLeft + el.offsetWidth / 2,
            top: el.offsetTop,
            bottom: el.offsetTop + el.offsetHeight,
          },
        ] as const,
    ),
  )
  const half = layer.clientWidth / 2
  const focus = current.value?.id
  const edges = []
  for (const item of nodes.value) {
    const end = boxes.get(item.id)
    if (!end) continue
    for (const id of item.requires) {
      const start = boxes.get(id)
      if (!start || (focus && focus !== id && focus !== item.id)) continue

      if (start.top === end.top) {
        const rail = Math.max(start.bottom, end.bottom) + 15
        edges.push({
          d: `M${start.x} ${start.bottom} V${rail} H${end.x} V${end.bottom}`,
          long: false,
        })
        continue
      }
      const [above, below] = start.top < end.top ? [start, end] : [end, start]
      const x = above.x,
        y = above.bottom,
        u = below.x,
        v = below.top
      const mid = (y + v) / 2
      const long = v - y > 80

      const left = x + u < 2 * half
      const rail = left ? 8 : 2 * half - 8
      const turn = left ? -7 : 7
      const d = long
        ? [
            `M${x} ${y} v6 q0 7 ${turn} 7 H${rail - turn} q${turn} 0 ${turn} 7`,
            `V${v - 20} q0 7 ${-turn} 7 H${u + turn} q${-turn} 0 ${-turn} 7 v6`,
          ].join(' ')
        : `M${x} ${y} C${x} ${mid + 12},${u} ${mid - 12},${u} ${v}`
      edges.push({ d, long })
    }
  }
  lines.value = edges.sort((a, b) => Number(b.long) - Number(a.long))
}
let observer: ResizeObserver | undefined
onMounted(() => {
  if (typeof ResizeObserver !== 'undefined' && board.value) {
    observer = new ResizeObserver(draw)
    observer.observe(board.value)
  }
  draw()
  if (current.value) positionSelection()
})
onUnmounted(() => observer?.disconnect())
watch(visible, draw, { flush: 'post' })
let returnTop = 0
let origin = ''
function escape(event: KeyboardEvent) {
  if (!current.value) return
  event.preventDefault()
  void inspect('')
}
async function inspect(id: string) {
  if (!current.value) {
    returnTop = viewport.value?.scrollTop ?? 0
    origin = id
  }
  selection.value = id === selection.value ? '' : id
  emit('select', selection.value)
  await nextTick()
  positionSelection()
}
function positionSelection() {
  const focusId = selection.value || origin
  const target = Array.from(
    board.value?.querySelectorAll<HTMLButtonElement>('[data-node]') ?? [],
  ).find((el) => el.dataset.node === focusId)
  target?.focus({ preventScroll: true })
  const view = viewport.value
  if (!view) return
  view.scrollTop =
    selection.value && target
      ? target.offsetTop + (target.offsetHeight - view.clientHeight) / 2
      : returnTop
}
watch([() => props.fieldId, () => props.courseId], async ([field, course], [previousField]) => {
  if (field === previousField && course === selection.value) return
  selection.value = course ?? ''
  if (field !== previousField) {
    origin = ''
    returnTop = 0
  }
  await nextTick()
  positionSelection()
})
</script>

<template>
  <section class="program-graph panel" :aria-label="t('Course map')" @keydown.esc="escape">
    <div class="bar">
      <button v-if="current" type="button" class="back" @click="inspect('')">
        <span aria-hidden="true">←</span> {{ t('All courses') }}
      </button>
      <span v-else
        >{{ t('Select a course')
        }}<span class="hint">{{ ' ' + t('to see its connections') }}</span></span
      >
      <span class="legend"><i></i> {{ t('In plan') }} <i></i> {{ t('Studied') }}</span>
    </div>
    <div class="map" ref="viewport">
      <div class="board" ref="board" :class="{ focused: current }">
        <svg aria-hidden="true" class="links">
          <path v-for="(edge, i) in lines" :key="i" :d="edge.d" :class="{ long: edge.long }" />
        </svg>
        <section v-for="group in visible" :key="group.label">
          <h3>{{ group.label }}</h3>
          <div class="row">
            <button
              type="button"
              v-for="node in group.nodes"
              :key="node.id"
              :data-node="node.id"
              :aria-pressed="current?.id === node.id"
              :class="{
                planned: planned(node),
                studied: studied(node),
              }"
              @click="inspect(node.id)"
            >
              {{ node.title }}
              <span v-if="studied(node)" class="badge" :aria-label="t('Studied')">✓</span>
              <span v-else-if="planned(node)" class="badge" :aria-label="t('In plan')">+</span>
            </button>
          </div>
        </section>
      </div>
    </div>
    <aside v-if="current" :aria-label="t('Selected course')">
      <strong aria-live="polite">{{ current.title }}</strong>
      <div class="actions">
        <RouterLink
          class="ui-button primary"
          :to="
            current.lessonIds
              ? { name: 'course', params: { courseId: current.id }, query: { field: fieldId } }
              : { name: 'module', params: { id: current.id } }
          "
          >{{ t('Open course') }}</RouterLink
        >
        <button
          type="button"
          class="ui-button"
          :aria-pressed="planned(current)"
          @click="toggle(current)"
        >
          {{ planned(current) ? t('Remove') : t('Add to plan') }}
        </button>
      </div>
    </aside>
  </section>
</template>

<style scoped>
.program-graph {
  min-height: 0;
  min-width: 0;
  height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  container-type: inline-size;
}
.bar,
aside,
.actions,
.legend,
.back {
  display: flex;
  align-items: center;
  gap: 10px;
}
.bar,
aside {
  justify-content: space-between;
  padding: 0 16px;
  min-height: 48px;
  flex-wrap: wrap;
  flex: none;
}
.bar {
  color: var(--color-text-soft);
  border-bottom: 1px solid var(--color-border);
  font-size: 13px;
}
.back {
  background: none;
  border: none;
  font-weight: 740;
  color: var(--color-accent);
  padding: 0;
  min-height: 44px;
}
.back span {
  font-size: 20px;
}
.legend {
  gap: 6px;
  font-size: 12px;
}
.legend i {
  width: 11px;
  height: 11px;
  border-radius: 50%;
  background: #2863b2;
}
.legend i + i {
  background: #17644e;
  margin-left: 6px;
}
.map {
  min-height: 0;
  flex: 1;
  overflow: auto;
  overscroll-behavior: contain;
  background-color: #f4faf6;
  background-image: radial-gradient(#bed9cc80 0.8px, transparent 1px);
  background-size: 17px 17px;
}
.board {
  --columns: 3;
  --gap: clamp(10px, 2.4cqw, 26px);
  position: relative;
  max-width: 860px;
  margin: auto;
  padding: 0 20px 30px;
}
.links {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  fill: none;
  stroke: #488c74;
  stroke-width: 2;
  stroke-linejoin: round;
}
.links .long {
  stroke: #b8d5c9;
  stroke-width: 1.6;
}
.focused .links path {
  stroke: #268267;
  stroke-width: 2.6;
}
h3 {
  position: relative;
  color: #325447;
  font-size: 11px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  display: table;
  margin: 0 auto;
  border-radius: 15px;
  background: #e4f2e9;
  box-shadow: 0 0 0 4px #f4faf6;
  padding: 5px 11px;
}
.board section {
  padding: 19px 0 0;
}
.row {
  display: flex;
  flex-wrap: wrap;
  gap: 30px var(--gap);
  justify-content: center;
  margin-top: 19px;
}
.row button {
  position: relative;
  flex: 0 0 calc((100% + var(--gap)) / var(--columns) - var(--gap));
  border: 1.5px solid #7eb19d;
  border-radius: 15px;
  background: #fff;
  color: #173b31;
  font-weight: 710;
  line-height: 1.35;
  min-height: 66px;
  padding: 12px 9px;
  font-size: 14px;
  box-shadow: 0 3px 0 #c6ded2;
  hyphens: auto;
  overflow-wrap: break-word;
  min-width: 0;
}
.row .planned {
  background: #e8f1ff;
  color: #204d88;
  border-color: #2863b2;
}
.row .studied {
  background: #dbf4e3;
  border-color: #17644e;
}
.badge {
  position: absolute;
  top: -7px;
  right: 6px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  color: #fff;
  background: #2863b2;
}
.studied .badge {
  background: #17644e;
}
.row button:hover {
  border-color: #085942;
}
.row [aria-pressed='true'] {
  background: #105342;
  border-color: #105342;
  color: white;
  box-shadow: 0 3px 0 #062e25;
}
aside {
  border-top: 1px solid var(--color-border);
  padding-block: 11px;
  max-height: 44%;
  overflow: auto;
}
aside strong {
  font-size: 16px;
  line-height: 1.3;
  overflow-wrap: anywhere;
  flex: 1 1 200px;
}
.actions {
  flex-wrap: wrap;
}
@container (max-width:530px) {
  .board {
    --columns: 2;
    padding-inline: 16px;
  }
  .row button {
    font-size: 13px;
    padding: 11px 6px;
  }
  .bar,
  aside {
    padding-inline: 10px;
  }
  .hint {
    display: none;
  }
  .bar {
    font-size: 12px;
  }
  .legend {
    font-size: 11px;
  }
  aside strong {
    font-size: 14px;
  }
  .actions {
    width: 100%;
    gap: 6px;
  }
  .actions .ui-button {
    flex: 1;
    padding-inline: 6px;
    font-size: 13px;
  }
}
@container (max-width:275px) {
  .board {
    --columns: 1;
  }
  .legend {
    display: none;
  }
}
</style>
