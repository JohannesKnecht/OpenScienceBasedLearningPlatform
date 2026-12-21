import { flushPromises } from '@vue/test-utils'
import { createMemoryHistory } from 'vue-router'
import { expect, it, vi } from 'vitest'
import type { LearningPersistence } from '../../lib/learningEngine'
import { publicOptions } from '../../public/options'
import { createLearningApp } from '../../workspaceApp'

const sharedTabs = ['Learn', 'Courses', 'Graph', 'How it works']

it.each([
  { host: 'local', options: publicOptions, tabs: [...sharedTabs, 'Backup'] },
  { host: 'embedded', options: { curriculum: publicOptions.curriculum }, tabs: sharedTabs },
])('opens How it works directly and from the $host navigation', async ({ options, tabs }) => {
  const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
  const save = vi.fn<LearningPersistence['save']>()
  const { app, router, workspace } = createLearningApp(
    { ...options, learning: { load: () => null, save } },
    createMemoryHistory(),
  )
  const root = document.createElement('div')
  await router.push('/method')
  await router.isReady()
  app.mount(root)
  try {
    const nav = root.querySelector('nav[aria-label="Primary navigation"]')!
    const method = nav.querySelector<HTMLAnchorElement>('a[href="/method"]')!
    expect([...nav.querySelectorAll('a')].map((link) => link.textContent?.trim())).toEqual(tabs)
    expect(method.querySelector('svg[aria-hidden="true"]')).not.toBeNull()
    expect(method.getAttribute('aria-current')).toBe('page')
    expect(router.currentRoute.value.name).toBe('method')
    expect(workspace.session.state.active).toBe(false)

    await router.push('/learn')
    expect(method.hasAttribute('aria-current')).toBe(false)
    expect(root.querySelector('.activity')).not.toBeNull()
    expect(root.querySelector('main .guide')).toBeNull()

    expect(save).not.toHaveBeenCalled()
    await router.push('/learn?session=active')
    await flushPromises()
    expect(workspace.session.state.active).toBe(true)
    expect(root.querySelector('.session-progress')).not.toBeNull()
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        dailyLesson: expect.objectContaining({ key: 'lesson:program' }),
      }),
    )
    save.mockClear()
    const before = { ...workspace.session.state }
    method.click()
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/method')
    expect([...nav.querySelectorAll('[aria-current="page"]')]).toEqual([method])
    expect(root.querySelector('.session-progress')).toBeNull()
    expect(workspace.session.state).toEqual(before)
    expect(save).not.toHaveBeenCalled()
  } finally {
    app.unmount()
    scroll.mockRestore()
  }
})
