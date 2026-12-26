<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch, watchEffect } from 'vue'
import { RouterLink } from 'vue-router'
import { learnersCourses } from '../lib/round'
import { lessonsLearned } from '../lib/smallLessons'
import { useLearningWorkspace } from '../lib/workspace'
import { allTexts, textsOf } from './content'
import { hasDownload, localFile, offline } from './offline'
import { withTexts } from './texts'
import { takeIncoming } from './incoming'
import type { Backup } from './transfer'
import { locale, t } from '../lib/language'

const workspace = useLearningWorkspace()
const { catalog, progress, deck } = workspace
const title = ref<HTMLHeadingElement>()
const shareResult = ref<HTMLElement>()
const createLink = ref<HTMLButtonElement>()
const linkInput = ref<HTMLInputElement>()
const openFile = ref<HTMLButtonElement>()
const fileInput = ref<HTMLInputElement>()
/** A copy that waits for the decision of the learner. */
const preview = ref<Backup>()
/** A copy has just been added. */
const back = ref(false)
const notice = ref('')
const status = ref<HTMLElement>()
/** The link that waits for a tap. It is empty if there can be none, for example because it would be too long. */
const ready = ref<string>()
const link = ref('')
const qr = ref('')
const busy = ref(false)

const mine = computed(() => lessonsLearned(progress.progressState))
const blank = computed(() => !Object.keys(progress.progressState.ideas ?? {}).length)

watch(
  notice,
  (message) => {
    if (message) status.value?.scrollIntoView({ block: 'nearest' })
  },
  { flush: 'post' },
)

function snapshot() {
  const learning = progress.progressState
  const skillProgress = Object.fromEntries(
    Object.entries(learning.skillProgress).filter(
      ([, s]) =>
        s.state !== 'not_started' ||
        s.lastAssessedAt ||
        // Only progress from the time before a lesson had one date has this field.
        s.reviewDueAt ||
        s.masteryAchievedAt ||
        s.reviewCount ||
        s.masteryCount,
    ),
  )
  return {
    format: 'osblp-1',
    created: new Date().toISOString(),
    learning: { ...learning, skillProgress },
    cards: deck?.persistence?.load() ?? {},
  }
}
async function run(action: () => Promise<void>, failure: string) {
  if (busy.value) return
  busy.value = true
  notice.value = ''
  try {
    await action()
  } catch {
    notice.value = failure
  } finally {
    busy.value = false
  }
}

function clearLink() {
  link.value = qr.value = notice.value = ''
}

async function hideLink() {
  clearLink()
  await nextTick()
  createLink.value?.focus()
}

async function toTop() {
  await nextTick()
  title.value?.focus({ preventScroll: true })
  window.scrollTo({ top: 0 })
}

/** Nobody has to decide about a copy if this browser knows nothing yet. */
async function open(read: () => Promise<Backup>, failure: string) {
  clearLink()
  await run(async () => {
    preview.value = await read()
  }, failure)
  if (preview.value) await (blank.value ? add() : toTop())
}

async function cancel() {
  preview.value = undefined
  notice.value = ''
  await nextTick()
  openFile.value?.focus()
}

const skillsOf = (key: string) => {
  const [course, id] = key.split(':') as [string, string]
  return (catalog.getCourse(course) && catalog.getLesson(id)?.skillIds) || []
}
/** The copy never replaces anything. Both records become one. */
function add() {
  return run(async () => {
    const { mergeCards, mergeProgress } = await import('../lib/mergeProgress')
    const { restore } = await import('./transfer')
    const copy = preview.value!
    const { learning, cards } = snapshot()
    restore(
      {
        learning: mergeProgress(learning, copy.learning, skillsOf),
        cards: mergeCards(cards, copy.cards),
      },
      localStorage,
    )
    workspace.reload()
    preview.value = undefined
    back.value = true
    await toTop()
  }, t('Could not save. Check available browser storage.'))
}

onMounted(() => {
  const incoming = takeIncoming()
  if (incoming !== undefined)
    void open(async () => {
      const { decode } = await import('./transfer')
      return decode(incoming)
    }, t('This link is not complete. Open the whole link or choose your file.'))
})

function saveFile(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}

function download() {
  saveFile(
    new Blob([JSON.stringify(snapshot())], { type: 'application/json' }),
    'osblp-' + new Date().toISOString().slice(0, 10) + '.json',
  )
}

const choice = ref<'mine' | 'all'>('mine')
const files = computed(() => ({
  mine: textsOf(learnersCourses(workspace), true),
  all: allTexts,
}))
function megabytes(rows: readonly { size: number }[]) {
  const size = rows.reduce((sum, row) => sum + row.size, 0) / 1e6
  return size.toLocaleString(locale, { maximumFractionDigits: size < 10 ? 1 : 0 }) + ' MB'
}

