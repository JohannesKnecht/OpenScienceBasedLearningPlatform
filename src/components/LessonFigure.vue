<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import type { Figure } from '../runtime/model'
import type { Setting } from '../lib/circuit'
import { draw, show, type Shape } from '../lib/figure'
import { t } from '../lib/language'
import LessonCircuit from './LessonCircuit.vue'

const props = defineProps<{
  figure: Figure

  tapping?: string[]
  touch?: boolean

  chosen?: string[]
  missed?: string[]
  found?: string[]

  on?: boolean[]
  result?: string
  switching?: boolean

  marker?: number[]
  moving?: boolean

  open?: boolean

  shown?: Setting
}>()

const emit = defineEmits<{
  tap: [name: string]
  toggle: [at: number]
  move: [at: number[]]
  change: [setting: Setting, settled: boolean]
}>()
const figure = computed(
  () => (props.open ? props.figure : { ...props.figure, ...props.figure.after }) as Figure,
)
const slider = computed(() => (figure.value.kind === 'plot' ? figure.value.slider : undefined))
const start = computed(() => slider.value?.[4] ?? slider.value?.[1])
const value = ref(props.shown?.slider ?? start.value)
watch([start, () => props.shown], () => (value.value = props.shown?.slider ?? start.value))
const scene = computed(() =>
  draw(figure.value, {
    slider: value.value,
    on: props.on,
    result: props.result,
    marker: props.marker,
    touch: props.touch,
  }),
)
const id = useId()

type Part = Extract<Shape, { type: 'box' | 'dot' }>
const isPart = (shape: Shape): shape is Part => shape.type === 'box' || shape.type === 'dot'
function place(shape: Shape) {
  return props.switching && shape.type === 'box' ? shape.at : undefined
}
function tappable(shape: Shape) {
  if (!isPart(shape)) return false
  return place(shape) !== undefined || (!!shape.name && !!props.tapping?.includes(shape.name))
}

const hits = computed(() =>
  scene.value.shapes
    .filter(isPart)
    .filter(tappable)
    .map((shape) => {
      const [x, y, w, h] =
        shape.type === 'box'
          ? [shape.x, shape.y, shape.w, shape.h]
          : [shape.x - shape.r, shape.y - shape.r, 2 * shape.r, 2 * shape.r]
      const [width, height] = [Math.max(w, 44), Math.max(h, 44)]
      const area = { x: x + (w - width) / 2, y: y + (h - height) / 2, width, height }
      const wide = ['bars', 'time'].includes(figure.value.kind)
      const row = wide && { x: 0, width: scene.value.width }
      const part = { x, y, width: w, height: h, ...row }
      return { shape, part, area: { ...area, ...row } }
    }),
)

const first = computed(() => {
  const seen = new Set<string | number>()
  return new Set(
    scene.value.shapes.filter((shape) => {
      const key = isPart(shape) && tappable(shape) ? (place(shape) ?? shape.name!) : undefined
      return key !== undefined && !seen.has(key) && seen.add(key)
    }),
  )
})
function state(shape: Shape) {
  if (!isPart(shape) || !shape.name) return ''
  if (props.found?.includes(shape.name)) return 'found'
  if (props.chosen?.includes(shape.name)) return 'chosen'
  return props.missed?.includes(shape.name) ? 'missed' : ''
}

function told(shape: Shape) {
  if (!first.value.has(shape) || !isPart(shape)) return {}
  const at = place(shape)
  const name = ('say' in shape && shape.say) || shape.name || t('Square {n}', { n: (at ?? 0) + 1 })
  if (at !== undefined)
    return { role: 'switch', tabindex: 0, 'aria-label': name, 'aria-checked': !!props.on?.[at] }
  const pressed = props.chosen && { 'aria-pressed': props.chosen.includes(shape.name!) }
  return { role: 'button', tabindex: 0, 'aria-label': name, ...pressed }
}

function nearest(event: MouseEvent, shape: Shape) {
  const [x, y] = pointAt(event)
  const far = (at: number, from: number, size: number) => Math.max(from - at, 0, at - from - size)
  let [best, least] = [shape, Infinity]
  for (const { shape, area, part } of hits.value) {
    if (far(x, area.x, area.width) || far(y, area.y, area.height)) continue
    const distance = Math.hypot(far(x, part.x, part.width), far(y, part.y, part.height))
    if (distance < least) [best, least] = [shape, distance]
  }
  act(best)
}
function act(shape: Shape) {
  if (!isPart(shape) || !tappable(shape)) return
  const at = place(shape)
  if (at === undefined) emit('tap', shape.name!)
  else emit('toggle', at)
}

const picture = ref<SVGSVGElement>()

function pointAt(event: MouseEvent): [number, number] {
  const { width, height } = scene.value
  const frame = picture.value!.getBoundingClientRect()
  return [
    ((event.clientX - frame.left) / frame.width) * width,
    ((event.clientY - frame.top) / frame.height) * height,
  ]
}

function move(event: PointerEvent) {
  const { axes } = scene.value
  if (!props.moving || !axes || (event.type === 'pointermove' && !event.buttons)) return
  const point = pointAt(event)
  const ends = axisEnds.value
  emit(
    'move',
    axes.map(([start, end], i) => {
      const [from, to] = ends[i]!
      return from + ((point[i]! - start) / (end - start)) * (to - from)
    }),
  )
}
const axisEnds = computed((): [number, number][] => {
  const drawn = figure.value
  if (drawn.kind === 'line') return [[drawn.from, drawn.to]]
  if (drawn.kind !== 'plot') return []
  return [
    [drawn.x[1], drawn.x[2]],
    [drawn.y[1], drawn.y[2]],
  ]
})
</script>

