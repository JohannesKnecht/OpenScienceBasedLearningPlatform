<script setup lang="ts">
import { computed, useId } from 'vue'
import { reading, WIDTH } from '../lib/circuitScene'
import { textWidth } from '../lib/labels'
import { t } from '../lib/language'

export interface Lane {
  name: string
  unit: string

  most: number
  least: number
  values: number[]
}
const props = defineProps<{
  lanes: Lane[]

  times: number[]
  span: number

  at: number
  numbers: boolean
}>()
const id = useId()
const [LEFT, RIGHT, HIGH, GAP] = [12, 308, 40, 30]
const colours = ['#ffd95e', '#7fd8ff', '#c9b6ff']
const end = computed(() => Math.max(props.span, props.times[props.times.length - 1] ?? 0))
const start = computed(() => end.value - props.span)
const x = (time: number) => LEFT + ((time - start.value) / props.span) * (RIGHT - LEFT)
const height = computed(() => props.lanes.length * (HIGH + GAP) + 20)
const rows = computed(() =>
  props.lanes.map(({ name, unit, most, least, values }, i) => {
    const top = 26 + i * (HIGH + GAP)
    const y = (value: number) =>
      top + (1 - (Math.max(least, Math.min(most, value)) - least) / (most - least)) * HIGH
    const points = props.times.flatMap((time, k) =>
      time >= start.value ? [`${x(time).toFixed(1)} ${y(values[k]!).toFixed(1)}`] : [],
    )
    let now = props.times.findIndex((time) => time >= props.at - 1e-6)
    if (now < 0) now = props.times.length - 1
    const value = values[now] ?? 0
    return {
      name,
      top,
      zero: y(0),
      line: points.length > 1 ? 'M' + points.join('L') : '',
      colour: colours[i % colours.length],
      y: y(value),
      text: `${reading(value)} ${unit}`,
    }
  }),
)

const marks = computed(() => {
  const step = props.span > 12 ? 5 : 1
  const first = Math.ceil(start.value / step - 1e-9)
  const last = Math.floor(end.value / step + 1e-9)
  return Array.from({ length: Math.max(0, last - first + 1) }, (_, i) => (first + i) * step)
})
</script>

<template>
  <svg class="strip" :viewBox="`0 0 ${WIDTH} ${height}`" role="img" :aria-labelledby="id">
    <title :id="id">
      {{ rows.map(({ name, text }) => `${name}: ${text}`).join(', ') }}
    </title>
    <rect :width="WIDTH" :height="height" rx="14" class="ground" />
    <g v-for="time in marks" :key="time">
      <path class="mark" :d="`M${x(time)} 22V${height - 20}`" />
      <text
        v-if="x(time) < RIGHT - textWidth(t('{n} s', { n: time }), 11) / 2"
        class="time"
        :x="x(time)"
        :y="height - 6"
      >
        {{ t('{n} s', { n: time }) }}
      </text>
    </g>
    <g v-for="(row, i) in rows" :key="i">
      <text class="name" :x="LEFT" :y="row.top - 9">{{ row.name }}</text>
      <text v-if="numbers" class="value" :x="RIGHT" :y="row.top - 9" :fill="row.colour">
        {{ row.text }}
      </text>
      <path class="zero" :d="`M${LEFT} ${row.zero}H${RIGHT}`" />
      <path class="curve" :d="row.line" :stroke="row.colour" />
      <circle v-if="row.line" :cx="x(at)" :cy="row.y" r="4.5" :fill="row.colour" />
    </g>
    <path class="now" :d="`M${x(at)} 22V${height - 20}`" />
  </svg>
</template>

<style scoped>
.strip {
  width: 100%;
  max-width: 440px;
  height: auto;
  font-family: inherit;
}
.ground {
  fill: #10211a;
}
.mark {
  stroke: #ffffff14;
  stroke-width: 1;
}
.zero {
  stroke: #7d9b8f;
  stroke-width: 1.2;
}
.curve {
  fill: none;
  stroke-width: 2.6;
  stroke-linejoin: round;
  stroke-linecap: round;
}
.now {
  stroke: #ffffff66;
  stroke-width: 1.2;
}
.name,
.value {
  fill: #e6f1ea;
  font-size: 12.5px;
  font-weight: 600;
}
.value {
  text-anchor: end;
  font-variant-numeric: tabular-nums;
}
.time {
  fill: #a9bdb3;
  font-size: 11px;
  text-anchor: middle;
}
</style>
