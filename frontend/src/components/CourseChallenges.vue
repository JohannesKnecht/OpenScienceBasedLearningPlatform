<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue'
import type { CourseChallenge } from '../content/model'
import { t } from '../lib/language'
import { useLearningWorkspace } from '../lib/workspace'
import StudyText from './StudyText.vue'

const props = defineProps<{
  courseId?: string
  courseTitle: string
  challenges: CourseChallenge[]
  units?: { id: string; title: string }[]
}>()
const { catalog, content } = useLearningWorkspace()
const dialog = ref<HTMLDialogElement>()
const heading = ref<HTMLHeadingElement>()
const pickerButton = ref<HTMLButtonElement>()
const choosing = ref(false)
const titleId = useId()
const index = ref(-1)
const revealed = ref(false)
const openParts = ref<boolean[]>([])
const earned = ref<number[]>([])
const finalIndex = computed(() => props.challenges.findIndex((item) => item.parts?.length))
const practice = computed(() =>
  finalIndex.value < 0 ? props.challenges : props.challenges.slice(0, finalIndex.value),
)
const practiceCount = computed(() => practice.value.length)
const task = computed(() => props.challenges[index.value])
const related = computed(() =>
  task.value?.targets.flatMap((id) => {
    if (props.units) return []
    const lesson = catalog.getLesson(id)
    return lesson ? [lesson] : []
  }),
)

watch(task, () => {
  revealed.value = false
  openParts.value = []
  earned.value = []
})

function togglePicker() {
  choosing.value = !choosing.value
  revealed.value = false
  if (dialog.value) dialog.value.scrollTop = 0
  pickerButton.value?.focus({ preventScroll: true })
}

function cancelPicker(event: Event) {
  if (!choosing.value) return
  event.preventDefault()
  togglePicker()
}

async function select(position: number) {
  if (props.courseId) await content?.load([props.courseId])
  choosing.value = false
  index.value = position
  await nextTick()
  if (!dialog.value?.open) dialog.value?.showModal()
  heading.value?.focus({ preventScroll: true })
  if (dialog.value) dialog.value.scrollTop = 0
}
</script>

