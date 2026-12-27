<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  kind: string

  way: number

  level: number

  whole: boolean

  signs: boolean

  text?: string
  needle: number

  speed: number

  wide: number

  volts: number
  amps: number
}>()
const light = computed(() => Math.min(1, props.level))

const charge = computed(() => {
  const share = Math.min(1, Math.abs(props.volts))
  return share < 0.04 ? 0 : Math.max(1, Math.round(4 * share))
})

function pole(along: number, aside: number) {
  const angle = (props.way * Math.PI) / 180
  return {
    x: along * Math.cos(angle) + aside * Math.sin(angle),
    y: along * Math.sin(angle) - aside * Math.cos(angle) + 5.5,
  }
}
</script>

<template>
  <template v-if="kind === 'battery'">
    <template v-if="signs">
      <path class="ink" d="M4 -15V15" stroke-width="2.4" />
      <path class="ink" d="M-4 -8V8" stroke-width="5.5" />
    </template>
    <template v-else>
      <rect class="body" x="-27" y="-13" width="50" height="26" rx="6" />
      <path class="copper" d="M4 -13H17a6 6 0 0 1 6 6V7a6 6 0 0 1 -6 6H4z" />
      <rect class="metal" x="23" y="-6" width="4.5" height="12" rx="1.6" />
    </template>
    <g :transform="`rotate(${-way})`">
      <text class="pole" v-bind="signs ? pole(13, 11) : pole(13, 0)">+</text>
      <text class="pole" v-bind="signs ? pole(-13, 11) : pole(-15, 0)">−</text>
    </g>
  </template>
  <template v-else-if="kind === 'swing'">
    <circle class="body" r="18" />
    <path class="wave" d="M-9.5 0C-6 -9 -3.5 -9 0 0S6 9 9.5 0" />
    <g :opacity="Math.min(1, Math.abs(volts) * 1.6)">
      <text class="pole" v-bind="pole(29, 13)">{{ volts > 0 ? '−' : '+' }}</text>
      <text class="pole" v-bind="pole(-29, 13)">{{ volts > 0 ? '+' : '−' }}</text>
    </g>
  </template>
  <template v-else-if="kind === 'capacitor'">
    <path v-if="signs" class="ink" d="M-4 -15V15M4 -15V15" stroke-width="3" />
    <template v-else>
      <rect class="plate" x="-11" y="-17" width="7.5" height="34" rx="2" />
      <rect class="plate" x="3.5" y="-17" width="7.5" height="34" rx="2" />
      <g v-for="n in charge" :key="n">
        <circle class="gathered" :cx="volts > 0 ? -7.2 : 7.2" :cy="8 * n - 20" r="2.7" />
        <circle class="missing" :cx="volts > 0 ? 7.2 : -7.2" :cy="8 * n - 20" r="2.3" />
      </g>
    </template>
  </template>
  <template v-else-if="kind === 'coil'">
    <g class="field" :opacity="Math.min(1, Math.abs(amps) * 1.2)">
      <ellipse rx="33" ry="15" />
      <ellipse rx="40" ry="21" />
    </g>
    <path
      class="winding"
      d="M-26 0C-26 -14 -13 -14 -13 0C-13 -14 0 -14 0 0C0 -14 13 -14 13 0C13 -14 26 -14 26 0"
    />
  </template>
  <template v-else-if="kind === 'conductor' || kind === 'insulator'">
    <rect class="thing" :x="-wide" y="-14" :width="2 * wide" height="28" rx="9" />
    <text class="name" y="4.5">{{ text }}</text>
  </template>
  <template v-else-if="kind === 'counter'">
    <path class="gate" d="M-20 -10V10M20 -10V10" />
    <rect class="screen" x="-16" y="-14" width="32" height="28" rx="6" />
    <text class="digits" y="5">{{ text }}</text>
  </template>
  <template v-else-if="kind === 'lamp'">
    <circle class="glass" r="18" :style="{ fillOpacity: 0.07 + 0.8 * light }" />
    <path v-if="signs" class="ink" d="M-12.7 -12.7L12.7 12.7M-12.7 12.7L12.7 -12.7" />
    <path
      v-else
      class="filament"
      :class="{ hot: light > 0.05 }"
      d="M-9 7V-2c0 -6 6 -6 6 0s6 6 6 0 6 -6 6 0V7"
    />
  </template>
  <template v-else-if="kind === 'switch'">
    <circle class="contact" cx="-16" r="4" />
    <circle class="contact" cx="16" r="4" />
    <g class="lever" :style="{ transform: `rotate(${whole ? 0 : -30}deg)` }">
      <path d="M-16 0H14" />
      <circle cx="16" r="5" />
    </g>
  </template>
  <template v-else-if="kind === 'resistor'">
    <rect class="ceramic" x="-22" y="-9" width="44" height="18" rx="4" />
    <path v-if="!signs" class="bands" d="M-12 -9V9M-4 -9V9M4 -9V9" />
  </template>
  <path
    v-else-if="kind === 'heater'"
    class="coil"
    d="M-24 0C-22 -14 -16 -14 -14 0S-6 14 -4 0 4 -14 6 0 14 14 16 0 22 -12 24 0"
    :style="{ stroke: light > 0.05 ? '#ff7a4d' : undefined }"
  />
  <template v-else-if="kind === 'motor'">
    <circle class="body" r="19" />
    <text v-if="signs" class="letter" y="6">M</text>
    <g v-else class="rotor" :data-speed="speed">
      <path
        class="blade"
        d="M0 0C-9 -4 -8 -15 0 -15S6 -5 0 0C8 -6 17 1 13 7.5S1 9 0 0C1 10 -10 14 -13.5 7.5S-9 -6 0 0"
      />
      <circle class="metal" r="3" />
    </g>
  </template>
  <template v-else-if="kind === 'buzzer'">
    <path class="body" d="M-15 9a15 15 0 0 1 30 0z" />
    <g v-if="light > 0.05" class="sound">
      <path d="M-7 -11a14 14 0 0 1 14 0" />
      <path d="M-11 -17a21 21 0 0 1 22 0" />
    </g>
  </template>
  <template v-else-if="kind === 'led' || kind === 'diode'">
    <path class="ink" d="M-17 0H17" />
    <path
      class="arrow"
      :class="{ red: kind === 'led' && whole, broken: !whole }"
      d="M-9 -10V10L9 0z"
      :style="{ fillOpacity: 0.25 + 0.75 * light }"
    />
    <path class="ink" d="M9 -10V10" stroke-width="2.6" />
    <path
      v-if="kind === 'led' && whole"
      class="ink"
      d="M-1 -13l6 -8m-4.6 1.4l4.6 -1.4l.2 4.8M7 -11l6 -8m-4.6 1.4l4.6 -1.4l.2 4.8"
      stroke-width="1.6"
    />
  </template>
  <template v-else-if="kind === 'fuse'">
    <rect class="glass" x="-21" y="-8" width="42" height="16" rx="8" />
    <path class="thread" :d="whole ? 'M-21 0H21' : 'M-21 0H-6l3 4M21 0H7l-3 -4'" />
  </template>
  <template v-else-if="kind === 'ammeter' || kind === 'voltmeter'">
    <template v-if="text">
      <rect class="screen" :x="-wide" y="-15" :width="2 * wide" height="30" rx="7" />
      <text class="digits" y="5">{{ text }}</text>
    </template>
    <template v-else-if="signs">
      <circle class="body" r="17" />
      <text class="letter" y="6">{{ kind === 'ammeter' ? 'A' : 'V' }}</text>
    </template>
    <template v-else>
      <rect class="screen" x="-27" y="-15" width="54" height="30" rx="7" />
      <path class="scale" d="M-15 3a18 18 0 0 1 30 0" />
      <path class="needle" d="M0 11V-9" :style="{ transform: `rotate(${needle}deg)` }" />
    </template>
  </template>
  <rect v-else class="gap" x="-19" y="-12" width="38" height="24" rx="7" />
