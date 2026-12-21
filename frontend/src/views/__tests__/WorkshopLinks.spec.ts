import { flushPromises } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import { publicOptions } from '../../public/options'
import { createLearningApp } from '../../workspaceApp'

it('links a graph-gated lesson to its hands-on project checkpoint', async () => {
  const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
  const { app, router, workspace } = createLearningApp(
    { ...publicOptions, learning: { load: () => null, save: () => undefined } },
    createMemoryHistory(),
  )
  const target = 'exceptions'
  const root = document.createElement('div')
  document.body.append(root)
  try {
    workspace.session.start()
    workspace.session.select('Lesson', target)
    await router.push('/learn/' + target)
    await router.isReady()
    app.mount(root)
    await flushPromises()
    expect(root.textContent).toContain('Learn these first')
    const projectLink =
      'https://github.com/JohannesKnecht/OpenScienceBasedLearningPlatform/blob/main/examples/task-log/README.md#2-parse-one-line'
    const link = () => [...root.querySelectorAll('a')].find((item) => item.href === projectLink)
    expect(link()).toBeUndefined()
    const { catalog, progress } = workspace
    const parents = catalog.getLessonGraphPathLessonIds([target]).filter((id) => id !== target)
    for (const id of parents) {
      const lesson = catalog.getLesson(id)!
      const assessment = catalog.getAssessment(lesson.assessmentId)!
      progress.completeAssessment(assessment.id, {
        passed: true,
        correctCount: 2,
        totalCount: 2,
        itemResults: assessment.items.slice(0, 2).map((item) => ({
          itemId: item.id,
          skillId: item.skillId,
          correct: true,
        })),
      })
    }
    await flushPromises()
    expect(link()?.textContent).toContain('Project: reject an invalid line without crashing')
  } finally {
    app.unmount()
    root.remove()
    scroll.mockRestore()
  }
})
