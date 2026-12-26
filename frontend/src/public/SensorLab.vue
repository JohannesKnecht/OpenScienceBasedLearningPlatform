<script setup lang="ts">
import { computed, ref } from 'vue'
import { t } from '../lib/language'
import { sensor } from './sensor'
const parts = [4.7, 6.8, 8.2, 10, 15, 22, 30, 33]
const top = ref(10)
const bottom = ref(10)
const load = ref(30)
const cap = ref(100)
const time = ref(2.2)
const model = computed(() => sensor(top.value, bottom.value, load.value, cap.value))
const count = computed(() => model.value.checks.filter((row) => row.ok).length)
const x = (t: number) => 45 + t * 118
const y = (v: number) => 220 - 38 * v
const curve = computed(() =>
  Array.from({ length: 401 }, (_, i) => x(i / 100) + ',' + y(model.value.trace(i / 100))).join(' '),
)
</script>
<template>
  <article class="lab">
    <RouterLink :to="{ name: 'courses' }">{{ t('← Subjects') }}</RouterLink>
    <header>
      <p class="eyebrow">{{ t('Electrical Engineering I · Simulation') }}</p>
      <h1 class="page-title">{{ t('Design a sensor input') }}</h1>
      <p>
        {{
          t(
            'Reduce a 5 V step to 3 V under a 30 kΩ load. Reject a 2 Hz disturbance while reaching 90% of the final reading within 2.2 s. Start with an uncharged capacitor.',
          )
        }}
      </p>
    </header>
    <section class="panel setup">
      <svg
        viewBox="0 0 340 194"
        role="img"
        :aria-label="
          t(
            'Five volt source through the upper resistor to an output. Lower resistor, load and capacitor connect the output to ground in parallel.',
          )
        "
      >
        <g fill="none" stroke="currentColor" stroke-width="2.3">
          <path
            d="M22 44H60v-7h53v14H60v-7m53 0H304V96m-17 0h34m-34 9h34m-17 0v55H22V120m0-40V44m137 0v32h-7v48h14V76h-7m0 48v36m72-116v32h-7v48h14V76h-7m0 48v36m-72 0v10m-13 0h26m-22 6h18m-14 6h10"
          />
          <circle cx="22" cy="100" r="20" />
          <path d="M16 93h12m-6-6v12m-6 10h12" />
        </g>
        <circle cx="159" cy="44" r="4" />
        <circle cx="231" cy="44" r="4" />
        <g font-size="14" font-weight="600">
          <text x="50" y="106">0 → 5 V</text>
          <text x="59" y="25">R₁</text>
          <text x="174" y="106">R₂</text>
          <text x="246" y="106">Rₗ</text>
          <text x="316" y="85">C</text>
          <text x="159" y="25">{{ t('Output') }}</text>
        </g>
      </svg>
      <div class="controls">
        <label
          >{{ t('R₁ · Top')
          }}<select v-model.number="top">
            <option v-for="r in parts" :value="r" :key="r">{{ r }} kΩ</option>
          </select></label
        >
        <label
          >{{ t('R₂ · Bottom')
          }}<select v-model.number="bottom">
            <option v-for="r in parts" :value="r" :key="r">{{ r }} kΩ</option>
          </select></label
        >
        <label
          >{{ t('C · Capacitor')
          }}<select v-model.number="cap">
            <option v-for="c in [100, 150, 220, 470]" :value="c" :key="c">{{ c }} µF</option>
          </select></label
        >
        <label
          >{{ t('Rₗ · Load')
          }}<select v-model.number="load">
            <option v-for="r in [15, 30, 60]" :value="r" :key="r">{{ r }} kΩ</option>
          </select></label
        >
      </div>
    </section>
    <section class="panel">
      <h2>{{ t('Step response') }}</h2>
      <svg
        viewBox="0 0 540 260"
        role="img"
        :aria-label="
          t('Capacitor voltage in volts over four seconds, approaching {voltage} V', {
            voltage: model.voltage.toFixed(3),
          })
        "
      >
        <g v-for="v in [0, 1, 2, 3, 4, 5]" :key="v">
          <path :d="'M45 ' + y(v) + 'h472'" stroke="#cdd8cd" />
          <text x="6" :y="y(v) + 5">{{ v }} V</text>
        </g>
        <text v-for="s in [0, 1, 2, 3, 4]" :key="s" :x="x(s)" y="246" text-anchor="middle">
          {{ s }} s
        </text>
        <path
          :d="'M45 ' + y(0.9 * model.voltage) + 'h472'"
          stroke="#a6591c"
          stroke-dasharray="6 4"
          stroke-width="2"
        />
        <polyline :points="curve" fill="none" stroke="currentColor" stroke-width="4" />
        <line :x1="x(time)" :x2="x(time)" y1="30" y2="220" stroke="currentColor" />
        <circle :cx="x(time)" :cy="y(model.trace(time))" r="6" />
      </svg>
      <label class="cursor"
        >{{
          t('Probe at {time} s · {voltage} V', {
            time: time.toFixed(2),
            voltage: model.trace(time).toFixed(3),
          })
        }}
        <input v-model.number="time" type="range" min="0" max="4" step="0.01" />
      </label>
      <p class="muted">
        {{
          t(
            'Dashed line at 90% of the final value. Cutoff {cutoff} Hz. Gain is relative to the supply.',
            { cutoff: model.cutoff.toFixed(3) },
          )
        }}
      </p>
    </section>
    <section class="panel">
      <h2 aria-live="polite">{{ t('{count} of 5 limits met · {load} kΩ', { count, load }) }}</h2>
      <div v-for="row in model.checks" :key="row.label" class="check">
        <div>
          {{ row.label }}<br /><small>{{ row.limit }}</small>
        </div>
        <strong :class="{ miss: !row.ok }"
          >{{ row.value }} · {{ row.ok ? t('Pass') : t('Miss') }}</strong
        >
      </div>
      <p v-if="load !== 30">
        {{ t('Stress test only. Return to 30 kΩ for the nominal specification.') }}
      </p>
      <p v-else-if="count === 5">
        {{
          t(
            'Nominal design found. Predict what fails at 15 kΩ, then switch the load to test your reasoning.',
          )
        }}
      </p>
    </section>
    <p>
      {{
        t(
          'Ideal components and a zero-impedance supply. This lab uses the exact single-pole model. It awards no lesson credit.',
        )
      }}
    </p>
    <a
      href="https://github.com/JohannesKnecht/OpenScienceBasedLearningPlatform/blob/main/examples/engineering/README.md"
      >{{ t('Open the assignments and grading rubric ↗') }}</a
    >
  </article>
