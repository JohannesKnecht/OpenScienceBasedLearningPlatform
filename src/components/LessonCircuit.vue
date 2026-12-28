<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, useId, watch } from 'vue'
import type { Circuit } from '../runtime/model'
import { equipped, measure, sizeIn, startOf, work, type Setting } from '../lib/circuit'
import { advance, begin, lives, type Shot } from '../lib/circuitClock'
import { sizeOf } from '../lib/circuitScene'
import { t } from '../lib/language'
import CircuitStage from './CircuitStage.vue'
import CircuitTrace from './CircuitTrace.vue'

const props = defineProps<{
  figure: Circuit

  tapping?: string[]
  chosen?: string[]
  missed?: string[]
  found?: string[]

  open?: boolean

  shown?: Setting
}>()

const emit = defineEmits<{
  tap: [name: string]
  change: [setting: Required<Setting>, settled: boolean]
}>()
const id = useId()
const hidden = computed(() => !!props.figure.secret && !!props.open)
const playing = computed(() => !props.tapping && !hidden.value)
const full = computed(() => measure(props.figure))

const start = (): Required<Setting> => {
  const [, red = '', black = ''] = props.figure.probe ?? []
  const { closed = [] } = props.figure
  return {
    closed: [...closed],
    slider: startOf(props.figure),
    put: 0,
    tips: [red, black],
    broken: [],
  }
}
const setting = shallowRef(start())

watch(
  () => props.figure,
  (now, before) => {
    const fresh = start()
    const same = (key: keyof Circuit) => JSON.stringify(now[key]) === JSON.stringify(before[key])
    if (!same('parts')) setting.value = fresh
    else
      setting.value = {
        ...setting.value,
        ...(!same('closed') && { closed: fresh.closed }),
        ...(!same('slider') && { slider: fresh.slider }),
        ...(!same('probe') && { tips: fresh.tips }),
        ...(!same('swap') && { put: 0 }),
      }
    // The memory of a moment belongs to the parts and wires of its circuit.
    if (!(['parts', 'wires', 'points', 'charged'] as const).every(same)) restart()
  },
)
watch(
  () => props.shown,
  (shown) => {
    if (shown) setting.value = { ...setting.value, ...shown, broken: [] }
  },

  { immediate: true },
)
function change(more: Partial<Setting>, settled = true) {
  setting.value = { ...setting.value, ...more }
  emit('change', setting.value, settled)
}

const timed = computed(() => lives(props.figure))
const first = () => begin(props.figure, setting.value, full.value)

const shots = shallowRef<Shot[]>(timed.value ? [first()] : [])
const last = () => shots.value[shots.value.length - 1]!
const span = computed(() => props.figure.span ?? 10)
const [running, slow] = [ref(true), ref(false)]

const back = ref<number>()
const calm =
  (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false) ||
  !globalThis.requestAnimationFrame
const goes = () => timed.value && !hidden.value && running.value
const ahead = (shot: Shot, seconds: number) =>
  advance(props.figure, setting.value, full.value, shot, seconds)
function add(next: Shot[]) {
  const from = next[next.length - 1]!.time - span.value
  shots.value = [...shots.value.filter(({ time }) => time >= from), ...next]
  const { broken } = last().working
  if (broken.length > setting.value.broken.length) setting.value = { ...setting.value, broken }
}
const run = (seconds: number) => goes() && add(ahead(last(), seconds))

