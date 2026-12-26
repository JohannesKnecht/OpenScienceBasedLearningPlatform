import { flushPromises } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import { publicOptions } from '../../public/options'
import { createLearningApp } from '../../workspaceApp'

it('keeps practice in the app and omits authoring links', async () => {
  const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
  const target = 'exceptions'
  const { app, router, workspace } = createLearningApp(
    {
      ...publicOptions,
      learning: { load: () => ({ targetLessonIds: [target] }), save: () => undefined },
    },
    createMemoryHistory(),
  )
  const root = document.createElement('div')
  document.body.append(root)
  try {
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
    await router.push('/round')
    await router.isReady()
    app.mount(root)
    await flushPromises()
    await vi.dynamicImportSettled()
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/learn/' + target)
    expect(root.querySelectorAll('.study-flow a[href^="http"]')).toHaveLength(0)
    expect(root.querySelector('.study-flow a[href="/practice/exceptions"]')?.textContent).toContain(
      'Start practice',
    )
  } finally {
    app.unmount()
    root.remove()
    scroll.mockRestore()
  }
})
