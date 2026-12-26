import '@fontsource-variable/plus-jakarta-sans'
import './public/incoming'
import './assets/main.css'
import { watch } from 'vue'
import { loadLanguage, releaseFiles, textsOf } from './public/content'
import { prepareOffline } from './public/offline'
import { publicOptions } from './public/options'
import { dropOldTexts, rememberRoute, saveTexts } from './public/texts'
import { learnersTexts } from './lib/round'
import { createLearningApp } from './workspaceApp'

// Card IDs come from the English words, so the titles change only after the cards exist.
await loadLanguage()
const { app, router, workspace } = createLearningApp(publicOptions)
router.beforeEach((to) => rememberRoute(to.fullPath))
app.mount('#app')

// Show the study plan first. Then save the texts of the learner's courses and the app itself.
async function save() {
  const files = textsOf(learnersTexts(workspace)).map((row) => row.file)
  await prepareOffline(() => saveTexts(files))
  await dropOldTexts(releaseFiles)
}
let timer = window.setTimeout(save, 300)
function saveSoon() {
  window.clearTimeout(timer)
  timer = window.setTimeout(save, 1000)
}
const { selectedPaths, selectedModules, progressState } = workspace.progress
watch([selectedPaths, selectedModules], saveSoon)
window.addEventListener('online', saveSoon)

// A browser without space deletes the data of sites that have not asked to keep it. Most browsers decide on their own.
// Firefox would ask the learner, and nobody should have to answer that after their first lesson.
watch(
  () => !!Object.keys(progressState.ideas ?? {}).length,
  (learned) => {
    if (learned && !navigator.userAgent.includes('Firefox')) navigator.storage?.persist?.()
  },
  { immediate: true },
)
