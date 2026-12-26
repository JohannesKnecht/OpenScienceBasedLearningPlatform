<script setup lang="ts">
import { computed, ref } from 'vue'
import { datesOf, localDate, type Days } from '../lib/days'
import { keepHere, keptHere } from '../lib/goBack'
import { language, locale, t } from '../lib/language'
import { morning } from '../lib/memory'
import { useLearningClock } from '../lib/useLearningClock'

const props = defineProps<{ lessons: number; days?: Days }>()
const recorded = computed(() => new Set(datesOf(props.days)))
// Early copies kept the completed lessons without recording their dates.
const undated = computed(() => props.lessons > 0 && !recorded.value.size)

const now = useLearningClock()
const start = computed(() => morning(now.value))
const today = computed(() => localDate(start.value))
const current = computed(() => {
  const date = new Date(start.value)
  return date.getFullYear() * 12 + date.getMonth()
})
// Different months have different heights. A step back must find the same line below the calendar.
const chosen = ref(keptHere<number>('calendarMonth'))
const shown = computed(() => Math.min(chosen.value ?? current.value, current.value))
const previous = ref<HTMLButtonElement>()
function move(by: number) {
  const next = shown.value + by
  chosen.value = next < current.value ? next : undefined
  keepHere('calendarMonth', chosen.value)
  // Keep the keyboard in the calendar when the next button becomes disabled.
  if (shown.value === current.value) previous.value?.focus({ preventScroll: true })
}

const firstWeekday = language === 'de' ? 1 : 0
const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short' })
const fullDate = new Intl.DateTimeFormat(locale, { dateStyle: 'long' })
const monthName = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' })

const month = computed(() => {
  const first = new Date(Math.floor(shown.value / 12), shown.value % 12, 1)
  const leading = (first.getDay() + 7 - firstWeekday) % 7
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  const dateOf = (day: number) => new Date(first.getFullYear(), first.getMonth(), day, 12)
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    weekday.format(dateOf(1 - leading + i)).replace(/\.$/, ''),
  )
  const weeks = []
  for (let week = 1 - leading; week <= last; week += 7) {
    weeks.push(
      Array.from({ length: 7 }, (_, i) => {
        const day = week + i
        if (day < 1 || day > last) return
        const date = dateOf(day)
        const key = localDate(date.getTime())
        const learned = recorded.value.has(key)
        const label =
          fullDate.format(date) + ', ' + (learned ? t('Learning day') : t('No recorded activity'))
        return { day, key, learned, label }
      }),
    )
  }
  return { name: monthName.format(first), weekdays, weeks }
})
</script>

