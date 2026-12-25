import { t } from './lib/language'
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
  if (options.progress?.backupView) {
    router.addRoute({ name: 'backup', path: '/backup', component: options.progress.backupView })
  }
  for (const [id, component] of Object.entries(options.workshops ?? {})) {
    if (!workspace.catalog.getCourse(id)) throw new Error(`Unknown workshop course: ${id}`)
    router.addRoute({
      name: 'workshop-' + id,
      path: '/lab/' + id,
      component,
      meta: { workshop: true },
    })
  }
  router.beforeEach((to) => {
    const currentPhase = workspace.session.state.phase
    // Browser Back and direct lesson URLs must not reveal teaching during recall.
    // Leaving via the main navigation still ends the session normally.
    if (
      workspace.session.state.active &&
      (currentPhase === 'review' || currentPhase === 'newCards') &&
      ['lesson', 'lesson-legacy', 'practice', 'practice-legacy', 'module', 'play'].includes(
        String(to.name),
      )
    ) {
      return { name: 'learn', query: { session: 'active' }, replace: true }
    }

    const course = to.query.course
    if (to.name === 'graph' && typeof course === 'string') {
      const target = options.courseAliases?.[course]
      if (typeof target === 'string' && target !== course && workspace.catalog.getCourse(target))
        return { name: 'graph', query: { ...to.query, course: target }, replace: true }
    }
    if (
      to.meta.workshop ||
      to.name === 'courses' ||
      to.name === 'course' ||
      to.name === 'backup' ||
      to.name === 'graph' ||
      ((to.name === 'learn' || to.name === 'module' || to.name === 'play') &&
        to.query.session !== 'active')
    ) {
      workspace.session.stop()
    }
    if (to.name === 'play' && to.query.session === 'active') {
      const { course: owner, row, step } = to.params
      const { state } = workspace.session
      const { dailyLesson } = workspace.progress.progressState
      const base = !step && !!workspace.catalog.getLesson(String(row))
      const key = base ? 'lesson:' + row : `unit:${owner}:${row}${step ? '/' + step : ''}`
      if (!state.active && dailyLesson?.key === key) {
        // A phone drops the page as soon as the learner looks at another app. The lesson of the
        // day then goes on in its session. After its last answer the next step follows.
        const solved = base
          ? workspace.progress.getLessonState(String(row)) === 'mastered'
          : workspace.progress.isUnitSolved(key.slice(5))
        if (solved) return { name: 'learn', query: { session: 'active' }, replace: true }
      } else if (!state.active || state.lessonId !== `play:${owner}:${row}`)
        return { name: 'play', params: to.params, replace: true }
    }
    if (
      to.name === 'module' &&
      to.query.session === 'active' &&
      (!workspace.session.state.active ||
        workspace.session.state.lessonId !== 'module:' + to.params.id)
    ) {
      return { name: 'module', params: to.params, replace: true }
    }
    if (['lesson', 'lesson-legacy', 'practice', 'practice-legacy'].includes(String(to.name))) {
      const lessonId = typeof to.params.lessonSlug === 'string' ? to.params.lessonSlug : ''
      const owner = workspace.catalog.getLessonModule(lessonId)?.courseId
      // The small lessons took the place of this page.
      if (owner && workspace.catalog.getLesson(lessonId)?.size)
        return { name: 'play', params: { course: owner, row: lessonId }, replace: true }
      if (!workspace.session.state.active || workspace.session.state.lessonId !== lessonId) {
        const courseId = workspace.catalog.getLessonModule(lessonId)?.courseId
        if (!courseId) return { name: 'courses' }
        return {
          name: 'course',
          params: { courseId },
          query: {
            lesson: lessonId,
            view: String(to.name).startsWith('practice') ? 'exercises' : undefined,
          },
        }
      }
      workspace.session.select(
        'lesson',
        String(to.name).startsWith('practice') ? t('Practice') : t('Lesson'),
        lessonId,
      )
    }
  })
  router.beforeResolve(async (to) => {
    if (!workspace.content) return
    const { id, courseId, lessonSlug } = to.params
    if (to.name === 'play') {
      const course = String(to.params.course)
      await workspace.content.load([course, course + ':' + to.params.row])
      return
    }
    const course =
      to.name === 'module'
        ? id
        : to.name === 'course'
          ? courseId
          : typeof lessonSlug === 'string'
            ? workspace.catalog.getLessonModule(lessonSlug)?.courseId
            : undefined
    if (typeof course === 'string') await workspace.content.load([course])
  })
  const app = createApp(App)
  app.use(learningWorkspacePlugin(workspace))
  app.use(router)
  return { app, router, workspace }
}
