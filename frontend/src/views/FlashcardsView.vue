<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useLearningProgress } from '../lib/progress'
import {
  chooseFlashcards,
  flashcardKinds,
  flashcardStorageKey,
  goodFlashcardInterval,
  rateFlashcard,
  readFlashcardSchedule,
  writeFlashcardSchedule,
  type CardFilter,
  type CardKind,
  type CardRating,
} from '../lib/flashcards'

const labels: Record<CardFilter, string> = {
  all: 'All cards',
  translation: 'Translation',
  definition: 'Definition',
  theorem: 'Theorem',
}
const filters: readonly CardFilter[] = ['all', ...flashcardKinds]
const filter = ref<CardFilter>('all')
const state = ref(readFlashcardSchedule())
const now = ref(Date.now())
const { isSkillMastered } = useLearningProgress()
const queue = computed(() =>
  chooseFlashcards(state.value, filter.value, now.value, { isSkillMastered }),
)
const selectedId = ref<string>()
const current = computed(
  () => queue.value.due.find((card) => card.id === selectedId.value) ?? queue.value.due[0],
)
const answerVisible = ref(false)
const limitations = ref(false)
const sessionReviews = ref(0)
const promptHeading = ref<HTMLElement>()
const answerHeading = ref<HTMLElement>()
const completeHeading = ref<HTMLElement>()
let timer: ReturnType<typeof setInterval> | undefined

const goodDays = computed(() =>
  current.value ? goodFlashcardInterval(state.value, current.value.id) : 1,
)
const nextDue = computed(() => {
  const dueAt = queue.value.nextDueAt
  if (dueAt === null) return null
  const minutes = Math.max(1, Math.ceil((dueAt - now.value) / 60_000))
  if (minutes < 60) return minutes === 1 ? 'in about a minute' : `in about ${minutes} minutes`
  return `on ${new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(dueAt)}`
})

watch(
  () => current.value?.id,
  (id) => {
    selectedId.value = id
    answerVisible.value = false
  },
  { immediate: true },
)

function refreshClock() {
  now.value = Date.now()
}

function syncProgress(event: StorageEvent) {
  if ((event.key === flashcardStorageKey || event.key === null) && !limitations.value) {
    state.value = readFlashcardSchedule()
    refreshClock()
  }
}

function selectFilter(kind: CardFilter) {
  if (filter.value === kind) return
  selectedId.value = undefined
  answerVisible.value = false
  filter.value = kind
  refreshClock()
}

async function revealAnswer() {
  answerVisible.value = true
  await nextTick()
  answerHeading.value?.focus()
}

async function rate(rating: CardRating) {
  const card = current.value
  if (!card || !answerVisible.value) return
  answerVisible.value = false
  refreshClock()
  state.value = rateFlashcard(state.value, card.id, rating, now.value)
  limitations.value = !writeFlashcardSchedule(state.value)
  sessionReviews.value += 1
  await nextTick()
  ;(promptHeading.value ?? completeHeading.value)?.focus()
}

onMounted(() => {
  timer = setInterval(refreshClock, 5_000)
  window.addEventListener('focus', refreshClock)
  window.addEventListener('storage', syncProgress)
})
onBeforeUnmount(() => {
  clearInterval(timer)
  window.removeEventListener('focus', refreshClock)
  window.removeEventListener('storage', syncProgress)
})
</script>

