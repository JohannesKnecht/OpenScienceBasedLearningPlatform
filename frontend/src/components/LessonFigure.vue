<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import type { Figure } from '../content/model'
import { draw, show, type Shape } from '../lib/figure'
import { t } from '../lib/language'

const props = defineProps<{
  figure: Figure
  /** The learner may tap a part with a name. */
  tapping?: boolean
  /** Parts that the learner has already tried, and the right one after it was found. */
  missed?: string[]
  found?: string
}>()
const emit = defineEmits<{ tap: [name: string] }>()
const slider = computed(() => (props.figure.kind === 'plot' ? props.figure.slider : undefined))
const value = ref(slider.value?.[4] ?? slider.value?.[1])
const scene = computed(() => draw(props.figure, value.value))
const id = useId()

type Part = Extract<Shape, { type: 'box' | 'dot' }>
function tappable(shape: Shape): shape is Part & { name: string } {
  return !!props.tapping && (shape.type === 'box' || shape.type === 'dot') && !!shape.name
}
/** The same name can color several parts, such as the squares of a grid. Only one of them takes the focus. */
const first = computed(() => {
  const seen = new Set<string>()
  return new Set(
    scene.value.shapes.filter(
      (shape) => tappable(shape) && !seen.has(shape.name) && seen.add(shape.name),
    ),
  )
})
function state(shape: Shape) {
  if (!('name' in shape) || !shape.name) return ''
  if (props.found === shape.name) return 'found'
  return props.missed?.includes(shape.name) ? 'missed' : ''
}
</script>

<template>
  <figure class="figure">
    <svg
      :viewBox="`0 0 ${scene.width} ${scene.height}`"
      :style="{ maxWidth: scene.width * 1.25 + 'px' }"
      :role="tapping ? 'group' : 'img'"
      :aria-label="t('Figure')"
    >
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
          v-bind="
            shape.type === 'box'
              ? { x: shape.x, y: shape.y, width: shape.w, height: shape.h, rx: shape.r }
              : { cx: shape.x, cy: shape.y, r: shape.r }
          "
          :class="['part', shape.tone, state(shape), { tappable: tappable(shape) }]"
          :role="first.has(shape) ? 'button' : undefined"
          :tabindex="first.has(shape) ? 0 : undefined"
          :aria-label="first.has(shape) ? shape.name : undefined"
          @click="tappable(shape) && emit('tap', shape.name)"
          @keydown.enter="tappable(shape) && emit('tap', shape.name)"
          @keydown.space.prevent="tappable(shape) && emit('tap', shape.name)"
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
.part.tappable {
  cursor: pointer;
  stroke: var(--color-accent);
  stroke-width: 1.8;
}
.part.tappable:hover {
  filter: brightness(0.95);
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
