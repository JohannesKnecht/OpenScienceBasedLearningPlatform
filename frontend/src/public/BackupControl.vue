<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { learnersCourses } from '../lib/studySession'
import { useLearningWorkspace } from '../lib/workspace'
import { allTexts, textsOf } from './content'
import { hasDownload, localFile, offline } from './offline'
import { withTexts } from './texts'
import { takeIncoming } from './incoming'
import type { Backup } from './transfer'
import { locale, t } from '../lib/language'

const workspace = useLearningWorkspace()
const { progress, deck } = workspace
const title = ref<HTMLHeadingElement>()
const shareResult = ref<HTMLElement>()
const createLink = ref<HTMLButtonElement>()
const linkInput = ref<HTMLInputElement>()
const openFile = ref<HTMLButtonElement>()
const fileInput = ref<HTMLInputElement>()
const preview = ref<Backup>()
const notice = ref('')
const status = ref<HTMLElement>()
const link = ref('')
const qr = ref('')
const busy = ref(false)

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
        s.reviewDueAt ||
        s.masteryAchievedAt ||
        s.reviewCount ||
        s.masteryCount,
    ),
  )
  return JSON.stringify({
    format: 'osblp-1',
    created: new Date().toISOString(),
    learning: { ...learning, skillProgress },
    cards: deck?.persistence.load() ?? {},
  })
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

async function review(data: Backup) {
  clearLink()
  preview.value = data
  await nextTick()
  title.value?.focus({ preventScroll: true })
  window.scrollTo({ top: 0 })
}

async function cancel() {
  preview.value = undefined
  notice.value = ''
  await nextTick()
  openFile.value?.focus()
}

onMounted(() => {
  const incoming = takeIncoming()
  if (incoming === undefined) return
  run(async () => {
    const { decode } = await import('./transfer')
    await review(await decode(incoming))
  }, t('Invalid transfer link. Try the backup file.'))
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
    new Blob([snapshot()], { type: 'application/json' }),
    'osblp-' + new Date().toISOString().slice(0, 10) + '.json',
  )
}

const choice = ref<'mine' | 'all'>('mine')
const files = computed(() => ({
  mine: textsOf(learnersCourses(workspace, deck?.persistence.load() ?? {}, Date.now()), true),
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
  }, t('Offline copy unavailable. Connect to the site and try the download again.'))
}

function share() {
  run(async () => {
    const { encode } = await import('./transfer')
    const data = await encode(snapshot())
    if (!data) throw Error()
    link.value = location.origin + location.pathname + '#transfer=' + data
    if (link.value.length < 1200) {
      qr.value = await (await import('qrcode')).toDataURL(link.value, { width: 640, margin: 4 })
    } else notice.value = t('Too much data for a QR code. Copy the full link or use a file.')
    await nextTick()
    shareResult.value?.focus({ preventScroll: true })
    shareResult.value?.scrollIntoView({ block: 'nearest' })
  }, t('Link unavailable or too large. Download a file instead.'))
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
  clearLink()
  run(async () => {
    const { maxBytes, parseBackup } = await import('./transfer')
    if (file.size > maxBytes) throw Error()
    await review(parseBackup(await file.text()))
  }, t('Invalid or oversized OSBLP file. Your progress is unchanged.'))
}

function apply() {
  run(async () => {
    if (!preview.value) return
    const { restore } = await import('./transfer')
    restore(preview.value, localStorage)
    history.replaceState(null, '', localFile ? '#/learn' : location.pathname + '#/learn')
    location.reload()
  }, t('Could not save. Check available browser storage.'))
}
</script>