// Without motion the whole strip appears at once. Short pieces of work keep the page quick meanwhile.
let rest: ReturnType<typeof setTimeout> | undefined
function fill() {
  clearTimeout(rest)
  if (!calm || !goes()) return
  const next: Shot[] = []
  let shot = last()
  const end = shot.time + span.value - 1e-6
  const piece = () => {
    const pause = performance.now() + 20
    while (shot.time < end && performance.now() < pause) {
      next.push(...ahead(shot, 0.1))
      shot = next[next.length - 1]!
    }
    if (shot.time < end) rest = setTimeout(piece)
    else add(next)
  }
  piece()
}
function restart() {
  shots.value = timed.value ? [first()] : []
  back.value = undefined
  running.value = true
  fill()
}
onMounted(fill)
onBeforeUnmount(() => clearTimeout(rest))
watch(setting, (now, before) => {
  if (!timed.value || JSON.stringify(now) === JSON.stringify(before)) return
  shots.value = [...shots.value.slice(0, -1), { ...last(), rough: 2 }]
  back.value = undefined
  if (!running.value && now.broken === before.broken) running.value = true
  fill()
})
watch([timed, hidden], restart)
const shot = computed(() => {
  if (!timed.value) return undefined
  const time = back.value
  return time === undefined ? last() : (shots.value.find((one) => one.time >= time) ?? last())
})
const lanes = computed(() => {
  const { parts, trace = [] } = props.figure

  const swings = parts.some(([kind]) => kind === 'swing')
  return trace.map(([name, what, label]) => {
    const i = parts.findIndex(([, other]) => other === name)
    const both =
      swings || (what === 'amps' ? parts[i]![0] === 'capacitor' : parts[i]![0] === 'coil')
    const most = full.value[what]
    const values = shots.value.map(({ working }) => working.parts[i]![what])
    const unit = what === 'volts' ? 'V' : 'A'
    return { name: label ?? name, unit, most, least: both ? -most : 0, values }
  })
})
const times = computed(() => shots.value.map(({ time }) => time))
function look(event: Event) {
  running.value = false
  back.value = Number((event.target as HTMLInputElement).value)
}
function go() {
  running.value = !running.value
  back.value = undefined
}

const working = computed(() => shot.value?.working ?? work(props.figure, setting.value, full.value))

watch(
  () => (timed.value || hidden.value ? [] : working.value.broken),
  (broken) => {
    if (broken.length > setting.value.broken.length) setting.value = { ...setting.value, broken }
  },
  { immediate: true },
)

const stage = ref<InstanceType<typeof CircuitStage>>()
const held = ref(0)
function act(kind: string, name: string) {
  if (props.tapping) return emit('tap', name)
  const { closed, tips } = setting.value
  if (kind === 'switch') {
    const open = closed.filter((other) => other !== name)
    change({ closed: open.length < closed.length ? open : [...open, name] })
  } else change({ tips: held.value ? [tips[0], name] : [name, tips[1]] })
}
const side = ref(true)
const sees = (view: string) => !!props.figure.show?.some((other) => other === view)
const counts = computed(() => props.figure.parts.some(([kind]) => kind === 'counter'))
const slider = computed(() => props.figure.slider)
const sliderText = computed(() => {
  const circuit = equipped(props.figure, setting.value.put)
  const i = circuit.parts.findIndex(([, name]) => name === slider.value?.[0])
  const hertz = String(circuit.parts[i]?.[4]).endsWith('Hz')
  return (sees('values') || hertz) && i >= 0 ? sizeOf(circuit, i, setting.value.slider) : ''
})
const things = computed(() => props.figure.swap?.[1] ?? [])
function sizes([, , size]: (typeof things.value)[number], put: number) {
  if (!sees('values') || size === undefined || !sizeIn(size).number) return ''
  const place = props.figure.parts.findIndex(([, name]) => name === props.figure.swap![0])
  return ' ' + sizeOf(equipped(props.figure, put), place)
}
const tips = computed(() => (props.figure.probe ? setting.value.tips : []))
</script>

