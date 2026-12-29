<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, onUpdated, ref, shallowRef, useId, watch } from 'vue'
import type { Circuit, CircuitView, Place } from '../runtime/model'
import {
  at,
  BRIGHT,
  COUNTING,
  counted,
  equipped,
  probed,
  RATE,
  shows,
  sizeIn,
  works,
  type Full,
  type Setting,
  type Working,
} from '../lib/circuit'
import { lives } from '../lib/circuitClock'
import { describeCircuit } from '../lib/circuitDescription'
import { levels, plan, reading, spread, THINGS, tracks, WIDTH } from '../lib/circuitScene'
import { t } from '../lib/language'
import CircuitPart from './CircuitPart.vue'

const props = defineProps<{
  figure: Circuit
  setting: Required<Setting>
  working: Working
  full: Full

  hidden: boolean

  playing: boolean
  held: number

  upright: boolean
  tapping?: string[]
  chosen?: string[]
  missed?: string[]
  found?: string[]
}>()

const emit = defineEmits<{ act: [kind: string, name: string]; tick: [seconds: number] }>()

const id = useId()
const circuit = computed(() => equipped(props.figure, props.setting.put))
const sees = (view: CircuitView) => !!props.figure.show?.includes(view)
const tilt = ref(0)
const heights = shallowRef(new Map(props.working.volts))
const scene = computed(() =>
  plan(props.figure, props.setting, { tilt: tilt.value, volts: heights.value }),
)

const volts = computed(() =>
  [...props.working.volts].flatMap(([place, v]) => (props.working.loose.has(place) ? [] : [v])),
)
const highest = computed(() => Math.max(...volts.value, 0))
const lowest = computed(() => Math.min(...volts.value, 0))

const STOPS = [
  [63, 117, 232],
  [58, 186, 172],
  [255, 205, 74],
] as const
function shade(volts: number) {
  const range = highest.value - lowest.value
  const share = range > 1e-9 ? Math.max(0, Math.min(1, (volts - lowest.value) / range)) : 0
  const [low, high] = share < 0.5 ? [STOPS[0], STOPS[1]] : [STOPS[1], STOPS[2]]
  const part = share < 0.5 ? share * 2 : share * 2 - 1
  return `rgb(${low.map((c, i) => Math.round(c + (high[i]! - c) * part)).join()})`
}
const coloured = computed(() => !props.hidden && (sees('volts') || sees('heights')))
function colour(place: Place) {
  if (!coloured.value || props.working.loose.has(at(place))) return undefined
  return shade(props.working.volts.get(at(place))!)
}
const long = (kind: string, gap: number) =>
  kind === 'switch' ? 16 : ['battery', 'capacitor'].includes(kind) && sees('signs') ? 4 : gap - 1

const lines = computed(() =>
  props.working.pieces.flatMap(({ part, from, to }) => {
    const [[x, y], [u, v]] = [scene.value.place(from), scene.value.place(to)]
    if (part === undefined) return [{ x, y, u, v, colour: colour(from) }]
    const { kind, gap } = scene.value.parts[part]!
    const way = Math.hypot(u - x, v - y)
    const share = Math.max(0, way / 2 - long(kind, gap)) / way
    const [dx, dy] = [(u - x) * share, (v - y) * share]
    return [
      { x, y, u: x + dx, v: y + dy, colour: colour(from) },
      { x: u - dx, y: v - dy, u, v, colour: colour(to) },
    ]
  }),
)
const corners = (points: [number, number][]) => points.map((point) => point.join()).join(' ')

const walls = computed(() => {
  if (tilt.value < 0.02) return []
  const { place, ground, parts } = scene.value
  return props.working.pieces
    .map(({ part, from, to }) => {

      const slope = Math.abs(props.working.volts.get(at(from))! - props.working.volts.get(at(to))!)
      const plain = part === undefined || (slope < 1e-6 && parts[part]!.kind !== 'gap')
      return {
        points: corners([place(from), place(to), ground(to), ground(from)]),
        base: corners([ground(from), ground(to)]),
        colour: plain ? colour(from) : '#cfe0d6',
        strength: (plain ? 0.3 : 0.12) * tilt.value,
        depth: from[1] + to[1],
      }
    })
    .sort((a, b) => b.depth - a.depth)
})