<template>
  <LessonCircuit
    v-if="figure.kind === 'circuit'"
    v-bind="{ figure, tapping, chosen, missed, found, open, shown }"
    @tap="emit('tap', $event)"
    @change="(setting, settled) => emit('change', setting, settled)"
  />
  <figure v-else class="figure">
    <svg
      ref="picture"
      :viewBox="`0 0 ${scene.width} ${scene.height}`"
      :style="{ maxWidth: scene.width * 1.25 + 'px' }"
      :class="{ moving }"
      :role="tapping || switching ? 'group' : 'img'"
      :aria-label="t('Figure')"
      @pointerdown="move"
      @pointermove="move"
    >
      <rect
        v-for="({ shape, area }, i) in hits"
        :key="'hit' + i"
        v-bind="area"
        class="hit"
        @click="nearest($event, shape)"
      />
      <template v-for="(shape, i) in scene.shapes" :key="i">
        <path
          v-if="shape.type === 'path'"
          :d="shape.d"
          :class="['stroke', shape.tone]"
          :stroke-width="shape.width ?? 2"
          :stroke-dasharray="shape.dash ? '4 4' : undefined"
        />
        <text
          v-else-if="shape.type === 'text'"
          :x="shape.x"
          :y="shape.y"
          :font-size="shape.size"
          :text-anchor="shape.anchor"
          :class="['label', shape.tone, { bold: shape.bold, halo: shape.halo }]"
        >
          {{ shape.text }}
        </text>
        <component
          :is="shape.type === 'box' ? 'rect' : 'circle'"
          v-else
          v-bind="{
            ...(shape.type === 'box'
              ? { x: shape.x, y: shape.y, width: shape.w, height: shape.h, rx: shape.r }
              : { cx: shape.x, cy: shape.y, r: shape.r }),
            ...told(shape),
          }"
          :class="['part', shape.tone, state(shape), { tappable: tappable(shape) }]"
          @click="act(shape)"
          @keydown.enter.prevent="act(shape)"
          @keydown.space.prevent="act(shape)"
        />
      </template>
    </svg>
    <div v-if="slider" class="slider">
      <label :for="id">
        {{ slider[0] }} = <output>{{ show(value ?? 0) }}</output>
      </label>
      <input
        :id="id"
        v-model.number="value"
        type="range"
        :min="slider[1]"
        :max="slider[2]"
        :step="slider[3]"
        @input="emit('change', { slider: value }, false)"
        @change="emit('change', { slider: value }, true)"
      />
    </div>
  </figure>
</template>

<style scoped>
.figure {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  justify-items: center;
  gap: 10px;
  margin: 4px 0;
}
svg {
  width: 100%;
  height: auto;
  overflow: visible;
  --a: #cfe6d6;
  --b: #d8d3f5;
  --c: #ffe2bd;
  --d: #cfe3f4;
}
svg.moving {
  cursor: crosshair;
  touch-action: none;
}
.stroke {
  fill: none;
  stroke-linecap: round;
  stroke-linejoin: round;
  pointer-events: none;
}
.stroke.ink {
  stroke: var(--color-heading);
}
.stroke.soft {
  stroke: #879a8b;
}
.stroke.faint {
  stroke: var(--color-surface-strong);
}
.stroke.mark {
  stroke: #d9782d;
}
.stroke.a {
  stroke: var(--color-accent);
}
.stroke.b {
  stroke: #6a5acd;
}
.stroke.c {
  stroke: #d9782d;
}
.stroke.d {
  stroke: #2f7fb5;
}
.part {
  stroke: #1f3b2c33;
  stroke-width: 1.2;
}
.part.a {
  fill: var(--a);
}
.part.b {
  fill: var(--b);
}
.part.c {
  fill: var(--c);
}
.part.d {
  fill: var(--d);
}
.part.mark {
  fill: #ffc78f;
  stroke: #b9601d;
}
.part.ink {
  fill: var(--color-heading);
}
.part.faint {
  fill: var(--color-surface-subtle);
}
.part.none {
  fill: transparent;
  stroke: none;
}
.part:not(.tappable) {
  pointer-events: none;
}
.hit {
  fill: transparent;
  cursor: pointer;
}
.part.tappable {
  cursor: pointer;
  stroke: var(--color-accent);
  stroke-width: 1.8;
}
.part.tappable:hover {
  filter: brightness(0.95);
}
.part.chosen {
  fill: #dfe9ff;
  stroke: #2f5fb5;
  stroke-width: 3;
}
.part.found {
  fill: #9fd8ae;
  stroke: #17644e;
  stroke-width: 2.4;
}
.part.missed {
  fill: #ffdcc2;
  stroke: #b9601d;
}
.label {
  fill: var(--color-heading);
  pointer-events: none;
}
.label.soft {
  fill: var(--color-text-soft);
}
.bold {
  font-weight: 700;
}
.halo {
  paint-order: stroke;
  stroke: var(--color-surface);
  stroke-width: 4px;
  stroke-linejoin: round;
}
.slider {
  display: grid;
  gap: 4px;
  width: min(100%, 320px);
}
.slider label {
  font-weight: 700;
}
.slider input {
  width: 100%;
  min-height: 32px;
  accent-color: var(--color-accent);
}
</style>