<template>
  <section class="panel stats" aria-labelledby="stats-heading">
    <div class="summary">
      <h2 id="stats-heading">{{ t('Learning stats') }}</h2>
      <div class="totals">
        <strong>
          <svg viewBox="0 0 32 32" aria-hidden="true">
            <path d="M16 10c-3-3-8-3-12-2v16q7-2 12 2 5-4 12-2V8c-4-1-9-1-12 2v16" />
            <path d="m20 14 2 2 4-5" />
          </svg>
          <span>{{
            lessons === 1 ? t('1 lesson learned') : t('{n} lessons learned', { n: lessons })
          }}</span>
        </strong>
        <strong v-if="!undated">
          <svg viewBox="0 0 32 32" aria-hidden="true">
            <rect x="5" y="7" width="22" height="20" rx="4" />
            <path d="M11 4v6m10-6v6M5 14h22m-15 6 3 3 5-5" />
          </svg>
          <span>{{
            recorded.size === 1
              ? t('1 day with learning')
              : t('{n} days with learning', { n: recorded.size })
          }}</span>
        </strong>
      </div>
      <p v-if="undated" class="muted">
        {{ t('Your saved progress has no dates for these lessons.') }}
      </p>
    </div>

    <div class="calendar">
      <div class="month">
        <button ref="previous" type="button" :aria-label="t('Previous month')" @click="move(-1)">
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m13 4-6 6 6 6" /></svg>
        </button>
        <h3 aria-live="polite">{{ month.name }}</h3>
        <button
          type="button"
          :aria-label="t('Next month')"
          :disabled="shown === current"
          @click="move(1)"
        >
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m7 4 6 6-6 6" /></svg>
        </button>
      </div>
      <table :aria-label="month.name">
        <thead>
          <tr>
            <th v-for="name in month.weekdays" :key="name" scope="col">{{ name }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(week, row) in month.weeks" :key="row">
            <td v-for="(date, column) in week" :key="column">
              <time
                v-if="date"
                :datetime="date.key"
                :aria-label="date.label"
                :aria-current="date.key === today ? 'date' : undefined"
                :class="{ learned: date.learned }"
                >{{ date.day }}</time
              >
            </td>
          </tr>
        </tbody>
      </table>
      <div class="legend">
        <span>{{ t('Learning day') }}</span>
        <span>{{ t('Today') }}</span>
      </div>
    </div>
  </section>
</template>

<style scoped>
.stats {
  --forest: #124b40;
  display: grid;
  width: 100%;
  gap: 12px;
  padding: clamp(12px, 3.75vw, 24px);
  box-shadow: 0 3px 14px #22493806;
}
.summary {
  display: grid;
  gap: 10px;
}
h2 {
  color: var(--forest);
  font-size: 19px;
}
.totals {
  display: flex;
  gap: 12px;
  font-size: 13px;
  line-height: 1.4;
}
strong {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 650;
  text-wrap: balance;
}
svg {
  flex: none;
  width: 18px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
strong svg {
  color: #17684d;
  stroke-width: 2.1;
}
strong + strong svg {
  color: #ae4f19;
}
.calendar {
  padding-top: 6px;
  border-top: 1px solid var(--color-border);
}
.month {
  display: flex;
  align-items: center;
  justify-content: space-between;
  text-align: center;
}
h3 {
  font-size: 16px;
}
button {
  display: grid;
  place-items: center;
  flex: none;
  width: 44px;
  height: 44px;
  padding: 0;
  border: none;
  border-radius: 50%;
  color: var(--forest);
  background: transparent;
}
button:disabled {
  color: #b6c1b9;
  cursor: default;
}
button:hover:enabled {
  background: var(--color-surface-subtle);
}
table {
  width: 100%;
  table-layout: fixed;
  border-spacing: 0;
  text-align: center;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}
th {
  padding-bottom: 4px;
  color: var(--color-text-muted);
  font-size: 12px;
  font-weight: 580;
}
td {
  padding: 3px 0;
}
time {
  display: grid;
  place-items: center;
  width: min(26px, 80%);
  aspect-ratio: 1;
  margin: auto;
  border-radius: 50%;
}
.learned,
.legend span:first-child::before {
  background: var(--color-accent);
  color: #fff;
  font-weight: 700;
}
[aria-current='date'] {
  outline: 1.5px solid var(--forest);
  outline-offset: 1.5px;
  font-weight: 750;
}
.legend {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 16px;
  margin-top: 10px;
  color: var(--color-text-soft);
  font-size: 12px;
}
.legend span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.legend span::before {
  content: '';
  width: 11px;
  height: 11px;
  border-radius: 50%;
  border: 1.5px solid var(--color-accent);
}
@media (max-width: 365px) {
  strong svg {
    display: none;
  }
  .totals {
    justify-content: space-between;
  }
}
@media (max-width: 639px) and (max-height: 680px) {
  td {
    padding: 2px 0;
  }
  time {
    width: min(24px, 80%);
  }
  .legend {
    margin-top: 6px;
  }
}
@media (min-width: 640px) {
  .stats {
    grid-template-columns: 2fr 3fr;
    align-items: center;
    gap: 20px;
  }
  .summary {
    gap: 20px;
  }
  .totals {
    flex-direction: column;
    font-size: 15px;
  }
  strong svg {
    width: 36px;
    padding: 6px;
    border-radius: 11px;
    background: #e4f4e9;
  }
  strong + strong svg {
    background: #fff0de;
  }
  .calendar {
    padding: 0 0 0 20px;
    border-top: none;
    border-left: 1px solid var(--color-border);
  }
}
</style>
