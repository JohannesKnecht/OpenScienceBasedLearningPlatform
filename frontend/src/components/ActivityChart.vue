<script setup lang="ts">
import { computed, ref } from 'vue'
import { useLearningProgress } from '../lib/workspace'
import { activityDays } from '../lib/activity'
import { locale, t } from '../lib/language'

const props = defineProps<{ now: number }>()
const progress = useLearningProgress()
const offset = ref(0)
const selected = ref(6)
const days = computed(() => progress.recentActivity(7 + offset.value, props.now).slice(0, 7))
const peak = computed(() => Math.max(1, ...days.value.map((d) => d.total)))
const active = computed(() => days.value.filter((d) => d.total > 0).length)
const current = computed(() => days.value[selected.value]!)
const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short' })
const shortDate = new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' })
function dateText(date: string, format = shortDate) {
  return format.format(new Date(date + 'T12:00:00'))
}
function turn(delta: number) {
  offset.value += delta
  selected.value = 6
}
</script>
<template>
  <section class="activity panel" aria-labelledby="activity-title">
    <header>
      <div>
        <h2 id="activity-title">{{ t('Learning activity') }}</h2>
        <p class="range">
          {{ dateText(days[0]!.date) }} – {{ dateText(days[6]!.date) }} ·
          {{ active === 1 ? t('1 active day') : t('{n} active days', { n: active }) }}
        </p>
      </div>
      <div class="turn">
        <button
          type="button"
          :aria-label="t('Previous seven days')"
          :disabled="offset + 14 > activityDays"
          @click="turn(7)"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m15 6-6 6 6 6" /></svg>
        </button>
        <button
          type="button"
          :aria-label="t('Next seven days')"
          :disabled="offset === 0"
          @click="turn(-7)"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m9 6 6 6-6 6" /></svg>
        </button>
      </div>
    </header>
    <div class="week" role="group" :aria-label="t('Choose a day for details')">
      <button
        v-for="(day, index) in days"
        :key="index"
        type="button"
        :aria-pressed="selected === index"
        :aria-label="
          t('{date}, {cards} card ratings, {answers} answers', {
            date: dateText(day.date),
            cards: day.cards,
            answers: day.answers,
          })
        "
        @click="selected = index"
      >
        <span class="column">
          <strong>{{ day.total }}</strong>
          <span
            class="bar"
            :style="{ height: day.total ? 'calc((100% - 25px) * ' + day.total / peak + ')' : '0' }"
          >
            <span class="cards" :style="{ flex: day.cards }"></span>
            <span class="answers" :style="{ flex: day.answers }"></span>
          </span>
        </span>
        <span class="weekday">{{
          index === 6 && !offset ? t('Today') : dateText(day.date, weekday)
        }}</span>
      </button>
    </div>
    <div class="breakdown" aria-live="polite">
      <strong>{{ dateText(current.date) }}</strong>
      <span
        ><i class="cards"></i
        >{{
          current.cards === 1 ? t('1 card rating') : t('{n} card ratings', { n: current.cards })
        }}</span
      >
      <span
        ><i class="answers"></i
        >{{
          current.answers === 1 ? t('1 answer') : t('{n} answers', { n: current.answers })
        }}</span
      >
    </div>
  </section>
</template>
<style scoped>
.activity {
  margin: auto;
  max-width: 46rem;
  width: 100%;
  padding: clamp(16px, 3vw, 26px);
  font-variant-numeric: tabular-nums;
}
header,
.turn,
.breakdown,
.breakdown span {
  display: flex;
  align-items: center;
}
header {
  justify-content: space-between;
  gap: 6px;
}
h2 {
  font-size: clamp(18px, 3vw, 23px);
}
.range,
.breakdown {
  font-size: 13px;
  color: var(--color-text-soft);
}
.range {
  margin-top: 5px;
}
button {
  color: inherit;
  background: transparent;
  border: 0;
  padding: 0;
  border-radius: 12px;
}
.turn {
  gap: 4px;
}
.turn button {
  display: grid;
  place-items: center;
  width: 42px;
  height: 42px;
  border: 1px solid var(--color-border);
}
button:disabled {
  opacity: 0.35;
  cursor: default;
}
button:enabled:hover {
  background: #f2f7f3;
}
svg {
  width: 20px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.week {
  margin: 18px -5px 14px;
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  font-size: 12px;
}
.week button {
  display: grid;
  gap: 6px;
  padding: 8px 0;
  place-items: center;
}
.week button[aria-pressed='true'] {
  background: #eaf5ee;
  font-weight: 800;
  color: #134e3d;
}
.column {
  display: flex;
  width: 100%;
  height: clamp(94px, 14vw, 132px);
  flex-direction: column;
  justify-content: flex-end;
  align-items: center;
  gap: 5px;
}
.column strong {
  font-size: 12px;
}
.bar {
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  min-height: 4px;
  width: min(56%, 40px);
  border-radius: 8px 8px 3px 3px;
  overflow: hidden;
  background: #d9e3dd;
}
.cards {
  background: #ee9852;
}
.answers {
  background: #13735b;
}
.breakdown {
  border-top: 1px solid var(--color-border);
  padding-top: 14px;
  gap: 6px 18px;
  flex-wrap: wrap;
}
.breakdown strong {
  color: var(--color-heading);
  margin-right: auto;
}
.breakdown i {
  width: 10px;
  height: 10px;
  border-radius: 3px;
  margin-right: 6px;
}
@media (max-width: 420px) {
  .turn button {
    width: 36px;
  }
  .range,
  .breakdown {
    font-size: 12px;
  }
  .breakdown {
    column-gap: 10px;
  }
  .weekday {
    font-size: 11px;
  }
}
</style>