const knots = computed(() => {
  const ends = props.working.pieces.flatMap(({ from, to }) => [from, to])
  const count = new Map<string, number>()
  for (const place of ends) count.set(at(place), (count.get(at(place)) ?? 0) + 1)
  const seen = new Set<string>()
  return ends.flatMap((place) => {
    if (count.get(at(place))! < 3 || seen.has(at(place))) return []
    seen.add(at(place))
    const [x, y] = scene.value.place(place)
    return [{ x, y, colour: colour(place) }]
  })
})
const numbers = computed(() =>
  sees('levels') && !props.hidden
    ? levels(circuit.value, props.working, scene.value)
    : { labels: [], numbers: new Map<string, string>() },
)

const level = (i: number) =>
  props.hidden || !works(props.working, i) ? 0 : Math.min(1.6, props.working.parts[i]!.level)
const broken = (name: string) => !props.hidden && props.working.broken.includes(name)
const closed = (name: string) => props.setting.closed.includes(name)

const counts = ref<Record<number, number>>({})

function meter(i: number) {
  const [kind, , , , unit = 1] = circuit.value.parts[i]!
  if (kind === 'counter') return { text: props.hidden ? '?' : String(counts.value[i] ?? '–') }
  if (props.hidden) return { text: '?', needle: -50 }
  const amount = shows(circuit.value, props.working, i)
  const most = (kind === 'ammeter' ? props.full.amps : props.full.volts) * 1.5
  const name = typeof unit === 'string' ? unit.trim() : kind === 'ammeter' ? 'A' : 'V'
  const share = (amount * sizeIn(name).scale) / most
  return {
    text: `${reading(amount)} ${name}`,
    needle: Math.max(-58, Math.min(58, -50 + 100 * share)),
  }
}
const things = computed(() => props.figure.swap?.[1] ?? [])
const drawings = computed(() =>
  scene.value.parts.map(({ kind, name, way, wide }, i) => {
    const { text, needle = 0 } = /meter$|counter/.test(kind) ? meter(i) : {}
    const { volts, amps } = props.working.parts[i]!
    const thing = name === props.figure.swap?.[0] ? things.value[props.setting.put]![0] : name
    const plain = kind === 'counter' || sees('values') || props.hidden
    return {
      kind,
      way,
      wide,
      needle,
      level: level(i),
      whole: kind === 'switch' ? closed(name) : !broken(name),
      signs: sees('signs'),
      text: THINGS.includes(kind) ? thing : plain ? text : undefined,
      speed: level(i) && Math.sign(amps) * 420 * level(i),
      volts: props.hidden ? 0 : volts / props.full.volts,
      amps: props.hidden ? 0 : amps / props.full.amps,
    }
  }),
)
function state(name: string) {
  if (!name) return ''
  if (props.found?.includes(name)) return 'found'
  if (props.chosen?.includes(name)) return 'chosen'
  if (props.missed?.includes(name)) return 'missed'
  return (props.figure as { mark?: string[] }).mark?.includes(name) ? 'marked' : ''
}
function live(kind: string, name: string) {
  if (props.tapping) return !!name && props.tapping.includes(name)
  return props.playing && (kind === 'switch' || (kind === 'point' && !!props.figure.probe))
}

function told(kind: string, name: string) {
  if (!live(kind, name)) return {}
  const label = name || t('Switch')
  if (!props.tapping && kind === 'switch')
    return { role: 'switch', tabindex: 0, 'aria-label': label, 'aria-checked': closed(name) }
  const pressed = props.chosen && { 'aria-pressed': props.chosen.includes(name) }
  return { role: 'button', tabindex: 0, 'aria-label': label, ...pressed }
}

const targets = computed(() =>
  [
    ...scene.value.parts,
    ...scene.value.points.map((point) => ({ ...point, kind: 'point', wide: 7, high: 7 })),
  ].filter(({ kind, name }) => live(kind, name)),
)
const svg = ref<SVGSVGElement>()