function downloadApp() {
  // Native URL downloads can bypass a service worker. Request the static file
  // from this page first so a saved copy also works without a connection.
  run(async () => {
    notice.value = t('Working…')
    const response = await fetch('./offline.html', {
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
    })
    if (!response.ok || !response.headers.get('Content-Type')?.startsWith('text/html'))
      throw Error()
    const names = files.value[choice.value].map((row) => row.file)
    saveFile(await withTexts(await response.text(), names), 'OSBLP.html')
    notice.value = ''
  }, t('Offline copy unavailable. Connect to the site and try the download again.'))
}

/**
 * A phone opens its share sheet only right after a tap, so the link has to be there before. If the learner goes on in another
 * tab, a new link takes the place of the old one.
 */
watchEffect(async (onCleanup) => {
  let late = false
  onCleanup(() => (late = true))
  const copy = snapshot()
  // No page shows the single answers of the past, and they would take most of the room.
  delete copy.learning.evidence
  const text = JSON.stringify(copy)
  link.value = qr.value = ''
  ready.value = undefined
  let address = ''
  // The address of a file on this device leads nowhere on another one.
  if (!localFile)
    try {
      const { encode } = await import('./transfer')
      const data = await encode(text)
      address = data && location.origin + location.pathname + '#transfer=' + data
    } catch {
      // An older browser cannot make one. The file remains.
    }
  if (!late) ready.value = address
})

function share() {
  link.value = ready.value!
  // Whoever closes the sheet still finds the link on the page.
  navigator.share?.({ title: workspace.shortName, url: link.value }).catch(() => {})
  run(async () => {
    if (link.value.length < 1200)
      qr.value = await (await import('qrcode')).toDataURL(link.value, { width: 640, margin: 4 })
    await nextTick()
    shareResult.value?.focus({ preventScroll: true })
    shareResult.value?.scrollIntoView({ block: 'nearest' })
  }, '')
}

async function copy() {
  try {
    await navigator.clipboard.writeText(link.value)
    notice.value = t('Link copied.')
  } catch {
    linkInput.value?.select()
    notice.value = t('Select and copy the link manually.')
  }
}

function load(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  void open(async () => {
    const { maxBytes, parseBackup } = await import('./transfer')
    if (file.size > maxBytes) throw Error()
    return parseBackup(await file.text())
  }, t('This file does not hold progress of this app. Nothing has changed.'))
}
</script>