<template>
  <div class="flashcards-page">
    <header>
      <p class="eyebrow">Spaced recall</p>
      <h1>Flashcards</h1>
      <p class="muted">
        Try to recall the answer before you reveal it. Your ratings only affect this deck.
      </p>
    </header>

    <nav class="card-filters" aria-label="Flashcard type">
      <button
        v-for="kind in filters"
        :key="kind"
        type="button"
        :aria-pressed="filter === kind"
        @click="selectFilter(kind)"
      >
        {{ labels[kind] }}
      </button>
    </nav>

    <p class="deck-status">
      <span
        >{{ queue.due.length }} ready · {{ queue.size }} in deck<span v-if="queue.locked">
          · {{ queue.locked }} locked</span
        ></span
      >
      <span v-if="sessionReviews">{{ sessionReviews }} rated this visit</span>
    </p>

    <section
      v-if="current"
      :key="current.id"
      class="panel study-card"
      aria-label="Current flashcard"
    >
      <div>
        <p class="eyebrow">{{ labels[current.kind] }}</p>
        <h2 ref="promptHeading" class="card-prompt" tabindex="-1">{{ current.front }}</h2>
      </div>

      <button
        v-if="!answerVisible"
        type="button"
        class="ui-button primary reveal-button"
        @click="revealAnswer"
      >
        Reveal answer
      </button>

      <template v-else>
        <div class="card-back">
          <h3 ref="answerHeading" tabindex="-1">Answer</h3>
          <p>{{ current.back }}</p>
          <a :href="current.source.url" rel="noopener noreferrer" target="_blank">
            {{ current.source.label }}
          </a>
        </div>

        <p class="muted">How well did you recall the answer?</p>
        <div class="rating-buttons">
          <button type="button" class="ui-button" @click="rate('again')">
            <strong>Again</strong>
            <span>Missed it · about 1 min</span>
          </button>
          <button type="button" class="ui-button primary" @click="rate('good')">
            <strong>Good</strong>
            <span>Recalled it · {{ goodDays }} {{ goodDays === 1 ? 'day' : 'days' }}</span>
          </button>
        </div>
      </template>
    </section>

    <section v-else class="panel study-card caught-up">
      <h2 ref="completeHeading" tabindex="-1">You’re caught up</h2>
      <p v-if="nextDue">
        The next {{ filter === 'all' ? '' : labels[filter].toLowerCase() + ' ' }}card is due
        {{ nextDue }}.
      </p>
      <p v-if="queue.locked" class="muted">Some cards need a prerequisite lesson or card first.</p>
      <p v-if="filter !== 'all'">
        <button type="button" class="ui-button" @click="selectFilter('all')">
          Check all cards
        </button>
      </p>
    </section>

    <p v-if="limitations" class="muted" role="status">
      Browser storage was unavailable. Progress may not survive a reload.
    </p>
    <p v-else class="muted">No account needed. Flashcard progress is saved only in this browser.</p>
  </div>
</template>

<style scoped>
.flashcards-page {
  display: grid;
  gap: 1rem;
  max-width: 46rem;
  margin-inline: auto;
}
.flashcards-page h1 {
  margin: 0.25rem 0 0.45rem;
}
.card-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
}
.card-filters button {
  min-height: 2.75rem;
  padding: 0.45rem 0.8rem;
  color: inherit;
  font: inherit;
  font-size: 0.9rem;
  cursor: pointer;
  border: 1px solid #637765;
  border-radius: 999px;
  background: transparent;
}
.card-filters button[aria-pressed='true'] {
  border-color: #315445;
  background: #e2eee4;
  color: #233d2f;
  font-weight: 650;
}
.deck-status {
  display: flex;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.25rem 1rem;
  margin: 0;
  font-size: 0.9rem;
}
.study-card {
  display: grid;
  gap: 1rem;
  padding: clamp(1rem, 3.5vw, 2rem);
}
.card-prompt {
  margin: 0.35rem 0 0;
  line-height: 1.3;
}
.card-back {
  padding: 1rem;
  border: 1px solid #a7bba9;
  border-radius: 0.65rem;
  background: #edf4ed;
  color: #233d2f;
}
.card-back > :first-child {
  margin-top: 0;
}
.card-back p {
  margin-bottom: 0.65rem;
}
.card-back a {
  color: #284f3b;
  overflow-wrap: anywhere;
}
.reveal-button {
  width: fit-content;
}
.rating-buttons {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.75rem;
}
.rating-buttons button {
  flex-direction: column;
  min-height: 4.5rem;
  gap: 0.2rem;
}
.rating-buttons span {
  font-size: 0.8rem;
}
.caught-up h2,
.caught-up p {
  margin: 0;
}
@media (max-width: 340px) {
  .rating-buttons {
    grid-template-columns: 1fr;
  }
}
</style>
