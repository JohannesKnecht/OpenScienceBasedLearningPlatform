<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useLearningWorkspace } from '../lib/workspace'
import { incoming } from './incoming'
import type { Backup } from './transfer'

const { progress, deck } = useLearningWorkspace()
const modal = ref<HTMLDialogElement>()
const fileInput = ref<HTMLInputElement>()
const preview = ref<Backup>()
const notice = ref('')
const link = ref('')
const qr = ref('')
const busy = ref(false)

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
function open() {
  notice.value = link.value = qr.value = ''
  preview.value = undefined
  modal.value?.showModal()
}
async function run(action: () => Promise<void>, failure: string) {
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
onMounted(() => {
  if (!incoming) return
  open()
  run(async () => {
    preview.value = await (await import('./transfer')).decode(incoming)
  }, 'Invalid transfer link. Try the backup file.')
})
function download() {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([snapshot()], { type: 'application/json' }))
  a.download = 'osblp-' + new Date().toISOString().slice(0, 10) + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
function share() {
  run(async () => {
    const { encode } = await import('./transfer')
    const data = await encode(snapshot())
    if (!data) throw Error()
    link.value = location.origin + location.pathname + '#transfer=' + data
    if (link.value.length < 1200) {
      qr.value = await (await import('qrcode')).toDataURL(link.value, { width: 640, margin: 4 })
    } else notice.value = 'Too much data for a QR code. Copy the full link or use a file.'
  }, 'Link unavailable or too large. Download a file instead.')
}
function copy() {
  run(async () => {
    await navigator.clipboard.writeText(link.value)
    notice.value = 'Link copied.'
  }, 'Select and copy the link manually.')
}
function load(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  run(async () => {
    const { maxBytes, parseBackup } = await import('./transfer')
    if (file.size > maxBytes) throw Error()
    preview.value = parseBackup(await file.text())
  }, 'Invalid or oversized OSBLP file. Your progress is unchanged.')
}
function apply() {
  run(async () => {
    if (!preview.value) return
    const { restore } = await import('./transfer')
    restore(preview.value, localStorage)
    location.reload()
  }, 'Could not save. Check available browser storage.')
}
</script>
<template>
  <button class="local-pill" type="button" @click="open"><i></i>Local · Backup</button>
  <Teleport to="body">
    <dialog ref="modal" aria-labelledby="backup-title" @cancel="busy && $event.preventDefault()">
      <header>
        <span>ON THIS DEVICE</span
        ><button aria-label="Close" :disabled="busy" @click="modal?.close()">✕</button>
      </header>
      <h2 id="backup-title">{{ preview ? 'Restore progress?' : 'Backup & transfer' }}</h2>
      <p>
        Here · {{ progress.progressState.xp }} XP · {{ progress.masteredSkillCount.value }} skills
        mastered
      </p>
      <template v-if="preview">
        <section>
          <strong>{{ new Date(preview.created).toLocaleString() }}</strong>
          <p>
            {{ preview.learning.xp }} XP · {{ Object.keys(preview.cards).length }} cards ·
            {{ preview.learning.evidence?.length ?? 0 }} attempts logged
          </p>
        </section>
        <p>
          This replaces learning history, goals and review schedules in this browser. Close other
          learning tabs first. Save a copy below to undo it later.
        </p>
        <button :disabled="busy" @click="download">Download current progress</button>
        <button class="primary" :disabled="busy" @click="apply">Replace local progress</button>
      </template>
      <template v-else>
        <p>
          Move your lessons, cards and review dates to another device. No account or upload needed.
        </p>
        <button class="primary" @click="download">Download backup file</button>
        <button :disabled="busy" @click="fileInput?.click()">Open backup file</button>
        <input ref="fileInput" hidden type="file" accept=".json,application/json" @change="load" />
        <hr />
        <p>
          Anyone with the file or link can read your history. Keep it private. Links can appear in
          browser history.
        </p>
        <button v-if="!link" :disabled="busy" @click="share">Create link &amp; QR code</button>
        <template v-else>
          <img v-if="qr" :src="qr" alt="Scan to open your progress on another device" />
          <input
            aria-label="Transfer link"
            readonly
            :value="link"
            @focus="($event.target as HTMLInputElement).select()"
          />
          <button :disabled="busy" @click="copy">Copy link</button>
        </template>
      </template>
      <p role="status">{{ busy ? 'Working…' : notice }}</p>
    </dialog>
  </Teleport>
</template>
<style scoped>
button {
  cursor: pointer;
  background: white;
}
.local-pill {
  min-height: 44px;
  font-size: 13px;
}
dialog {
  margin: auto;
  padding: 24px;
  width: min(430px, 94vw);
  max-height: 90dvh;
  border: 1px solid #d6dfd8;
  border-radius: 22px;
  color: #18392e;
  box-shadow: 0 12px 60px #102f2633;
}
dialog::backdrop {
  background: #102e275c;
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
  letter-spacing: 0.16em;
  font-weight: 700;
}
dialog button,
input:not([hidden]),
section {
  width: 100%;
  padding: 12px;
  border: 1px solid #d1ded7;
  border-radius: 12px;
  margin: 5px 0;
  color: inherit;
  font-weight: 600;
}
dialog header button {
  width: 44px;
  margin: 0;
}
dialog button:hover,
section {
  background: #eef4ee;
}
dialog .primary,
dialog .primary:hover {
  color: white;
  background: #235c47;
}
p {
  font-size: 15px;
  line-height: 1.55;
  margin: 12px 0;
}
hr {
  border: 0;
  border-top: 1px solid #d1ded7;
  margin: 16px 0;
}
img {
  width: 100%;
  display: block;
}
</style>
