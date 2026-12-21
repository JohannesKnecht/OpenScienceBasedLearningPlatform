import '@fontsource-variable/plus-jakarta-sans'
import './public/incoming'
import './assets/main.css'
import { publicOptions } from './public/options'
import { createLearningApp } from './workspaceApp'

createLearningApp(publicOptions).app.mount('#app')
