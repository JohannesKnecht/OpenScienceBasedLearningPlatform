import '@fontsource-variable/plus-jakarta-sans'
import './public/incoming'
import './assets/main.css'
import { watch } from 'vue'
import { loadLanguage, releaseFiles, textsOf } from './public/content'
import { prepareOffline } from './public/offline'
import { publicOptions } from './public/options'
import { dropOldTexts, rememberRoute, saveTexts } from './public/texts'
import { learnersCourses } from './lib/studySession'
import { createLearningApp } from './workspaceApp'

// Card IDs come from the English words, so the titles change only after the cards exist.
await loadLanguage()
const { app, router, workspace } = createLearningApp(publicOptions)
router.beforeEach((to) => rememberRoute(to.fullPath))
app.mount('#app')

// Show the study plan first. Then save the texts of the learner's courses and the app itself.
async function save() {
  const cards = workspace.deck?.persistence.load() ?? {}
  const files = textsOf(learnersCourses(workspace, cards, Date.now())).map((row) => row.file)
  await prepareOffline(() => saveTexts(files))
  await dropOldTexts(releaseFiles)
}
let timer = window.setTimeout(save, 300)
function saveSoon() {
  window.clearTimeout(timer)
  timer = window.setTimeout(save, 1000)
}
const { selectedPaths, selectedModules } = workspace.progress
watch([selectedPaths, selectedModules], saveSoon)
window.addEventListener('online', saveSoon)
