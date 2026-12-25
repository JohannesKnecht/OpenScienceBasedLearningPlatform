<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { t } from '../lib/language'
import { evaluateThreshold, recordings } from './threshold'

const threshold = ref(6)
const previous = ref<number>()
const alarmCost = ref(1)
const missCost = ref(4)
const scores = recordings.map((group) => group.score)
const x = (score: number) => ((score + 0.5) * 100) / scores.length + '%'
const results = computed(() =>
  scores.map((score) => evaluateThreshold(recordings, score, alarmCost.value, missCost.value)),
)
const current = computed(() => results.value[threshold.value]!)
const minimum = computed(() => Math.min(...results.value.map((result) => result.cost)))
const percent = (rate: number | null) =>
  rate === null ? t('Undefined') : t('{n}%', { n: Math.round(100 * rate) })
const counts = {
  hit: (n: number) => (n === 1 ? t('1 hit') : t('{n} hits', { n })),
  miss: (n: number) => (n === 1 ? t('1 miss') : t('{n} misses', { n })),
  call: (n: number) => (n === 1 ? t('1 call') : t('{n} calls', { n })),
  'false alarm': (n: number) => (n === 1 ? t('1 false alarm') : t('{n} false alarms', { n })),
  'other clip': (n: number) => (n === 1 ? t('1 other clip') : t('{n} other clips', { n })),
  'flagged clip': (n: number) => (n === 1 ? t('1 flagged clip') : t('{n} flagged clips', { n })),
}
const count = (n: number, noun: keyof typeof counts) => counts[noun](n)

watch(threshold, (_, old) => {
  previous.value = old
})
const change = computed(() => {
  if (previous.value === undefined)
    return t('Predict first. How many more clips will you flag if you slide to 5?')
  const before = results.value[previous.value]!
  const calls = Math.abs(current.value.hits - before.hits)
  const others = Math.abs(current.value.falseAlarms - before.falseAlarms)
  const values = {
    from: previous.value,
    to: threshold.value,
    hits: count(calls, 'hit'),
    alarms: count(others, 'false alarm'),
  }
  return threshold.value < previous.value
    ? t('{from} → {to} · Added {hits} and {alarms}.', values)
    : t('{from} → {to} · Removed {hits} and {alarms}.', values)
})
const description = recordings
  .map(({ score, calls, others }) =>
    t('Score {score} has {calls} and {others}.', {
      score,
      calls: count(calls, 'call'),
      others: count(others, 'other clip'),
    }),
  )
  .join(' ')
</script>