<template>
  <figure class="figure">
    <CircuitStage
      ref="stage"
      :figure="figure"
      :setting="setting"
      :working="working"
      :full="full"
      :hidden="hidden"
      :playing="playing"
      :held="held"
      :upright="sees('heights') && side"
      :tapping="tapping"
      :chosen="chosen"
      :missed="missed"
      :found="found"
      @act="act"
      @tick="run($event * (slow ? 0.25 : 1))"
    />
    <CircuitTrace
      v-if="lanes.length"
      :lanes="lanes"
      :times="times"
      :span="span"
      :at="shot!.time"
      :numbers="sees('values')"
    />
    <div v-if="timed && !hidden" class="time">
      <button
        v-if="!calm"
        type="button"
        class="chip icon"
        :aria-label="running ? t('Stop time') : t('Let time run')"
        @click="go"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path :d="running ? 'M7 5h3.6v14H7zM13.4 5H17v14h-3.6z' : 'M7.5 4.5v15l12-7.5z'" />
        </svg>
      </button>
      <button v-if="!calm" type="button" class="chip" :aria-pressed="slow" @click="slow = !slow">
        {{ t('Slowly') }}
      </button>
      <input
        v-if="lanes.length"
        type="range"
        :aria-label="t('Look back')"
        :min="times[0]"
        :max="times[times.length - 1]"
        step="any"
        :value="shot!.time"
        @input="look"
      />
    </div>

    <div v-if="things.length" class="row" role="group" :aria-label="figure.swap![0]">
      <button
        v-for="(thing, i) in things"
        :key="thing[0]"
        type="button"
        class="chip"
        :aria-pressed="setting.put === i"
        :disabled="!playing"
        @click="change({ put: i })"
      >
        {{ thing[0] }}{{ sizes(thing, i) }}
      </button>
    </div>
    <div v-if="tips.length" class="row" role="group" :aria-label="figure.probe![0]">
      <button
        v-for="(tip, i) in tips"
        :key="i"
        type="button"
        class="chip"
        :aria-pressed="held === i"
        :disabled="!playing"
        @click="held = i"
      >
        <span :class="['ball', i ? 'black' : 'red']" />
        {{ i ? t('Black tip: {name}', { name: tip }) : t('Red tip: {name}', { name: tip }) }}
      </button>
    </div>
    <label v-if="slider" class="slider" :for="id">
      <span>
        {{ slider[0]
        }}<template v-if="sliderText"
          >: <output>{{ sliderText }}</output></template
        >
      </span>
      <input
        :id="id"
        type="range"
        :min="slider[1]"
        :max="slider[2]"
        :step="slider[3]"
        :value="setting.slider"
        :aria-valuetext="sliderText || undefined"
        :disabled="!playing"
        @input="change({ slider: Number(($event.target as HTMLInputElement).value) }, false)"
        @change="change({ slider: Number(($event.target as HTMLInputElement).value) })"
      />
    </label>
    <div class="row">
      <button v-if="counts" type="button" class="chip" :disabled="!playing" @click="stage?.count()">
        {{ t('Count for 5 seconds') }}
      </button>
      <button
        v-if="setting.broken.length && !hidden"
        type="button"
        class="chip"
        @click="change({ broken: [] })"
      >
        {{ t('Put in a new one') }}
      </button>
      <button
        v-if="sees('heights')"
        type="button"
        class="chip"
        :disabled="hidden"
        @click="side = !side"
      >
        {{ side ? t('See it from above') : t('See it from the side') }}
      </button>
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
.row {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
  width: min(100%, 440px);
}
.row:empty {
  display: none;
}
.chip {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-height: 44px;
  padding: 6px 15px;
  border: 1.5px solid var(--color-border);
  border-radius: 22px;
  background: var(--color-surface);
  color: var(--color-heading);
  font: inherit;
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
}
.chip[aria-pressed='true'] {
  border-color: var(--color-accent);
  box-shadow: inset 0 0 0 1px var(--color-accent);
  background: var(--color-surface-strong);
}
.chip:disabled {
  cursor: default;
  opacity: 0.55;
}
.ball {
  width: 13px;
  height: 13px;
  border-radius: 50%;
}
.ball.red {
  background: #f2513f;
}
.ball.black {
  background: #0a1410;
}
.slider {
  display: grid;
  gap: 2px;
  width: min(100%, 320px);
  font-weight: 700;
}
.time {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: min(100%, 440px);
}
.icon {
  justify-content: center;
  width: 44px;
  padding: 0;
}
.icon svg {
  width: 22px;
  fill: currentColor;
}
.time input {
  flex: 1;
  min-width: 0;
  min-height: 44px;
  accent-color: var(--color-accent);
}
.slider input {
  width: 100%;
  min-height: 44px;
  accent-color: var(--color-accent);
}
</style>
