import { createApp } from 'vue'
import { createWebHashHistory, type RouterHistory } from 'vue-router'
import App from './App.vue'
import { courseOf } from './lib/goals'
import { textsOf } from './lib/round'
import { rowKey } from './lib/smallLessons'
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
    const { catalog, rounds } = workspace
    const course = to.query.course
    if (to.name === 'graph' && typeof course === 'string') {
      const target = options.courseAliases?.[course]
      if (typeof target === 'string' && target !== course && catalog.getCourse(target))
        return { name: 'graph', query: { ...to.query, course: target }, replace: true }
    }

    // The page of a lesson can come from a round of another day, or a phone drops it after the last answer and loads it
    // again. Then the round knows how to go on.
    const round = { name: 'round', replace: true }
    const active = to.query.session === 'active'
    const step = rounds.step()
    const taught = step?.kind === 'lesson' && rounds.ahead().lesson === step.key ? step.key : ''
    if (to.name === 'learn' && active) return round
    if (to.name === 'play' && active) {
      const { course: owner, row, step: id } = to.params
      const key = `${owner}:${row}${id ? '/' + id : ''}`
      if (!taught || (key !== taught && key !== rowKey(taught))) return round
    }
    if (to.name === 'module' && active && (!taught || courseOf(taught) !== to.params.id))
      return round
    if (['lesson', 'lesson-legacy', 'practice', 'practice-legacy'].includes(String(to.name))) {
      const lessonId = typeof to.params.lessonSlug === 'string' ? to.params.lessonSlug : ''
      const owner = catalog.getLessonModule(lessonId)?.courseId
      if (!owner) return { name: 'courses' }
      // The small lessons took the place of this page.
      if (catalog.getLesson(lessonId)?.size)
        return { name: 'play', params: { course: owner, row: lessonId }, replace: true }
      const key = owner + ':' + lessonId
      if (key === taught) return
      // Also a lesson that the learner has just finished belongs to the round, which knows how to go on.
      if (rounds.current()?.steps.some((row) => row.kind === 'lesson' && row.key === key))
        return round
      return {
        name: 'course',
        params: { courseId: owner },
        query: {
          lesson: lessonId,
          view: String(to.name).startsWith('practice') ? 'exercises' : undefined,
        },
      }
    }
  })
  router.beforeResolve(async (to) => {
    if (!workspace.content) return
    const { id, courseId, lessonSlug } = to.params
    if (to.name === 'play' || to.name === 'again') {
      await workspace.content.load(textsOf(to.params.course + ':' + to.params.row))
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
  router.afterEach((to, from, failure) => {
    if (!failure && to.path !== from.path) workspace.content?.leave()
  })
  const app = createApp(App)
  app.use(learningWorkspacePlugin(workspace))
  app.use(router)
  return { app, router, workspace }
}
