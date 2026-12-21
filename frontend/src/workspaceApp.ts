import { createApp } from 'vue'
import { createWebHashHistory, type RouterHistory } from 'vue-router'
import App from './App.vue'
import {
  createLearningWorkspace,
  learningWorkspacePlugin,
  type LearningWorkspaceOptions,
} from './lib/workspace'
import { createLearningRouter } from './router'

/** One authenticated learner or local profile per mount. Recreate on account change. */
export function createLearningApp(
  options: LearningWorkspaceOptions,
  history: RouterHistory = createWebHashHistory(),
) {
  const workspace = createLearningWorkspace(options)
  const router = createLearningRouter(history)
  router.beforeEach((to) => {
    if (to.name === 'graph' || (to.name === 'learn' && to.query.session !== 'active')) {
      workspace.session.stop()
    }
    if (['lesson', 'lesson-legacy', 'practice', 'practice-legacy'].includes(String(to.name))) {
      const lessonId = typeof to.params.lessonSlug === 'string' ? to.params.lessonSlug : ''
      if (!workspace.session.state.active || workspace.session.state.lessonId !== lessonId) {
        return { name: 'graph', query: lessonId ? { lesson: lessonId } : {} }
      }
      workspace.session.select(
        String(to.name).startsWith('practice') ? 'Practice' : 'Lesson',
        lessonId,
      )
    }
  })
  const app = createApp(App)
  app.use(learningWorkspacePlugin(workspace))
  app.use(router)
  return { app, router, workspace }
}