<template>
  <div class="challenge-links">
    <button
      v-if="practiceCount"
      class="challenge-link"
      type="button"
      aria-haspopup="dialog"
      :aria-label="t('Try a challenge in {course}', { course: courseTitle })"
      @click="select(0)"
    >
      <svg
        aria-hidden="true"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-linecap="round"
        stroke-linejoin="round"
        stroke-width="1.8"
      >
        <path d="M5 21V4q4-3 9 0t6 0v10q-2 2-6 0t-9 0" />
      </svg>
      {{ t('Try a challenge') }}
      <span v-if="finalIndex < 0 && practiceCount > 1">{{ practiceCount }}</span>
    </button>
    <button
      v-if="finalIndex >= 0"
      type="button"
      class="final-link"
      aria-haspopup="dialog"
      :aria-label="t('Final problem in {course}', { course: courseTitle })"
      @click="select(finalIndex)"
    >
      <svg
        aria-hidden="true"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-linecap="round"
        stroke-linejoin="round"
        stroke-width="1.8"
      >
        <path d="M2 9l10-5 10 5-10 5zM6 11v6q6 5 12 0v-6m4-2v7" />
      </svg>
      {{ t('Final problem') }}
    </button>
  </div>
  <dialog
    ref="dialog"
    :class="{ capstone: task?.parts?.length, practice: !task?.parts?.length && practiceCount > 1 }"
    :aria-labelledby="titleId"
    @cancel="cancelPicker"
    @close="index = -1"
  >
    <template v-if="task">
      <header>
        <template v-if="task.parts?.length">
          <span class="eyebrow">{{ t('Final problem') }}</span>
          <output :aria-label="t('Self-assessment')"
            >{{ earned.length }} / {{ task.parts.length }}</output
          >
        </template>
        <button
          v-else-if="practiceCount > 1"
          ref="pickerButton"
          type="button"
          class="picker-button"
          :aria-expanded="choosing"
          :aria-label="
            t('Choose a challenge, self-check {n} of {total}', {
              n: index + 1,
              total: practiceCount,
            })
          "
          @click="togglePicker"
        >
          <svg
            aria-hidden="true"
            width="18"
            height="18"
            viewBox="0 0 18 18"
            fill="none"
            stroke="currentColor"
            stroke-width="1.7"
            stroke-linecap="round"
          >
            <path d="M2 4h1m3 0h10M2 9h1m3 0h10M2 14h1m3 0h10" />
          </svg>
          {{ t('Self-check · {n} of {total}', { n: index + 1, total: practiceCount }) }}
          <svg
            aria-hidden="true"
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="m3 6 5 5 5-5" />
          </svg>
        </button>
        <span v-else class="eyebrow">{{
          t('Self-check · {n} of {total}', { n: 1, total: 1 })
        }}</span>
        <button
          type="button"
          class="ui-button close"
          :aria-label="t('Close challenge')"
          @click="dialog?.close()"
        >
          <svg
            width="16"
            height="16"
            aria-hidden="true"
            viewBox="0 0 16 16"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
          >
            <path d="m3 3 10 10M13 3 3 13" />
          </svg>
        </button>
      </header>
      <h2 tabindex="-1" ref="heading" :id="titleId">
        {{ choosing ? t('Choose a challenge') : task.title }}
      </h2>
      <p v-if="!choosing" class="task"><StudyText :text="task.task" /></p>
      <ul v-if="choosing" class="picker-list" :aria-label="t('Practice challenges')">
        <li v-for="(item, position) in practice" :key="position">
          <button
            type="button"
            :aria-current="position === index ? 'true' : undefined"
            @click="select(position)"
          >
            <span>{{ position + 1 }}</span>
            <StudyText :text="item.title" />
          </button>
        </li>
      </ul>
      <template v-else-if="task.parts?.length">
        <p class="tip muted">
          {{
            t(
              'Solve each part before checking your reasoning. This self-check is ungraded and resets on close.',
            )
          }}
        </p>
        <section
          v-for="(part, i) in task.parts"
          :key="i"
          class="part"
          :class="{ earned: earned.includes(i) }"
        >
          <h3 class="eyebrow">{{ t('Part {n}', { n: i + 1 }) }}</h3>
          <p><StudyText :text="part.prompt" /></p>
          <button
            type="button"
            class="solution-toggle"
            :aria-label="
              openParts[i]
                ? t('Hide solution for part {n}', { n: i + 1 })
                : t('Show solution for part {n}', { n: i + 1 })
            "
            :aria-expanded="!!openParts[i]"
            @click="openParts[i] = !openParts[i]"
          >
            {{ openParts[i] ? t('Hide solution') : t('Show solution') }}
            <svg
              aria-hidden="true"
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
            >
              <path d="m3 6 5 5 5-5" />
            </svg>
          </button>
          <div v-if="openParts[i]" class="solution">
            <p><StudyText :text="part.solution" /></p>
            <label>
              <input
                type="checkbox"
                v-model="earned"
                :value="i"
                :aria-label="t('My reasoning was correct for part {n}', { n: i + 1 })"
              />
              {{ t('My reasoning was correct') }}
            </label>
          </div>
        </section>
      </template>
      <template v-else>
        <p class="tip muted">{{ t('Work it out first, then compare your reasoning.') }}</p>
        <button
          type="button"
          class="ui-button reveal"
          :aria-expanded="revealed"
          @click="revealed = !revealed"
        >
          {{ revealed ? t('Hide checks') : t('Show checks') }}
        </button>
        <ol v-if="revealed" :aria-label="t('Solution checks')">
          <li v-for="(check, i) in task.checks" :key="i"><StudyText :text="check" /></li>
        </ol>
      </template>
      <div class="related" v-if="!choosing && units && (revealed || openParts.some(Boolean))">
        <h3>{{ t('Revisit these lessons') }}</h3>
        <p v-for="unit in units.filter((u) => task?.targets.includes(u.id))" :key="unit.id">
          {{ unit.title }}
        </p>
      </div>
      <div class="related" v-if="!choosing && related?.length">
        <h3>{{ t('Related skills') }}</h3>
        <RouterLink
          v-for="lesson in related"
          :key="lesson.id"
          :to="{ name: 'graph', query: { lesson: lesson.id } }"
          @click="dialog?.close()"
        >
          {{ lesson.title }}
        </RouterLink>
      </div>
      <footer v-if="task.parts?.length">
        <button type="button" class="ui-button" @click="dialog?.close()">{{ t('Close') }}</button>
      </footer>
      <footer v-else-if="!choosing && practiceCount > 1">
        <button type="button" class="ui-button" :disabled="index === 0" @click="select(index - 1)">
          {{ t('Previous') }}
        </button>
        <button
          v-if="index + 1 < practiceCount"
          type="button"
          class="ui-button primary"
          @click="select(index + 1)"
        >
          {{ t('Next challenge') }}
        </button>
        <button v-else type="button" class="ui-button primary" @click="dialog?.close()">
          {{ t('Close') }}
        </button>
      </footer>
    </template>
  </dialog>
</template>