function press(event: MouseEvent, kind: string, name: string) {
  const frame = svg.value!.getBoundingClientRect()
  const [x, y] = [
    ((event.clientX - frame.left) / frame.width) * WIDTH,
    ((event.clientY - frame.top) / frame.height) * scene.value.height,
  ]
  let [best, least] = [{ kind, name }, Infinity]
  for (const { wide, high, ...target } of targets.value) {
    const [far, up] = [Math.abs(x - target.x), Math.abs(y - target.y)]
    if (far > Math.max(24, wide + 4) || up > Math.max(24, high + 4)) continue
    const distance = Math.hypot(Math.max(0, far - wide), Math.max(0, up - high))
    if (distance < least) [best, least] = [target, distance]
  }
  if (live(best.kind, best.name)) emit('act', best.kind, best.name)
}
function key(kind: string, name: string) {
  if (live(kind, name)) emit('act', kind, name)
}

const tips = computed(() => {
  const { display, points } = scene.value
  if (!display) return []
  return props.setting.tips.map((name, i) => {
    const { x, y } = points.find((point) => point.name === name)!
    const [u, v] = [display[0] + (i ? 34 : -34), display[1] - 17]
    const bend = Math.max(26, (v - y) * 0.45)
    return {
      x,
      y,
      radius: i && props.setting.tips[0] === name ? 13.5 : 9.5,
      cable: `M${u} ${v}C${u} ${v - bend} ${x + (i ? 16 : -16)} ${y + bend} ${x} ${y}`,
      side: i ? 'black' : 'red',
    }
  })
})
const measured = computed(() => {
  if (!props.figure.probe) return ''
  if (props.hidden) return '?'
  return `${reading(probed(circuit.value, props.working, props.setting.tips))} V`
})

const words = computed(() => {
  if (props.hidden) return ''
  const sentences = circuit.value.parts.flatMap(([kind, label], i) => {
    if (kind === 'switch') {
      const name = label || t('Switch')
      return [closed(label) ? t('{name} is closed.', { name }) : t('{name} is open.', { name })]
    }
    if (kind === 'counter' && counts.value[i] === undefined) return []
    if (/meter$|counter/.test(kind)) return [`${label || t('Meter')}: ${meter(i).text}.`]
    if (THINGS.includes(kind)) return [`${label}: ${drawings.value[i]!.text}.`]
    if (kind === 'fuse') return broken(label) ? [t('{name} has melted.', { name: label })] : []
    if (kind === 'lamp' || kind === 'led') {
      const name = label || t('Lamp')
      if (broken(label)) return [t('{name} is broken.', { name })]
      if (!level(i)) return [t('{name} is dark.', { name })]
      return [level(i) < BRIGHT ? t('{name} is dim.', { name }) : t('{name} is bright.', { name })]
    }
    if (!['motor', 'buzzer', 'heater'].includes(kind)) return []
    return [level(i) ? t('{name} is on.', { name: label }) : t('{name} is off.', { name: label })]
  })
  if (props.figure.probe) {
    const [red = '', black = ''] = props.setting.tips
    sentences.push(`${props.figure.probe[0]}, ${red} – ${black}: ${measured.value}.`)
  }
  if (props.working.short) sentences.push(t('Short circuit'))
  return sentences.join(' ')
})

const calm =
  (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false) ||
  !globalThis.requestAnimationFrame
const flat = computed(() => plan(props.figure, props.setting))
const diagram = computed(() =>
  props.hidden ? describeCircuit(circuit.value, flat.value, props.setting, name => state(name) === 'marked') : '',
)
const ways = computed(() =>
  props.hidden || sees('still') ? [] : tracks(circuit.value, flat.value.place),
)

const speeds = computed(() =>
  ways.value.map(({ pieces }) => {
    const [{ piece, forward }] = pieces as [{ piece: number; forward: boolean }]
    const share = ((forward ? 1 : -1) * props.working.pieces[piece]!.amps) / props.full.amps
    const most = props.working.short ? 14 : 7
    return Math.abs(share) < 1e-6 ? 0 : Math.max(-most, Math.min(most, RATE * share))
  }),
)
const DOT = 'M-3.2 0a3.2 3.2 0 1 0 6.4 0a3.2 3.2 0 1 0 -6.4 0'
const ARROW = 'M-3 -4.4L2.6 0L-3 4.4'

