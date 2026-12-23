import '@fontsource-variable/plus-jakarta-sans'
import './public/incoming'
import './assets/main.css'
import { prepareOffline } from './public/offline'
import { contentLoader } from './public/content'
import { publicOptions } from './public/options'
import { createLearningApp } from './workspaceApp'

createLearningApp(publicOptions).app.mount('#app')

// Show the study plan first. Then load all texts, so an open tab outlives the
// next deployment, and only then save the much larger offline copy.
async function finishLoading() {
  const complete = await contentLoader.preload()
  if (complete) document.documentElement.dataset.content = 'complete'
  await prepareOffline()
}
window.setTimeout(() => void finishLoading(), 300)
