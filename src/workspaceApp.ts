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

export function createLearningApp(
  options: LearningWorkspaceOptions,
  history: RouterHistory = createWebHashHistory(),
) {
  const workspace = createLearningWorkspace(options)
  const router = createLearningRouter(history)
  const { progress, catalog, content } = workspace
  content?.bind(id => progress.isLessonUnlocked(id) || progress.getLessonState(id) === 'mastered')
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
  let visit = 0
  router.beforeEach((to) => {
    visit++
    progress.refreshDay()
    const { rounds } = workspace
    if (content && (to.name === 'find' || to.name === 'module' ||
        (!catalog.allCourses.length && ['round', 'play', 'again', 'course'].includes(String(to.name)))))
      return { name: 'courses', replace: true }
    const course = to.query.course
    if (to.name === 'graph' && typeof course === 'string') {
      const target = options.courseAliases?.[course]
      if (typeof target === 'string' && target !== course && catalog.getCourse(target))
        return { name: 'graph', query: { ...to.query, course: target }, replace: true }
    }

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

      if (catalog.getLesson(lessonId)?.size)
        return { name: 'play', params: { course: owner, row: lessonId }, replace: true }
      const key = owner + ':' + lessonId
      if (key === taught) return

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
    if (!content) return
    content.leave()
    if (to.name === 'play' || to.name === 'again') {
      const key = to.params.course + ':' + to.params.row
      const request = visit
      const locked = (reason: string) => ({ name: 'courses', query: { locked: reason }, replace: true })
      const open = async () => {
        if (request !== visit) return false
        if (options.learning.changed?.()) workspace.reload()
        progress.refreshDay()
        const reason = () => progress.access(String(to.params.row))
        if (to.params.step || !content.canOpen(key)) {
          const status = reason()
          return locked(status === 'daily' || status === 'unpublished' ? status : '1')
        }
        if (!progress.hasOpened(key) && (content.state.readOnly || !navigator.locks)) return locked('storage')
        if (!await content.load(textsOf(key))) {
          if (request !== visit) return false
          content.state.retryPath = to.fullPath
          return { name: 'learn', query: { retry: '1' }, replace: true }
        }
        if (request !== visit) return false
        if (options.learning.changed?.()) workspace.reload()
        if (!progress.recordOpening(key)) return locked(reason() === 'daily' ? 'daily' : 'storage')
        content.state.retryPath = ''
      }
      // Hold across the read and write so two tabs never fetch competing starts.
      try {
        return navigator.locks ? await navigator.locks.request('osblp-daily-v1', open) : await open()
      } catch {
        return locked('storage')
      }
    }
    if (to.name === 'course') {
      const course = String(to.params.courseId)
      if (!catalog.getCourse(course)) return { name: 'courses', replace: true }
      await content.load([course])
    }
  })
  const app = createApp(App)
  app.use(learningWorkspacePlugin(workspace))
  app.use(router)
  return { app, router, workspace }
}