<template>
  <article class="backup-page">
    <header>
      <h1 ref="title" tabindex="-1" class="page-title">
        {{
          back
            ? t('Your progress is back.')
            : preview
              ? t('Add this progress?')
              : t('Your progress')
        }}
      </h1>
      <p v-if="back">{{ t('Lessons learned: {n}', { n: mine }) }}</p>
    </header>

    <RouterLink v-if="back" class="ui-button primary go" to="/learn">{{ t('Go on') }}</RouterLink>
    <section v-else-if="preview" class="panel" aria-labelledby="copy-title">
      <h2 id="copy-title">
        {{
          t('A copy from {date}', {
            date: new Date(preview.created).toLocaleDateString(locale, { dateStyle: 'long' }),
          })
        }}
      </h2>
      <p>
        {{ t('Lessons in the copy: {n}', { n: lessonsLearned(preview.learning) }) }}<br />
        {{ t('Lessons in this browser: {n}', { n: mine }) }}
      </p>
      <p>{{ t('Both count afterwards. You lose no lesson.') }}</p>
      <div class="actions">
        <button class="ui-button" type="button" :disabled="busy" @click="cancel">
          {{ t('Cancel') }}
        </button>
        <button class="ui-button primary" type="button" :disabled="busy" @click="add">
          {{ t('Add it') }}
        </button>
      </div>
    </section>

    <div v-else class="methods">
      <section
        v-if="!blank || progress.hasExplicitSelection.value"
        class="panel"
        aria-labelledby="copy-title"
      >
        <h2 id="copy-title">{{ t('Save a copy') }}</h2>
        <p>
          {{
            t(
              'Your progress lives only in this browser. A copy brings it back, for example on a new phone.',
            )
          }}
          {{ t('Lessons learned: {n}', { n: mine }) }}
        </p>
        <button
          v-if="ready !== '' && !link"
          ref="createLink"
          class="ui-button primary"
          type="button"
          :disabled="!ready"
          @click="share"
        >
          {{ t('Send myself a link') }}
        </button>
        <div v-if="link" ref="shareResult" tabindex="-1" class="share-result">
          <p>{{ t('Send this link to yourself and open it on the other device.') }}</p>
          <img v-if="qr" :src="qr" :alt="t('Scan to open your progress on another device')" />
          <input
            ref="linkInput"
            :aria-label="t('Link with your progress')"
            readonly
            :value="link"
            @focus="linkInput?.select()"
          />
          <div class="actions">
            <button type="button" class="ui-button primary" @click="copy">
              {{ t('Copy link') }}
            </button>
            <button type="button" class="ui-button" @click="hideLink">{{ t('Hide link') }}</button>
          </div>
        </div>
        <button class="ui-button" type="button" @click="download">{{ t('Save a file') }}</button>
        <p class="privacy">
          {{
            t('Whoever has the link or the file can see what you have learned. Nobody else can.')
          }}
        </p>
      </section>
      <section class="panel" aria-labelledby="open-title">
        <h2 id="open-title">{{ t('Bring it back') }}</h2>
        <p>
          {{
            localFile
              ? t('Choose the file that you have saved.')
              : t('Open the link that you have sent yourself, or choose your file here.')
          }}
        </p>
        <button
          ref="openFile"
          class="ui-button"
          :class="{ primary: blank }"
          type="button"
          :disabled="busy"
          @click="fileInput?.click()"
        >
          {{ t('Open my file') }}
        </button>
        <input ref="fileInput" hidden type="file" accept=".json,application/json" @change="load" />
      </section>
    </div>

    <p ref="status" role="status" :class="{ notice, 'before-methods': !link && !preview && !back }">
      {{ notice }}
    </p>
    <section
      v-if="!preview && !back && (hasDownload || localFile)"
      class="panel offline"
      aria-labelledby="offline-title"
    >
      <h2 id="offline-title">{{ t('Study offline') }}</h2>
      <p v-if="localFile">
        {{
          t(
            'This file holds the app and the courses that you have chosen. Save your progress before you close it, because not every browser keeps it.',
          )
        }}
      </p>
      <template v-else>
        <p v-if="offline === 'saving'" aria-live="polite">
          {{
            t(
              'Saving the app and your courses in this browser. Keep this tab open until the copy is ready.',
            )
          }}
        </p>
        <p v-else-if="offline === 'ready'" aria-live="polite">
          {{
            t(
              'Ready offline with the courses in your study plan and those you have started. You can reopen this site in the same browser while it keeps the saved data.',
            )
          }}
        </p>
        <p v-else-if="offline === 'partial'" aria-live="polite">
          {{
            t(
              'The app is saved in this browser. Some courses in your study plan still need a connection.',
            )
          }}
        </p>
        <p>
          {{
            t(
              'Get the app and your courses as one file. It works without the internet. To take your progress along, save it here and open it there.',
            )
          }}
        </p>
        <fieldset class="choice">
          <legend>{{ t('Courses in the file') }}</legend>
          <label>
            <input v-model="choice" type="radio" value="mine" />
            {{ t('My courses, {size}', { size: megabytes(files.mine) }) }}
          </label>
          <label>
            <input v-model="choice" type="radio" value="all" />
            {{ t('All courses, {size}', { size: megabytes(files.all) }) }}
          </label>
        </fieldset>
        <button type="button" class="ui-button" :disabled="busy" @click="downloadApp">
          {{ t('Download offline app') }}
        </button>
      </template>
    </section>
  </article>
</template>

<style scoped>
.backup-page {
  display: grid;
  gap: 18px;
  max-width: 860px;
  margin-inline: auto;
  overflow-wrap: anywhere;
}
.backup-page,
.backup-page > *,
.methods > *,
.share-result {
  min-width: 0;
}
.methods {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr));
  align-items: start;
  gap: 16px;
}
.panel,
.share-result {
  display: grid;
  gap: 12px;
}
.panel {
  padding: clamp(16px, 3vw, 26px);
}
.panel h2 {
  font-size: 20px;
}
.page-title {
  outline: none;
}
.go {
  justify-self: start;
}
.panel p {
  color: var(--color-text-soft);
}
.share-result img {
  display: block;
  width: 100%;
  max-width: 340px;
  justify-self: center;
}
.share-result input {
  width: 100%;
  min-width: 0;
  border-radius: 12px;
  padding: 10px;
  font-size: 16px;
  border: 1px solid var(--color-border);
}
.choice {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 20px;
  margin: 0;
  padding: 0;
  border: 0;
}
.choice legend {
  padding: 0;
  font-weight: 700;
}
.choice input {
  accent-color: var(--color-accent);
}
.choice label {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
}
.actions {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}
.actions button {
  flex: 1 1 auto;
}
.notice {
  padding: 12px 16px;
  background: var(--color-surface-subtle);
  border-radius: 12px;
}
.notice.before-methods {
  grid-row: 2;
}
[role='status']:empty {
  margin-block: -9px;
}
.privacy {
  font-size: 14px;
}
</style>