<style scoped>
.challenge-links {
  container-type: inline-size;
  display: flex;
  gap: 5px;
  flex-wrap: wrap;
  justify-content: space-between;
  border-top: 1px solid var(--color-border);
  padding-top: 6px;
}
.challenge-links button,
.solution-toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 14px;
  font-weight: 700;
  min-height: 44px;
  background: transparent;
  border: 0;
  color: var(--color-accent);
  padding: 0;
}
.challenge-link:only-child {
  width: 100%;
}
.challenge-links .final-link {
  border-radius: 12px;
  background: #fff2d6;
  color: #774807;
  padding: 0 10px;
}
.challenge-links button:hover,
.solution-toggle:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}
@container (max-width: 278px) {
  .challenge-links button {
    font-size: 13px;
    gap: 4px;
  }
  .challenge-links .final-link {
    padding: 0 6px;
  }
  .challenge-links .challenge-link:not(:only-child) svg {
    display: none;
  }
}
.challenge-link span {
  margin-left: auto;
  background: #e2f5eb;
  border-radius: 20px;
  padding: 1px 8px;
  font-size: 12px;
}
dialog {
  --inset: clamp(16px, 4vw, 28px);
  margin: auto;
  width: min(34rem, 94vw);
  max-height: 88dvh;
  overscroll-behavior: contain;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-card);
  padding: var(--inset);
  box-shadow: 0 12px 60px #102f2633;
  background: var(--color-surface);
  color: var(--color-text);
  overflow-wrap: anywhere;
}
dialog::backdrop {
  background: #102e2766;
}
:global(body:has(dialog.practice[open])) {
  overflow: hidden;
}
header,
footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.close {
  width: 44px;
  padding: 0;
}
dialog.capstone {
  width: min(41rem, 94vw);
}
dialog.capstone,
dialog.practice {
  padding-top: 0;
  scroll-padding-top: 78px;
}
.practice header,
.capstone header {
  position: sticky;
  top: 0;
  z-index: 1;
  padding: 10px var(--inset);
  margin: 0 calc(-1 * var(--inset)) 18px;
  background: var(--color-surface);
  border-bottom: 1px solid var(--color-border);
}
.capstone header .eyebrow {
  color: #774807;
}
.practice header {
  flex-wrap: nowrap;
}
.practice .close {
  flex: none;
}
.picker-button,
.picker-list button {
  display: flex;
  align-items: center;
  gap: 9px;
  min-height: 44px;
  border: 0;
  border-radius: 12px;
  text-align: left;
  background: transparent;
  color: var(--color-heading);
  font-size: 15px;
  font-weight: 650;
  overflow-wrap: anywhere;
}
.picker-button {
  background: #e2f5eb;
  padding: 8px 12px;
  font-size: 14px;
  color: var(--color-accent);
}
@media (max-width: 360px) {
  .picker-button {
    font-size: 13px;
    gap: 6px;
    padding-inline: 8px;
  }
}
.picker-button[aria-expanded='true'] svg:last-child {
  transform: rotate(180deg);
}
.picker-button:hover {
  background: #d3efdf;
}
.picker-list {
  list-style: none;
  padding: 0;
  margin: 14px 0 0;
}
.picker-list button {
  width: 100%;
  padding: 11px 12px;
  background: var(--color-surface-subtle);
}
.picker-list button > span:first-child {
  flex: none;
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: var(--color-surface);
  color: var(--color-accent);
  font-size: 13px;
}
.picker-list button:hover,
.picker-list button[aria-current] {
  background: #e2f5eb;
}
.picker-list button[aria-current] > span:first-child {
  background: var(--color-accent);
  color: white;
}
output {
  margin-right: auto;
  padding: 3px 12px;
  border-radius: 24px;
  background: #fff2d6;
  color: #774807;
  font-size: 14px;
  font-weight: 750;
  font-variant-numeric: tabular-nums;
}
.capstone footer {
  justify-content: end;
}
.part {
  margin-top: 12px;
  border-radius: 15px;
  border: 1px solid var(--color-border);
  padding: 16px 16px 5px;
}
.part.earned {
  border-color: var(--color-progress);
}
.part h3 {
  margin-bottom: 6px;
}
.earned h3::after {
  content: ' ✓';
}
.solution-toggle[aria-expanded='true'] svg {
  transform: rotate(180deg);
}
.solution {
  border-radius: 10px;
  margin: 0 -10px 1px;
  padding: 12px 10px 2px;
  background: #ecf7f0;
  color: #164e3e;
}
.solution label {
  display: flex;
  align-items: center;
  cursor: pointer;
  gap: 9px;
  min-height: 48px;
  margin-top: 10px;
  border-top: 1px solid #c9e6d3;
  font-size: 14px;
  font-weight: 700;
}
.solution input {
  flex: none;
  width: 19px;
  height: 19px;
  accent-color: var(--color-accent);
  cursor: pointer;
}
h2 {
  font-size: clamp(21px, 4vw, 27px);
  margin-top: 8px;
  outline: none;
}
.task {
  font-size: 16px;
  margin: 12px 0 18px;
}
.tip {
  font-size: 14px;
  margin-bottom: 8px;
}
.reveal,
ol {
  background: #ecf7f0;
  color: #164e3e;
}
ol {
  font-size: 15px;
  margin-top: 12px;
  padding: 14px 14px 14px 36px;
  border-radius: 14px;
}
li + li {
  margin-top: 9px;
}
.related,
footer {
  margin-top: 18px;
  border-top: 1px solid var(--color-border);
  padding-top: 14px;
}
.related {
  font-size: 14px;
}
.related a {
  display: block;
  width: fit-content;
  padding: 9px 0;
  font-weight: 600;
}
footer button:disabled {
  opacity: 0.55;
  cursor: default;
}
</style>