const gaps = computed(() =>
  props.working.pieces.map(({ part }) => {
    const [kind = '', name = ''] = part === undefined ? [] : circuit.value.parts[part]!
    if (kind === 'switch') return closed(name) ? 0 : 18
    if (kind === 'gap') return 21
    if (kind === 'capacitor') return sees('signs') ? 7 : 13
    return broken(name) ? 9 : 0
  }),
)
const phases: number[] = []
const runs: number[] = []

function paint() {
  const dots = svg.value?.querySelectorAll('.dot') ?? []
  let next = 0
  ways.value.forEach((way, i) => {
    const speed = calm ? speeds.value[i]! : (runs[i] ?? 0)
    const strength = Math.min(1, Math.abs(speed) * 2)
    for (const { x, y, way: angle, piece, off } of spread(
      way,
      scene.value.place,
      phases[i] ?? 0.5,
    )) {
      const dot = dots[next++]
      const turn = speed < 0 ? angle + 180 : angle
      dot?.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${turn})`)
      dot?.setAttribute('opacity', off < gaps.value[piece]! ? '0' : String(0.4 + 0.6 * strength))
    }
  })
}

interface Count {
  way: number

  wait: number
  made: number
  part: number
}
let running: { counters: Count[]; time: number } | undefined
const counting = ref(false)
const final = () =>
  Object.fromEntries(
    circuit.value.parts.flatMap(([kind], i) =>
      kind === 'counter' ? [[i, counted(props.working, i, props.full)]] : [],
    ),
  )

function count() {
  if (calm || !ways.value.length) {
    counts.value = final()
    return
  }
  counts.value = Object.fromEntries(Object.keys(final()).map((i) => [i, 0]))
  running = {
    time: 0,
    counters: Object.keys(final())
      .map(Number)
      .map((part) => {
        const way = ways.value.findIndex(({ pieces }) => pieces.some(({ piece }) => piece === part))
        const { places, pieces, dots } = ways.value[way]!
        const points = places.map(flat.value.place)
        const parts = points
          .slice(1)
          .map(([x, y], i) => Math.hypot(x - points[i]![0], y - points[i]![1]))
        const index = pieces.findIndex(({ piece }) => piece === part)
        const sum = (values: number[]) => values.reduce((a, b) => a + b, 0)
        const place = ((sum(parts.slice(0, index)) + parts[index]! / 2) / sum(parts)) * dots
        const ahead = (place - (phases[way] ?? 0)) * (speeds.value[way]! < 0 ? -1 : 1)
        return { way, part, made: 0, wait: ahead - Math.floor(ahead) }
      }),
  }
  counting.value = true
}
function stop() {
  running = undefined
  counting.value = false
}
function tally(seconds: number) {
  if (!running) return
  running.time += seconds
  const end = final()
  if (running.time >= COUNTING) {
    counts.value = end
    stop()
    return
  }
  for (const counter of running.counters) {
    counter.made += Math.abs(runs[counter.way] ?? 0) * seconds
    const seen = Math.min(end[counter.part]!, Math.floor(counter.made - counter.wait + 1))
    if (seen > (counts.value[counter.part] ?? 0)) counts.value[counter.part] = seen
  }
}
watch(
  () => [props.setting, props.hidden, props.figure],
  () => {
    stop()
    counts.value = {}
  },
)
defineExpose({ count, counting })

let [frame, last, visible] = [0, 0, true]
let watcher: IntersectionObserver | undefined

function rise(share: number) {
  const goal = props.upright && !props.hidden ? 1 : 0
  if (tilt.value !== goal) {
    const next = tilt.value + (goal - tilt.value) * share
    tilt.value = Math.abs(goal - next) < 0.004 ? goal : next
  }
  const { volts } = props.working
  if (heights.value === volts) return
  const near = 0.004 * (highest.value - lowest.value || 1)
  let settled = true
  const next = new Map(
    [...volts].map(([name, target]) => {
      const now = heights.value.get(name) ?? target
      const step = now + (target - now) * share
      settled &&= Math.abs(target - step) < near
      return [name, step] as const
    }),
  )
  heights.value = settled || !props.upright ? volts : next
}
function step(now: number) {
  const seconds = Math.min(0.05, (now - last) / 1000 || 0)
  last = now
  if (visible && svg.value) {
    emit('tick', seconds)
    rise(Math.min(1, seconds * 6))
    speeds.value.forEach((speed, i) => {
      runs[i] = (runs[i] ?? 0) + (speed - (runs[i] ?? 0)) * Math.min(1, seconds * 9)
      if (!speed && Math.abs(runs[i]!) < 0.02) runs[i] = 0
      const next = (phases[i] ?? 0.5) + runs[i]! * seconds
      phases[i] = next - Math.floor(next)
    })
    tally(seconds)
    paint()
    svg.value.querySelectorAll<SVGGElement>('.rotor').forEach((rotor) => {
      const next = (Number(rotor.dataset.at ?? 0) + seconds * Number(rotor.dataset.speed)) % 360
      rotor.dataset.at = String(next)
      rotor.setAttribute('transform', `rotate(${next})`)
    })
  }
  frame = requestAnimationFrame(step)
}
onMounted(() => {
  paint()
  if (calm) return
  frame = requestAnimationFrame(step)
  if (globalThis.IntersectionObserver) {
    watcher = new IntersectionObserver(([entry]) => (visible = !!entry?.isIntersecting))
    watcher.observe(svg.value!)
  }
})
onUpdated(paint)
if (calm)
  watch([() => props.upright, () => props.hidden, () => props.working], () => rise(1), {
    immediate: true,
  })
onBeforeUnmount(() => {
  if (frame) cancelAnimationFrame(frame)
  watcher?.disconnect()
})
</script>

<template>
  <svg
    ref="svg"
    class="stage"
    :viewBox="`0 0 ${WIDTH} ${scene.height}`"
    :role="tapping || playing ? 'group' : 'img'"
    :aria-label="t('Circuit')"
    :aria-describedby="diagram ? `${id}drawing ${id}state` : id + 'state'"
  >
    <desc v-if="diagram" :id="id + 'drawing'">{{ diagram }}</desc>
    <defs>
      <radialGradient :id="id + 'night'" cx="50%" cy="40%" r="85%">
        <stop offset="0" stop-color="#1d3a30" />
        <stop offset="1" stop-color="#0c1a15" />
      </radialGradient>
      <radialGradient :id="id + 'warm'">
        <stop offset="0" stop-color="#fff6cf" stop-opacity="0.95" />
        <stop offset="0.25" stop-color="#ffe07a" stop-opacity="0.6" />
        <stop offset="1" stop-color="#ffb52e" stop-opacity="0" />
      </radialGradient>
      <radialGradient :id="id + 'red'">
        <stop offset="0" stop-color="#ffd2c9" stop-opacity="0.95" />
        <stop offset="0.3" stop-color="#ff5b45" stop-opacity="0.6" />
        <stop offset="1" stop-color="#ff2d1a" stop-opacity="0" />
      </radialGradient>
    </defs>
    <rect :width="WIDTH" :height="scene.height" rx="18" :fill="`url(#${id}night)`" />
    <polygon v-if="tilt" class="floor" :points="corners(scene.floor)" :opacity="tilt" />

    <template v-for="(part, i) in scene.parts" :key="'glow' + i">
      <circle
        v-if="['lamp', 'led', 'heater'].includes(part.kind)"
        class="glow"
        :cx="part.x"
        :cy="part.y"
        :r="level(i) ? 30 + 52 * level(i) : 20"
        :fill="`url(#${id}${part.kind === 'lamp' ? 'warm' : 'red'})`"
        :opacity="level(i) ? Math.min(1, 0.2 + 0.8 * level(i)) : 0"
      />
      <circle
        v-else-if="part.kind === 'battery' && working.short && !hidden"
        class="glow heat"
        :cx="part.x"
        :cy="part.y"
        r="64"
        :fill="`url(#${id}red)`"
      />
    </template>

    <g v-for="(wall, i) in walls" :key="'wall' + i">
      <polygon :points="wall.points" :fill="wall.colour" :fill-opacity="wall.strength" />
      <polyline class="base" :points="wall.base" :opacity="tilt" />
    </g>
    <line
      v-for="(line, i) in lines"
      :key="'line' + i"
      class="wire"
      :x1="line.x"
      :y1="line.y"
      :x2="line.u"
      :y2="line.v"
      :style="{ stroke: line.colour }"
    />
    <g :class="['dots', { hot: !hidden && working.short, light: coloured }]">
      <template v-for="(way, i) in ways" :key="'way' + i">
        <path
          v-for="n in way.dots"
          :key="n"
          :class="calm && speeds[i] ? 'dot arrow' : 'dot'"
          :d="calm && speeds[i] ? ARROW : DOT"
        />
      </template>
    </g>
    <circle
      v-for="(knot, i) in knots"
      :key="'knot' + i"
      class="knot"
      :cx="knot.x"
      :cy="knot.y"
      r="5"
      :style="{ fill: knot.colour }"
    />

    <g
      v-for="(part, i) in scene.parts"
      :key="'part' + i"
      :transform="`translate(${part.x} ${part.y})`"
      :class="['part', state(part.name), { live: live(part.kind, part.name) }]"
      v-bind="told(part.kind, part.name)"
      @click="press($event, part.kind, part.name)"
      @keydown.enter.prevent="key(part.kind, part.name)"
      @keydown.space.prevent="key(part.kind, part.name)"
    >
      <rect
        class="hit"
        :x="-Math.max(24, part.wide + 4)"
        :y="-Math.max(24, part.high + 4)"
        :width="2 * Math.max(24, part.wide + 4)"
        :height="2 * Math.max(24, part.high + 4)"
      />
      <rect
        class="frame"
        :x="-part.wide - 5"
        :y="-part.high - 5"
        :width="2 * part.wide + 10"
        :height="2 * part.high + 10"
        rx="11"
      />
      <g :transform="part.turn ? `rotate(${part.turn})` : undefined">
        <CircuitPart v-bind="drawings[i]!" />
      </g>
    </g>

    <text
      v-for="(label, i) in [...scene.parts.flatMap(({ labels }) => labels), ...numbers.labels]"
      :key="'label' + i"
      class="label"
      :x="label.x"
      :y="label.y"
      :text-anchor="label.anchor"
    >
      {{ label.text }}
    </text>
    <g
      v-for="point in scene.points"
      :key="'point' + point.name"
      :class="['point', state(point.name), { live: live('point', point.name) }]"
      v-bind="told('point', point.name)"
      @click="press($event, 'point', point.name)"
      @keydown.enter.prevent="key('point', point.name)"
      @keydown.space.prevent="key('point', point.name)"
    >
      <circle class="hit" :cx="point.x" :cy="point.y" r="24" />
      <circle class="frame" :cx="point.x" :cy="point.y" r="12" />
      <circle class="spot" :cx="point.x" :cy="point.y" r="6.5" />
      <text
        class="label strong"
        :x="point.label.x"
        :y="point.label.y"
        :text-anchor="point.label.anchor"
      >
        {{ point.name }}
        <tspan v-if="numbers.numbers.has(point.name)" class="number">
          {{ numbers.numbers.get(point.name) }}
        </tspan>
      </text>
    </g>

    <g v-if="scene.display" class="probe">
      <g v-for="(tip, i) in tips" :key="tip.side" :class="['cable', tip.side]">
        <path class="edge" :d="tip.cable" />
        <path :d="tip.cable" />
        <circle class="edge" :cx="tip.x" :cy="tip.y" :r="tip.radius" />
        <circle :class="{ held: playing && held === i }" :cx="tip.x" :cy="tip.y" :r="tip.radius" />
      </g>
      <g :transform="`translate(${scene.display[0]} ${scene.display[1]})`">
        <rect class="display" x="-64" y="-17" width="128" height="34" rx="9" />
        <text class="label" x="-54" y="4.5">{{ figure.probe![0] }}</text>
        <text class="digits" x="54" y="6">{{ measured }}</text>
      </g>
    </g>
  </svg>
  <!-- While time runs, the values change with every picture. A screen reader could never keep up. -->
  <p :id="id + 'state'" class="told" :aria-live="lives(figure) ? 'off' : 'polite'">{{ words }}</p>
</template>

<style scoped>
.stage {
  width: 100%;
  max-width: 440px;
  height: auto;
  border-radius: 18px;
  overflow: hidden;
  font-family: inherit;
  touch-action: manipulation;
}
.wire {
  stroke: #7d9b8f;
  stroke-width: 4;
  stroke-linecap: round;
  transition: stroke 0.25s;
}
.knot {
  fill: #7d9b8f;
  transition: fill 0.25s;
}
.floor {
  fill: #ffffff0a;
  stroke: #ffffff1f;
}
.base {
  fill: none;
  stroke: #06100c;
  stroke-width: 3;
  stroke-linecap: round;
}
.dots {
  fill: #ffd95e;
  stroke: #ffd95e;
  pointer-events: none;
}
.dots.light {
  fill: #fff;
  stroke: #fff;
}
.dots.hot {
  fill: #ff6a4d;
  stroke: #ff6a4d;
}
.dot {
  stroke: none;
}
.dot.arrow {
  fill: none;
  stroke: inherit;
  stroke-width: 2.6;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.glow {
  pointer-events: none;
  transition:
    r 0.25s,
    opacity 0.25s;
}
.heat {
  animation: heat 0.5s ease-in-out infinite alternate;
}
.part,
.point {
  outline: none;
}
.hit {
  fill: transparent;
}
.frame {
  fill: none;
  stroke: none;
  pointer-events: none;
}
.live {
  cursor: pointer;
}
.live .frame {
  fill: #ffffff12;
  stroke: #9fe8c0;
  stroke-width: 1.4;
  stroke-dasharray: 3 4;
}
.live:hover .frame {
  fill: #ffffff26;
}
.marked .frame {
  fill: #ffc78f26;
  stroke: #ffc78f;
  stroke-width: 2.2;
}
.live:focus-visible .frame {
  stroke: #fff;
  stroke-width: 3;
  stroke-dasharray: none;
}
.chosen .frame {
  fill: #6ea8ff40;
  stroke: #a9caff;
  stroke-width: 2.6;
  stroke-dasharray: none;
}
.found .frame {
  fill: #6fe09a40;
  stroke: #8ff0b0;
  stroke-width: 2.6;
  stroke-dasharray: none;
}
.missed .frame {
  fill: #ff9a5a38;
  stroke: #ffb98a;
  stroke-width: 2.2;
  stroke-dasharray: none;
}
.spot {
  fill: #fff;
  stroke: #0c1a15;
  stroke-width: 2;
}
.label {
  fill: #e6f1ea;
  font-size: 12.5px;
  font-weight: 600;
  pointer-events: none;
}
.strong {
  font-size: 13.5px;
  font-weight: 800;
}
.number {
  font-size: 12.5px;
  font-weight: 600;
}
.probe {
  pointer-events: none;
}
.cable {
  fill: none;
  stroke-width: 3.6;
  stroke-linecap: round;
}
.cable .edge {
  stroke: #cfe0d6;
  stroke-width: 5.6;
}
.cable.red {
  stroke: #f2513f;
}
.cable.black {
  stroke: #0a1410;
}
.cable .held {
  animation: hold 0.8s ease-in-out infinite alternate;
}
.display {
  fill: #07100d;
  stroke: #cfe0d6;
  stroke-width: 1.8;
}
.digits {
  fill: #a5f7c4;
  font-size: 16px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  text-anchor: end;
}
.told {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
@keyframes heat {
  from {
    opacity: 0.45;
  }
}
@keyframes hold {
  to {
    stroke-width: 7;
  }
}
@media (prefers-reduced-motion: reduce) {
  .heat,
  .cable .held {
    animation: none;
  }
}
</style>
