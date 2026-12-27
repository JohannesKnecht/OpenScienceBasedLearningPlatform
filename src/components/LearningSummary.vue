<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { datesOf, localDate } from '../lib/days'
import { locale, t } from '../lib/language'
import { morning } from '../lib/memory'
import { useLearningWorkspace } from '../lib/workspace'

const props = defineProps<{ now: number; lessons: number }>()
const { progress, session } = useLearningWorkspace()
const active = computed(() => new Set(session.active ? datesOf(progress.progressState.days) : []))
const days = computed(() => active.value.size)
const summary = ref<HTMLElement>()
async function show() {
  session.begin()
  await nextTick()
  summary.value?.focus({ preventScroll: true })
  summary.value?.scrollIntoView({ block: 'nearest' })
}
const today = computed(() => morning(props.now))
const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short' })
const fullDate = new Intl.DateTimeFormat(locale, { dateStyle: 'full' })
const week = computed(() =>
  Array.from({ length: 7 }, (_, i) => {
    const iso = localDate(today.value, i - 6)
    const date = new Date(iso + 'T12:00')
    return {
      iso,
      short: weekday.format(date).replace(/\.$/, ''),
      label: fullDate.format(date),
      learned: active.value.has(iso),
    }
  }),
)
</script>

<template>
  <section class="summary" aria-labelledby="stats-heading">
    <div class="summary-title">
      <h2 id="stats-heading">{{ t('Learning stats') }}</h2>
      <RouterLink to="/can"
        >{{ t('View calendar') }}
        <svg aria-hidden="true" viewBox="0 0 20 20"><path d="m8 5 5 5-5 5" /></svg>
      </RouterLink>
    </div>
    <div class="stats-card" :class="{ preview: !session.active }">
    <div ref="summary" class="numbers" id="stats-values" tabindex="-1" aria-live="polite">
      <div class="total">
        <svg class="badge" aria-hidden="true" viewBox="0 0 32 32">
          <path d="M16 10c-3-3-8-3-12-2v16q7-2 12 2 5-4 12-2V8c-4-1-9-1-12 2v16" />
          <path d="m20 14 2 2 4-5" />
        </svg>
        <div>
          <strong data-learned>{{ session.active ? lessons.toLocaleString(locale) : '—' }}</strong>
          <span>{{ t('Lessons learned') }}</span>
        </div>
      </div>
      <div class="total">
        <svg class="badge days" aria-hidden="true" viewBox="0 0 32 32">
          <rect x="5" y="7" width="22" height="20" rx="4" />
          <path d="M11 4v6m10-6v6M5 14h22m-15 6 3 3 5-5" />
        </svg>
        <div>

          <strong data-days>{{ !session.active || (lessons && !days) ? '—' : days.toLocaleString(locale) }}</strong>
          <span>{{ t('Learning days') }}</span>
        </div>
      </div>
      <div class="week">
        <h3>{{ t('Last 7 days') }}</h3>
        <ol>
          <li v-for="day in week" :key="day.iso">
            <time
              :datetime="day.iso"
              :aria-label="
                !session.active ? day.label : day.label + ', ' + (day.learned ? t('Learning day') : t('No recorded activity'))
              "
              :class="{ active: day.learned }"
            >
              <svg v-if="day.learned" viewBox="0 0 20 20" aria-hidden="true">
                <path d="m5 10 3.5 3.5L15 7" />
              </svg>
            </time>
            <span aria-hidden="true">{{ day.short }}</span>
          </li>
        </ol>
      </div>
    </div>
    <div v-if="!session.active" class="open-stats">
      <span>{{ t('Your progress stays in this browser.') }}</span>
      <button type="button" class="ui-button primary" data-show-progress aria-controls="stats-values" @click="show">
        {{ t('Show my progress') }}
      </button>
    </div>
    <p v-else-if="lessons && !days" class="open-stats">
      {{ t('Your saved progress has no dates for these lessons.') }}
    </p>
    </div>
  </section>
