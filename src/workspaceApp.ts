import { createApp } from 'vue'
import { createWebHashHistory, type RouteLocationNormalized, type RouterHistory } from 'vue-router'
import App from './App.vue'
import { courseOf } from './lib/goals'
import { textsOf, wayBack } from './lib/round'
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
  function studyRedirect(to: RouteLocationNormalized) {
    if (!content || (to.name !== 'play' && to.name !== 'again')) return
    const row = String(to.params.row)
    const courseId = String(to.params.course)
    if (to.params.step || catalog.getLessonModule(row)?.courseId !== courseId)
      return { name: 'courses', query: { locked: '1' }, replace: true }
    if (!content.canOpen(courseId + ':' + row))
      return { name: 'courses', query: { locked: 'unpublished' }, replace: true }
    if (workspace.session.active && !progress.isLessonUnlocked(row)) {
      return {
        name: 'course', params: { courseId },
        query: { lesson: row, view: 'lessons', prerequisite: '1' }, replace: true,
      }
    }
  }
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
    const { rounds } = workspace
    if (content && (to.name === 'find' || to.name === 'module' ||
        (!catalog.allCourses.length && ['round', 'play', 'again', 'course'].includes(String(to.name)))))
      return { name: 'courses', replace: true }
    const redirect = studyRedirect(to)
    if (redirect) return redirect
    // An incoming URL alone must not read progress.
    if (!workspace.session.active && ['play', 'again', 'round', 'can'].includes(String(to.name))) {
      to.meta.requestProgress = true
      return
    }
    if (content && to.name === 'play' && to.query.known !== undefined) {
      return { path: to.path, query: { ...to.query, known: undefined }, replace: true }
    }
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
  router.beforeResolve(async (to, from) => {
    if (!content || to.meta.requestProgress) return
    content.leave()
    if (to.name === 'play' || to.name === 'again') {
      const key = to.params.course + ':' + to.params.row
      const request = visit
      const redirect = studyRedirect(to)
      if (redirect) return redirect
      if (!await content.load(textsOf(key))) {
        if (request !== visit) return false
        content.state.retryPath = to.fullPath
        return { name: 'learn', query: { retry: '1' }, replace: true }
      }
      if (request !== visit) return false
      // Only serialize progress writes. Reading a lesson requires no browser lock or storage.
      const remember = () => {
        if (request !== visit || content.state.readOnly) return
        if (options.learning.changed?.()) workspace.reload()
        progress.recordOpening(key)
      }
      if (navigator.locks) {
        try {
          await navigator.locks.request('osblp-progress-v1', remember)
        } catch {
          remember()
        }
      } else {
        remember()
      }
      if (request !== visit) return false
      content.state.retryPath = ''
      // Another tab may have changed the profile while the lesson was loading.
      return studyRedirect(to)
    }
    if (to.name === 'course') {
      const course = String(to.params.courseId)
      if (!catalog.getCourse(course)) return { name: 'courses', replace: true }
      if (wayBack(to)) return
      const entering = from.name !== 'course' || from.params.courseId !== course || wayBack(from)
      await Promise.all([content.load([course]), entering && content.loadPreviews(course)])
    }
  })
  const app = createApp(App)
  app.use(learningWorkspacePlugin(workspace))
  app.use(router)
  return { app, router, workspace }
}
