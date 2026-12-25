<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import type { Figure } from '../content/model'
import { draw, show, type Shape } from '../lib/figure'
import { t } from '../lib/language'

const props = defineProps<{
  figure: Figure
  /** Names of the parts that the learner may tap. The rows stay high after the answer, so that nothing jumps. */
  tapping?: string[]
  touch?: boolean
  /** Parts that the learner has chosen, tried in vain or found. */
  chosen?: string[]
  missed?: string[]
  found?: string[]
  /** Boxes or squares that are on, and the result once the learner may see it. */
  on?: boolean[]
  result?: string
  switching?: boolean
  /** The marker of the learner. While `moving` a tap sets its place. */
  marker?: number[]
  moving?: boolean
}>()
const emit = defineEmits<{ tap: [name: string]; toggle: [at: number]; move: [at: number[]] }>()
const slider = computed(() => (props.figure.kind === 'plot' ? props.figure.slider : undefined))
const value = ref(slider.value?.[4] ?? slider.value?.[1])
const scene = computed(() =>
  draw(props.figure, {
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
/** A finger needs more room than many parts have. A bar reacts in its whole row, so its name and its number work too. */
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
      const row = props.figure.kind === 'bars' && { x: 0, width: scene.value.width }
      return { shape, area: { ...area, ...row } }
    }),
)
/** The same name can color several parts, such as the squares of a grid. Only one of them takes the focus. */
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
/** What a screen reader says about a part that the learner can act on. */
function told(shape: Shape) {
  if (!first.value.has(shape) || !isPart(shape)) return {}
  const at = place(shape)
  const name = ('say' in shape && shape.say) || shape.name || t('Square {n}', { n: (at ?? 0) + 1 })
  if (at !== undefined)
    return { role: 'switch', tabindex: 0, 'aria-label': name, 'aria-checked': !!props.on?.[at] }
  const pressed = props.chosen && { 'aria-pressed': props.chosen.includes(shape.name!) }
  return { role: 'button', tabindex: 0, 'aria-label': name, ...pressed }
}
function act(shape: Shape) {
  if (!isPart(shape) || !tappable(shape)) return
  const at = place(shape)
  if (at === undefined) emit('tap', shape.name!)
  else emit('toggle', at)
}

const picture = ref<SVGSVGElement>()
/** A tap or a finger that slides over the figure puts the marker at the nearest place. */
function move(event: PointerEvent) {
  const { axes, width, height } = scene.value
  if (!props.moving || !axes || (event.type === 'pointermove' && !event.buttons)) return
  const frame = picture.value!.getBoundingClientRect()
  const point = [
    ((event.clientX - frame.left) / frame.width) * width,
    ((event.clientY - frame.top) / frame.height) * height,
  ]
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
  const { figure } = props
  if (figure.kind === 'line') return [[figure.from, figure.to]]
  if (figure.kind !== 'plot') return []
  return [
    [figure.x[1], figure.x[2]],
    [figure.y[1], figure.y[2]],
  ]
})
</script>

<template>
  <figure class="figure">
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
        @click="act(shape)"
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
          @keydown.enter="act(shape)"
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
