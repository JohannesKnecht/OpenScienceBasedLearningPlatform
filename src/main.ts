import './assets/main.css'
import { browserFlashcardPersistence } from './lib/flashcardEngine'
import { browserLearningPersistence } from './lib/learningEngine'
import { validateLocal } from './public/transfer'
import { language, t } from './lib/language'
import { connect } from './lib/remote'
import { createLearningApp } from './workspaceApp'
import BackupView from './views/BackupView.vue'

const legal = '/OSBLP-Content/impressum.html#' + (language === 'de' ? 'de' : 'en')

async function start() {
  const { curriculum, loader, cards, untranslated } = await connect()
  const learning = browserLearningPersistence(undefined, undefined, validateLocal, () => {
    loader.state.readOnly = true
  })
  const { app, router } = createLearningApp({
    curriculum, content: loader, untranslated,
    learning: curriculum.courses.length ? learning : { ...learning, save() {} },
    flashcards: { cards, persistence: browserFlashcardPersistence(cards) },
    branding: {
      shortName: 'OSBLP',
      projectUrl: 'https://github.com/JohannesKnecht/OpenScienceBasedLearningPlatform',
      notices: [
        { title: t('Legal notice'), url: legal },
        { title: t('Privacy'), url: legal.replace('#', '#privacy-') },
        { title: t('Software licenses'), url: 'licenses.md' },
      ],
    },
    progress: { backupView: BackupView, onRequest: true },
  })
  await router.isReady()
  app.mount('#app')
}

void start().catch(() => {
  const root = document.getElementById('app')!
  const alert = document.createElement('p')
  alert.setAttribute('role', 'alert')
  alert.textContent = t('Check your connection and try again.')
  const retry = document.createElement('button')
  retry.type = 'button'
  retry.textContent = t('Try again')
  retry.onclick = () => location.reload()
  const notice = document.createElement('a')
  notice.href = legal
  notice.textContent = t('Legal notice') + ' · ' + t('Privacy')
  root.replaceChildren(alert, retry, document.createElement('hr'), notice)
})