<template>
  <article class="backup-page">
    <header>
      <h1 ref="title" tabindex="-1" class="page-title">
        {{ preview ? t('Restore progress?') : t('Backup & transfer') }}
      </h1>
      <p class="muted" v-if="!preview && !localFile">
        {{ t('Your progress lives in this browser. Save a copy or move it to another device.') }}
      </p>
    </header>

    <section class="device" aria-labelledby="device-title">
      <svg aria-hidden="true" viewBox="0 0 32 32" width="32" height="32">
        <rect x="3" y="5" width="26" height="19" rx="3" />
        <path d="M3 11h26M8 8h.1m3 0h.1M16 24v4m-5 0h10m-9-11 3 3 5-6" />
      </svg>
      <div>
        <h2 id="device-title">{{ t('This browser') }}</h2>
        <p>
          {{
            t('{xp} XP · {count} skills mastered', {
              xp: progress.progressState.xp,
              count: progress.masteredSkillCount.value,
            })
          }}
        </p>
      </div>
    </section>

    <section v-if="preview" class="panel restore" aria-labelledby="incoming-title">
      <p class="eyebrow">{{ t('Incoming backup') }}</p>
      <h2 id="incoming-title">{{ new Date(preview.created).toLocaleString(locale) }}</h2>
      <p>
        {{
          t('{xp} XP · {cards} cards · {attempts} attempts logged', {
            xp: preview.learning.xp,
            cards: Object.keys(preview.cards).length,
            attempts: preview.learning.evidence?.length ?? 0,
          })
        }}
      </p>
      <p>
        {{
          t(
            'Restoring replaces the learning history, goals and review schedules in this browser. Close other learning tabs first. Download the current progress if you want to keep it.',
          )
        }}
      </p>
      <button class="ui-button" type="button" :disabled="busy" @click="download">
        {{ t('Download current progress') }}
      </button>
      <div class="restore-actions">
        <button class="ui-button" type="button" :disabled="busy" @click="cancel">
          {{ t('Cancel') }}
        </button>
        <button class="ui-button primary" type="button" :disabled="busy" @click="apply">
          {{ t('Replace local progress') }}
        </button>
      </div>
    </section>

    <div v-else class="methods">
      <section class="panel" aria-labelledby="file-title">
        <h2 id="file-title">
          <span class="icon">
            <svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24">
              <path
                d="M5 6V4a2 2 0 0 1 2-2h7l5 5v13a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6zm9-4v5h5m-7 3v8m-3-3 3 3 3-3"
              />
            </svg>
          </span>
          {{ t('Backup file') }}
        </h2>
        <p>
          {{
            t(
              'Save your lessons, goals and review dates in a JSON file. Open a file to preview it before restoring.',
            )
          }}
        </p>
        <button class="ui-button primary" type="button" :disabled="busy" @click="download">
          {{ t('Download backup file') }}
        </button>
        <button
          ref="openFile"
          class="ui-button"
          type="button"
          :disabled="busy"
          @click="fileInput?.click()"
        >
          {{ t('Open backup file') }}
        </button>
        <input ref="fileInput" hidden type="file" accept=".json,application/json" @change="load" />
      </section>
      <section v-if="!localFile" class="panel transfer" aria-labelledby="transfer-title">
        <h2 id="transfer-title">
          <span class="icon">
            <svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24">
              <path
                d="M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h3v3h4m-7 2v2h3m4-7h-.1M21 21h-.1"
              />
            </svg>
          </span>
          {{ t('Device transfer') }}
        </h2>
        <p>
          {{
            t(
              'Scan the QR code or open the link on your other device to transfer a copy of your progress.',
            )
          }}
        </p>
        <button
          v-if="!link"
          ref="createLink"
          class="ui-button"
          type="button"
          :disabled="busy"
          @click="share"
        >
          {{ t('Create link & QR code') }}
        </button>
        <div v-else ref="shareResult" tabindex="-1" class="share-result">
          <img v-if="qr" :src="qr" :alt="t('Scan to open your progress on another device')" />
          <input
            ref="linkInput"
            :aria-label="t('Transfer link')"
            readonly
            :value="link"
            @focus="linkInput?.select()"
          />
          <div class="link-actions">
            <button type="button" class="ui-button primary" :disabled="busy" @click="copy">
              {{ t('Copy link') }}
            </button>
            <button type="button" class="ui-button" :disabled="busy" @click="hideLink">
              {{ t('Hide link') }}
            </button>
          </div>
        </div>
      </section>
    </div>

    <p
      ref="status"
      role="status"
      :class="{ notice: busy || notice, 'before-methods': !link && !preview }"
    >
      {{ busy ? t('Working…') : notice }}
    </p>
    <section
      v-if="!preview && (hasDownload || localFile)"
      class="panel offline"
      aria-labelledby="offline-title"
    >
      <h2 id="offline-title">{{ t('Study offline') }}</h2>
      <p v-if="localFile">
        {{
          t(
            'This file contains the app and the courses you chose. File storage varies by browser. Download a JSON backup before closing the file, and open it here to restore your progress.',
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
              'Download the app and courses as one HTML file. Open it in a browser without a connection. To bring your progress along, download a backup file and open it in the copy.',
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
    <p v-if="!preview" class="privacy muted">
      <strong>{{ t('Keep backups private.') }}</strong>
      {{
        t(
          'Anyone with the file or link can read your history. Links can appear in browser history. No account or upload is required.',
        )
      }}
    </p>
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
.device {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 14px 20px;
  color: #15533e;
  background: #e2f5eb;
  border-radius: 16px;
}
svg {
  flex: none;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linejoin: round;
  stroke-linecap: round;
}
.device h2 {
  font-size: 15px;
  color: inherit;
}
.device p {
  margin-top: 3px;
  font-size: 14px;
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
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 20px;
}
.icon {
  display: grid;
  place-items: center;
  flex: none;
  width: 42px;
  height: 42px;
  border-radius: 13px;
  background: #e8e4ff;
  color: #4a3d92;
}
.transfer .icon {
  background: #ffebcc;
  color: #804608;
}
.panel p:not(.eyebrow) {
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
.restore-actions,
.link-actions {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}
.restore-actions {
  padding-top: 16px;
  border-top: 1px solid var(--color-border);
}
.restore-actions button,
.link-actions button {
  flex: 1 1 auto;
}
.notice {
  padding: 12px 16px;
  background: var(--color-surface-subtle);
  border-radius: 12px;
}
.notice.before-methods {
  grid-row: 3;
}
[role='status']:empty {
  margin-block: -9px;
}
.privacy {
  font-size: 14px;
}
</style>