<template>
  <article class="lab">
    <RouterLink :to="{ name: 'course', params: { courseId: 'machine-learning' } }">{{
      t('← Machine Learning')
    }}</RouterLink>
    <header>
      <svg class="owl" viewBox="0 0 124 102" aria-hidden="true">
        <circle cx="61" cy="51" r="48" fill="#e1efe6" />
        <path d="M92 12a14 14 0 1 0 17 20A17 17 0 0 1 92 12" fill="#dfa048" />
        <path
          d="M9 85Q55 74 105 85M85 81l14-10M37 79 21 68"
          fill="none"
          stroke="#755338"
          stroke-width="4"
          stroke-linecap="round"
        />
        <path d="M34 22l16 8q9-2 17 0l16-8-4 19q13 39-20 39T38 41Z" fill="currentColor" />
        <path d="M42 67Q40 51 58 51T75 67Q73 79 58 79T42 67" fill="#90be9f" />
        <path
          d="M49 63l3 2 3-2m6 0 3 2 3-2m-12 9 3 2 3-2"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
        />
        <g v-for="cx in [48, 68]" :key="cx">
          <circle :cx="cx" cy="45" r="11" fill="#fffdf3" />
          <circle :cx="cx" cy="45" r="5" fill="#213e33" />
          <circle :cx="cx - 1" cy="43" r="1.5" fill="white" />
        </g>
        <path d="M53 51h10l-5 8z" fill="#e49a39" />
      </svg>
      <p class="eyebrow">{{ t('Machine Learning · Lab') }}</p>
      <h1 class="page-title">{{ t('Find the owl calls') }}</h1>
      <p>
        {{
          t(
            'A model scores 24 fictional forest clips from 0 to 10. Higher scores suggest an owl. A listener confirmed calls in just 4 clips. Which clips would you flag for review?',
          )
        }}
      </p>
    </header>
    <section class="panel">
      <h2>
        <label for="cutoff"
          >{{ t('Decision threshold') }} <b aria-hidden="true">{{ threshold }}</b></label
        >
      </h2>
      <p id="rule">
        {{ t('Flag every clip scoring') }}
        <strong>{{ t('{threshold} or higher', { threshold }) }}</strong
        >. {{ t('Tied clips move together.') }}
      </p>
      <div class="legend">
        <span><i class="call"></i>{{ t('Owl call') }}</span>
        <span><i class="other"></i>{{ t('Other') }}</span>
        <span><i class="flag"></i>{{ t('Flagged') }}</span>
      </div>
      <svg
        class="chart"
        role="img"
        :aria-label="t('Clips by score. {description}', { description })"
      >
        <rect :x="x(threshold - 0.5)" y="0" width="100%" height="130" fill="#ddf3e7" />
        <line
          :x1="x(threshold - 0.5)"
          :x2="x(threshold - 0.5)"
          y2="130"
          stroke="currentColor"
          stroke-width="3"
        />
        <g v-for="{ score, calls, others } in recordings" :key="score">
          <line
            :x1="x(score)"
            :x2="x(score)"
            y1="8"
            y2="99"
            stroke="#b3c5b7"
            stroke-dasharray="2 4"
          />
          <circle
            v-for="n in others"
            :key="n"
            :cx="x(score)"
            :cy="110 - n * 22"
            r="7"
            stroke="#526a5c"
            stroke-width="2"
            fill="white"
          />
          <rect
            v-for="n in calls"
            :key="'call-' + n"
            :x="x(score)"
            :y="103 - (others + n) * 22"
            width="14"
            height="14"
            rx="3"
            transform="translate(-7)"
            fill="currentColor"
          />
          <text
            :x="x(score)"
            y="119"
            text-anchor="middle"
            :font-weight="score === threshold ? 800 : 550"
          >
            {{ score }}
          </text>
        </g>
      </svg>
      <input
        id="cutoff"
        v-model.number="threshold"
        type="range"
        min="0"
        max="10"
        step="1"
        aria-describedby="rule"
      />
      <p class="change" role="status">{{ change }}</p>
      <div class="outcomes">
        <table>
          <caption>
            {{
              t('Confusion matrix')
            }}
          </caption>
          <thead>
            <tr>
              <th scope="col">{{ t('Actual') }}</th>
              <th scope="col">{{ t('Flagged') }}</th>
              <th scope="col">{{ t('Skipped') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">{{ t('Owl call') }}</th>
              <td>
                <b>{{ current.hits }}</b
                >{{ t('Hits') }}
              </td>
              <td class="error">
                <b>{{ current.misses }}</b
                >{{ t('Misses') }}
              </td>
            </tr>
            <tr>
              <th scope="row">{{ t('Other') }}</th>
              <td class="error">
                <b>{{ current.falseAlarms }}</b
                >{{ t('False alarms') }}
              </td>
              <td>
                <b>{{ current.correctSkips }}</b
                >{{ t('Correct skips') }}
              </td>
            </tr>
          </tbody>
        </table>
        <div class="metrics" aria-live="polite" aria-atomic="true">
          <div>
            <h3>
              {{ t('Precision') }} <strong>{{ percent(current.precision) }}</strong>
            </h3>
            <meter
              v-if="current.precision !== null"
              :value="current.precision"
              aria-hidden="true"
            ></meter>
            <p v-if="current.flagged">
              {{
                current.hits === 1
                  ? t('{hits} of {clips} contains calls.', {
                      hits: current.hits,
                      clips: count(current.flagged, 'flagged clip'),
                    })
                  : t('{hits} of {clips} contain calls.', {
                      hits: current.hits,
                      clips: count(current.flagged, 'flagged clip'),
                    })
              }}
            </p>
            <p v-else>{{ t('No clips flagged. We can’t divide by zero.') }}</p>
          </div>
          <div>
            <h3>
              {{ t('Recall') }} <strong>{{ percent(current.recall) }}</strong>
            </h3>
            <meter :value="current.recall ?? 0" aria-hidden="true"></meter>
            <p>
              {{
                current.hits === 1
                  ? t('{hits} of {actual} owl calls was flagged.', {
                      hits: current.hits,
                      actual: current.actual,
                    })
                  : t('{hits} of {actual} owl calls were flagged.', {
                      hits: current.hits,
                      actual: current.actual,
                    })
              }}
            </p>
          </div>
        </div>
      </div>
    </section>
    <section class="panel challenge">
      <h2>{{ t('Find the lowest cost') }}</h2>
      <p>
        {{
          t(
            'A false alarm wastes a review. A miss loses a call. Assign each mistake a cost in points. Correct decisions cost zero.',
          )
        }}
      </p>
      <div class="costs">
        <label
          >{{ t('Per false alarm') }}
          <select v-model.number="alarmCost">
            <option v-for="n in 8" :key="n" :value="n">{{ n }}</option>
          </select>
        </label>
        <label
          >{{ t('Per miss') }}
          <select v-model.number="missCost">
            <option v-for="n in 8" :key="n" :value="n">{{ n }}</option>
          </select>
        </label>
      </div>
      <div class="adjust">
        <button
          type="button"
          class="ui-button"
          :aria-label="t('Lower threshold')"
          :disabled="threshold === 0"
          @click="threshold--"
        >
          −
        </button>
        <strong>{{ t('Threshold {threshold}', { threshold }) }}</strong>
        <button
          type="button"
          class="ui-button"
          :aria-label="t('Raise threshold')"
          :disabled="threshold === 10"
          @click="threshold++"
        >
          +
        </button>
      </div>
      <div class="result" role="status">
        <p>
          {{ count(current.falseAlarms, 'false alarm') }} × {{ alarmCost }} +
          {{ count(current.misses, 'miss') }} × {{ missCost }}
        </p>
        <strong>{{ t('{cost} points', { cost: current.cost }) }}</strong>
        <p v-if="current.cost === minimum">
          {{ t('Lowest cost for these clips! Change one cost. Would you move the threshold?') }}
        </p>
        <p v-else>
          {{ t('Try to reach {minimum} points by changing the threshold.', { minimum }) }}
        </p>
      </div>
    </section>
    <p class="muted">
      {{
        t(
          'These clips helped you choose a threshold. Test it on fresh clips to estimate future costs. This lab awards no lesson credit.',
        )
      }}
    </p>
  </article>
</template>
<style scoped>
.lab {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  max-width: 46rem;
  margin: auto;
  gap: 18px;
  font-variant-numeric: tabular-nums;
}
.lab > a {
  justify-self: start;
}
.owl {
  width: 122px;
  float: right;
  margin: 0 0 6px 16px;
  color: var(--color-accent);
}
.panel {
  padding: clamp(14px, 3vw, 26px);
}
h2,
caption {
  font-size: 20px;
  font-weight: 720;
  line-height: 1.4;
  text-align: left;
  letter-spacing: -0.025em;
  color: var(--color-heading);
  margin-bottom: 6px;
}
b {
  color: var(--color-accent);
  font-size: 22px;
}
h2 b {
  display: inline-block;
  min-width: 2em;
  background: #ddf3e7;
  text-align: center;
  border-radius: 9px;
}
.legend,
.legend span,
h3,
.adjust {
  display: flex;
  align-items: center;
  gap: 7px;
}
.legend {
  margin: 16px 0 9px;
  gap: 6px clamp(10px, 4vw, 26px);
  flex-wrap: wrap;
  font-size: 13px;
  font-weight: 600;
}
i {
  width: 14px;
  height: 14px;
}
.call {
  border-radius: 3px;
  background: var(--color-accent);
}
.other {
  border-radius: 50%;
  border: 2px solid #526a5c;
}
.flag {
  background: #ddf3e7;
  border-left: 3px solid var(--color-accent);
}
.chart {
  display: block;
  width: 100%;
  height: 130px;
  color: var(--color-accent);
  background: var(--color-surface-subtle);
  border-radius: 10px;
  font-size: 14px;
  fill: var(--color-heading);
}
input {
  display: block;
  /* The thumb travels between the centers of the first and last score columns. */
  width: calc(100% * 10 / 11 + 22px);
  margin: auto;
  height: 44px;
  accent-color: var(--color-accent);
  cursor: pointer;
}
@media (forced-colors: none) {
  input {
    appearance: none;
    background: linear-gradient(#b3c5b7, #b3c5b7) center / 100% 5px no-repeat;
  }
  input::-webkit-slider-thumb {
    appearance: none;
    width: 22px;
    height: 22px;
    background: var(--color-accent);
    border-radius: 50%;
  }
  input::-moz-range-thumb {
    width: 22px;
    height: 22px;
    border: 0;
    background: var(--color-accent);
    border-radius: 50%;
  }
}
.change {
  font-size: 14px;
  color: var(--color-accent);
  font-weight: 620;
}
.outcomes {
  margin-top: 18px;
  padding-top: 16px;
  border-top: 1px solid var(--color-border);
  display: grid;
  grid-template-columns: 1.1fr 1fr;
  gap: 24px;
  align-items: center;
}
table {
  width: 100%;
  font-size: 13px;
  border-spacing: 4px;
}
caption {
  font-size: 18px;
}
th {
  text-align: left;
}
th:first-child {
  width: 24%;
}
th:not(:first-child) {
  text-align: center;
}
td {
  width: 38%;
  padding: 6px 4px;
  border-radius: 10px;
  background: #edf6ef;
  text-align: center;
  line-height: 1.3;
}
td b {
  display: block;
}
.error {
  background: #fff3e7;
}
.error b {
  color: #984509;
}
.metrics {
  display: grid;
  gap: 16px;
}
.metrics p,
.muted,
.result {
  font-size: 14px;
}
h3 {
  justify-content: space-between;
  font-size: 16px;
}
h3 strong,
.result strong {
  color: var(--color-accent);
  font-size: 20px;
}
meter {
  display: block;
  width: 100%;
  height: 14px;
  margin: 4px 0;
}
meter::-webkit-meter-bar {
  background: #e8eee8;
  border: 0;
}
meter::-webkit-meter-optimum-value {
  background: var(--color-accent);
}
meter::-moz-meter-bar {
  background: var(--color-accent);
}
.costs {
  margin: 16px 0;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.costs label {
  font-size: 14px;
  font-weight: 650;
}
select {
  display: block;
  width: 100%;
  min-height: 44px;
  padding: 8px;
  margin-top: 5px;
  border-radius: 10px;
  background: white;
  color: var(--color-heading);
  border: 1px solid var(--color-border);
}
.adjust {
  justify-content: center;
  gap: 12px;
}
.adjust button {
  font-size: 20px;
  width: 44px;
  padding: 4px;
}
button:disabled {
  opacity: 0.45;
  cursor: default;
}
.result {
  margin-top: 16px;
  padding: 12px;
  text-align: center;
  border-radius: 12px;
  background: var(--color-surface-subtle);
}
@media (max-width: 900px) {
  .outcomes {
    grid-template-columns: 1fr;
    gap: 14px;
  }
}
@media (max-width: 560px) {
  .owl {
    width: 60px;
    margin-left: 4px;
  }
  .page-title {
    font-size: 26px;
  }
  header > p:last-child {
    clear: both;
  }
  .lab {
    gap: 14px;
  }
  .panel,
  header {
    font-size: 14px;
  }
  h2 {
    font-size: 18px;
  }
  .legend {
    font-size: 12px;
  }
}
</style>
