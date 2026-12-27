<script setup lang="ts">
import { ref, shallowRef } from 'vue'
import { locale, t } from '../lib/language'
import { STORAGE_KEY } from '../lib/learningEngine'
import { flashcardStorageKey } from '../lib/flashcardEngine'
import { maxBytes, parseBackup, restore, type Backup } from '../public/transfer'

const legacy = 'osblp-software-demo-progress-v1'
const preview = shallowRef<Backup>()
const message = ref('')
const blocked = ref(false)
const busy = ref(false)
let reading = 0

function occupied() {
  return [STORAGE_KEY, legacy, flashcardStorageKey].some(
    (key) => localStorage.getItem(key) !== null,
  )
}

function download() {
  message.value = ''
  try {
    const raw = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(legacy)
    const saved = JSON.parse(raw ?? '{}')
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) throw Error()
    const created = new Date().toISOString()
    const text = JSON.stringify({
      format: 'osblp-1',
      created,
      learning: {
        xp: 0,
        lastActiveDate: null,
        targetLessonIds: [],
        diagnosticCompleted: false,
        diagnosticSkipped: false,
        skillProgress: {},
        assessmentProgress: {},
        ...saved,
      },
      cards: JSON.parse(localStorage.getItem(flashcardStorageKey) ?? '{}'),
    })
    parseBackup(text)
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'osblp-' + created.slice(0, 10) + '.json'
    document.body.append(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
    message.value = t('Check your downloads for the backup file.')
  } catch {
    message.value = t('Could not export a valid backup. Your saved data is unchanged.')
  }
}

async function select(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  const ticket = ++reading
  preview.value = undefined
  message.value = ''
  blocked.value = false
  busy.value = !!file
  if (!file) return
  try {
    if (file.size > maxBytes) throw Error()
    const copy = parseBackup(await file.text())
    if (ticket !== reading) return
    preview.value = copy
    try {
      blocked.value = occupied()
    } catch {
      blocked.value = true
      message.value = t('Browser storage is unavailable.')
    }
  } catch {
    if (ticket === reading) message.value = t('Choose a valid OSBLP backup up to {n} MB.', { n: maxBytes / 1_000_000 })
  } finally {
    if (ticket === reading) busy.value = false
  }
}

function importCopy() {
  if (!preview.value || blocked.value || busy.value) return
  try {
    if (occupied()) {
      blocked.value = true
      return
    }
    restore(preview.value, localStorage)
  } catch {
    message.value = t('Import failed. Check your browser storage.')
    return
  }
  preview.value = undefined
  window.location.reload()
}
</script>

<template>
  <div class="backup">
    <h1 class="page-title">{{ t('Save my progress') }}</h1>
    <p>{{ t('Your progress stays in this browser. Keep your backup file private.') }}</p>
    <section class="panel">
      <h2>{{ t('Save a copy') }}</h2>
      <button type="button" class="ui-button primary" data-export @click="download">
        {{ t('Download backup') }}
      </button>
    </section>
    <section class="panel">
      <h2>{{ t('Restore a backup') }}</h2>
      <label>
        {{ t('Select a file to preview it. Nothing changes until you confirm.') }}
        <input type="file" accept=".json,application/json" @change="select" />
      </label>
      <div v-if="preview" class="preview" aria-live="polite">
        <p>{{ t('Saved on {date}', { date: new Date(preview.created).toLocaleString(locale) }) }}</p>
        <p>{{ t('Experience points: {n}', { n: preview.learning.xp }) }}</p>
        <p v-if="blocked">
          {{ t('Import requires a browser profile without existing OSBLP progress. Your current progress will not be replaced.') }}
        </p>
        <button v-else type="button" class="ui-button primary" data-import @click="importCopy">
          {{ t('Confirm import') }}
        </button>
        <button type="button" class="ui-button" @click="preview = undefined">
          {{ t('Cancel') }}
        </button>
      </div>
    </section>
    <p role="status">{{ message }}</p>
    <RouterLink to="/learn">{{ t('← Start page') }}</RouterLink>
  </div>
</template>

<style scoped>
.backup,
.backup section,
.preview {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 14px;
  justify-items: start;
  overflow-wrap: anywhere;
}
.backup {
  max-width: 40rem;
  margin: 0 auto;
}
.backup section {
  width: 100%;
  padding: clamp(16px, 4vw, 26px);
}
.backup h2 {
  font-size: 1.15rem;
}
.backup label,
.backup input {
  display: block;
  width: 100%;
  min-width: 0;
}
.backup input {
  margin-top: 12px;
  font: inherit;
}
.backup input::file-selector-button {
  min-height: 44px;
  padding: 8px 12px;
  border: 1px solid var(--color-border);
  background: var(--color-surface-subtle);
  color: var(--color-heading);
  border-radius: 12px;
  cursor: pointer;
}
</style>
