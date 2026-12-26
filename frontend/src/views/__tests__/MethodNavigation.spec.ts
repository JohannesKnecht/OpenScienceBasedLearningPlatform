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
    expect(workspace.rounds.current()).toBeUndefined()

    await router.push('/learn')
    expect(method.hasAttribute('aria-current')).toBe(false)
    expect(root.querySelector('.today')).not.toBeNull()
    expect(root.querySelector('main .guide')).toBeNull()

    expect(save).not.toHaveBeenCalled()
    await router.push('/round')
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('lesson'))
    await flushPromises()
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        round: expect.objectContaining({
          steps: [{ key: 'computer-science:program', kind: 'lesson' }],
        }),
      }),
    )
    // Nothing distracts from the lesson. The page about the method does not end the round.
    expect(root.querySelector('nav[aria-label="Primary navigation"]')).toBeNull()
    expect(root.querySelector('.focus-bar')).not.toBeNull()
    save.mockClear()
    const step = workspace.rounds.step()
    await router.push('/method')
    await flushPromises()
    expect(root.querySelector('.focus-bar')).toBeNull()
    expect(
      [...root.querySelectorAll('nav[aria-label="Primary navigation"] [aria-current="page"]')].map(
        (link) => link.getAttribute('href'),
      ),
    ).toEqual(['/method'])
    expect(workspace.rounds.step()).toEqual(step)
    expect(save).not.toHaveBeenCalled()
  } finally {
    app.unmount()
    scroll.mockRestore()
  }
})