</template>
<style scoped>
.lab {
  display: grid;
  gap: 18px;
  max-width: 48rem;
  margin: auto;
}
.panel {
  padding: clamp(16px, 3vw, 26px);
}
.setup {
  display: grid;
  grid-template-columns: 1.15fr 1fr;
  gap: 18px;
  align-items: center;
}
.controls {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
label {
  display: grid;
  font-size: 14px;
  gap: 5px;
  font-weight: 600;
  min-width: 0;
}
select {
  border: 1px solid var(--color-border);
  border-radius: 8px;
  padding: 8px;
  background: white;
  color: var(--color-heading);
  min-height: 44px;
  width: 100%;
}
svg {
  display: block;
  color: var(--color-accent);
  fill: currentColor;
  width: 100%;
}
.cursor {
  margin: 8px 0;
}
input {
  accent-color: var(--color-accent);
  width: 100%;
  height: 30px;
}
.check {
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-top: 1px solid var(--color-border);
  padding: 12px 0;
  gap: 10px;
  font-size: 14px;
}
h2 {
  font-size: 21px;
  margin-bottom: 12px;
}
strong {
  color: var(--color-accent);
  text-align: right;
}
.miss {
  color: #993e1c;
}
@media (max-width: 680px) {
  .setup {
    grid-template-columns: 1fr;
  }
}
</style>