</template>

<style scoped>
.summary-title,
.numbers,
.total,
ol,
a {
  display: flex;
  align-items: center;
}
.summary-title,
ol {
  justify-content: space-between;
}
.summary-title {
  gap: 8px;
  margin-bottom: 6px;
}
h2 {
  font-size: clamp(18px, 2vw, 22px);
  letter-spacing: -0.04em;
}
a {
  font-size: 13px;
  font-weight: 680;
  gap: 3px;
  text-decoration: none;
  min-height: 44px;
}
a:hover {
  text-decoration: underline;
}
svg {
  flex: none;
  width: 18px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.stats-card {
  background: white;
  border: 1px solid var(--color-border);
  border-radius: 22px;
  box-shadow: 0 3px 14px #22493806;
}
.open-stats {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px 20px;
  padding: 12px clamp(14px, 2.4vw, 28px);
  border-top: 1px solid var(--color-border);
  color: var(--color-text-soft);
  font-size: 14px;
}
.preview time {
  border: 1px dashed #b6c8bc;
  background: transparent;
}
.preview strong { color: var(--color-text-muted); }
.numbers {
  border-radius: 22px;
  padding: clamp(20px, 2.4vw, 32px);
}
.total {
  flex: 1 1 0;
  gap: clamp(10px, 1.3vw, 17px);
  justify-content: center;
}
.total + .total,
.week {
  border-left: 1px solid #e2e8e4;
}
.badge {
  width: clamp(42px, 4vw, 54px);
  padding: 10px;
  stroke-width: 2.1;
  background: #e4f4e9;
  color: #17684d;
  border-radius: 17px;
}
.days {
  background: #fff0de;
  color: #ae4f19;
}
strong {
  display: block;
  line-height: 1.18;
  font-size: clamp(24px, 2.7vw, 32px);
  font-weight: 780;
  color: #153d34;
  font-variant-numeric: tabular-nums;
}
.total span,
h3 {
  color: var(--color-text-soft);
  font-weight: 560;
  font-size: 13px;
  letter-spacing: 0;
}
.week {
  padding-left: clamp(20px, 3.25vw, 48px);
  flex: 1.3 1 0;
}
ol {
  gap: 4px;
  list-style: none;
  padding: 0;
  margin-top: 10px;
}
li {
  display: grid;
  justify-items: center;
  gap: 4px;
  color: var(--color-text-muted);
  font-weight: 600;
  font-size: 11px;
}
time {
  width: 26px;
  height: 26px;
  background: #edf2ee;
  border-radius: 50%;
  display: grid;
  place-items: center;
}
li:last-child {
  color: var(--color-accent);
  font-weight: 800;
}
li:last-child time {
  outline: 1.5px solid var(--color-accent);
  outline-offset: 2px;
}
time.active {
  background: var(--color-accent);
  color: white;
}
@media (max-width: 800px) {
  .numbers {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 18px 0;
    padding: 18px;
  }
  .week {
    grid-column: 1 / -1;
    border: 0;
    padding: 14px 0 0;
    border-top: 1px solid var(--color-border);
  }
  .total {
    align-items: flex-start;
  }
}
@media (max-width: 480px) {
  .open-stats .ui-button { width: 100%; }
  .numbers {
    padding: 16px 14px;
    align-items: flex-start;
  }
  .total {
    justify-content: flex-start;
    gap: 7px;
  }
  .total:first-child {
    padding-right: 7px;
  }
  .total + .total {
    padding-left: 12px;
  }
  .badge {
    width: 32px;
    padding: 6px;
    border-radius: 11px;
  }
  .total span {
    display: block;
    font-size: 12px;
    line-height: 1.4;
    margin-top: 3px;
  }
  .summary-title a {
    font-size: 12px;
    gap: 0;
  }
}
@media (max-width: 349px) {
  .total {
    flex-direction: column;
  }
  .badge {
    display: none;
  }
}
</style>