</template>

<style scoped>
.ink {
  fill: none;
  stroke: #dcebe2;
  stroke-width: 2.2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.body {
  fill: #22382f;
  stroke: #cfe0d6;
  stroke-width: 1.8;
}
.copper {
  fill: #df8437;
}
.metal {
  fill: #dfeae4;
}
.pole {
  fill: #fff;
  font-size: 17px;
  font-weight: 800;
  text-anchor: middle;
}
.glass {
  fill: #fff3c2;
  fill-opacity: 0.07;
  stroke: #dcebe2;
  stroke-width: 1.8;
  transition: fill-opacity 0.25s;
}
.filament {
  fill: none;
  stroke: #a9bdb3;
  stroke-width: 2;
  stroke-linecap: round;
  transition: stroke 0.25s;
}
.filament.hot {
  stroke: #b9670a;
}
.contact {
  fill: #cfe0d6;
}
.lever {
  transform-origin: -16px 0;
  transition: transform 0.16s ease-out;
}
.lever path {
  stroke: #9fe8c0;
  stroke-width: 5;
  stroke-linecap: round;
}
.lever circle {
  fill: #9fe8c0;
}
.ceramic {
  fill: #6b5636;
  stroke: #e9d2a8;
  stroke-width: 1.8;
}
.bands {
  stroke: #e9d2a8;
  stroke-width: 3;
  opacity: 0.55;
}
.coil {
  fill: none;
  stroke: #d8b7a2;
  stroke-width: 4;
  stroke-linecap: round;
  transition: stroke 0.25s;
}
.blade {
  fill: #9fd0ff;
}
.letter {
  fill: #eef6f1;
  font-size: 17px;
  font-weight: 700;
  text-anchor: middle;
}
.sound {
  fill: none;
  stroke: #ffe07a;
  stroke-width: 2.4;
  stroke-linecap: round;
  animation: ring 0.4s steps(2) infinite;
}
.arrow {
  fill: #dcebe2;
  stroke: #dcebe2;
  stroke-width: 1.8;
  stroke-linejoin: round;
}
.arrow.red {
  fill: #ff6a57;
}
.thread {
  fill: none;
  stroke: #cfe0d6;
  stroke-width: 1.8;
}
.screen {
  fill: #07100d;
  stroke: #cfe0d6;
  stroke-width: 1.8;
}
.digits {
  fill: #a5f7c4;
  font-size: 13.5px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  text-anchor: middle;
}
.scale {
  fill: none;
  stroke: #7fae97;
  stroke-width: 2;
}
.needle {
  stroke: #ff9b6a;
  stroke-width: 2.4;
  stroke-linecap: round;
  transform-origin: 0 11px;
  transition: transform 0.35s cubic-bezier(0.3, 1.6, 0.6, 1);
}
.wave {
  fill: none;
  stroke: #ffd95e;
  stroke-width: 2.6;
  stroke-linecap: round;
}
.plate {
  fill: #6f8a7d;
  stroke: #cfe0d6;
  stroke-width: 1.4;
}
.gathered {
  fill: #ffd95e;
}
.missing {
  fill: #14251e;
  stroke: #14251e;
}
.field {
  fill: none;
  stroke: #b9a8ff;
  stroke-width: 1.8;
  stroke-dasharray: 5 5;
}
.winding {
  fill: none;
  stroke: #e2a15f;
  stroke-width: 4;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.thing {
  fill: #35473f;
  stroke: #cfe0d6;
  stroke-width: 1.8;
}
.name {
  fill: #fff;
  font-size: 12.5px;
  font-weight: 700;
  text-anchor: middle;
}
.gate {
  stroke: #cfe0d6;
  stroke-width: 4;
  stroke-linecap: round;
}
.arrow.broken {
  fill: #4a4f4c;
}
.gap {
  fill: #ffffff0a;
  stroke: #dcebe2;
  stroke-width: 1.6;
  stroke-dasharray: 4 4;
}
@keyframes ring {
  from {
    opacity: 0.25;
  }
}
@media (prefers-reduced-motion: reduce) {
  .sound {
    animation: none;
  }
}
</style>
