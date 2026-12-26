import { describe, it, expect, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { createMemoryHistory } from 'vue-router'
import { createLearningRouter } from '../index'
import { createLearningApp } from '../../workspaceApp'
import { publicOptions } from '../../public/options'
const router = createLearningRouter(createMemoryHistory())

describe('router', () => {
  it('only registers the Backup tab for workspaces that supply a backup view', () => {
    const local = createLearningApp(publicOptions, createMemoryHistory())
    expect(local.router.resolve('/backup').name).toBe('backup')
    const host = createLearningApp(
      { ...publicOptions, progress: { control: { template: '<button>Sync</button>' } } },
      createMemoryHistory(),
    )
    expect(host.router.hasRoute('backup')).toBe(false)
  })

  it('opens the pages of a round only while the round teaches them', async () => {
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
    try {
      const { router, workspace } = createLearningApp(
        { ...publicOptions, learning: { load: () => null, save: () => {} } },
        createMemoryHistory(),
      )
      const path = '/courses/module/ee-two-port'
      workspace.progress.toggleModule('ee-two-port')
      await router.push(path + '?session=active')
      expect(router.currentRoute.value.path).toBe('/round')
      workspace.rounds.begin()
      await router.push(path + '?session=active')
      expect(router.currentRoute.value.fullPath).toBe(path + '?session=active')
      // The same page is open to everybody without the round.
      await router.push(path)
      expect(router.currentRoute.value.fullPath).toBe(path)
      await router.push('/courses/module/cs-structures?session=active')
      expect(router.currentRoute.value.path).toBe('/round')
      // Other pages leave the round as it is.
      await router.push('/backup')
      expect(workspace.rounds.step()).toMatchObject({ kind: 'lesson' })
    } finally {
      await flushPromises()
      scroll.mockRestore()
    }
  })
  it('opens the course catalog separately from the study queue', () => {
    expect(router.resolve({ name: 'courses' }).path).toBe('/courses')
    expect(router.resolve('/courses').name).toBe('courses')
  })

  it('redirects / to /learn', () => {
    const homeRoute = router.getRoutes().find((route) => route.path === '/')
    expect(homeRoute?.redirect).toBe('/learn')
  })

  it('has a learn overview route at /learn', () => {
    const route = router.getRoutes().find((item) => item.path === '/learn')
    expect(route?.name).toBe('learn')
  })

  it('redirects the retired flashcard picker to unified Learn', () => {
    expect(router.getRoutes().find((r) => r.path === '/learn/cards')?.redirect).toBe('/learn')
    expect(router.resolve('/learn/assignment').name).toBe('lesson')
  })

  it('has a graph route at /graph', () => {
    const route = router.getRoutes().find((item) => item.path === '/graph')
    expect(route?.name).toBe('graph')
  })

  it('has a diagnostic route at /diagnostic', () => {
    const route = router.getRoutes().find((item) => item.path === '/diagnostic')
    expect(route?.redirect).toBe('/learn')
  })

  it('redirects an old review link to Learn, not a separate page', async () => {
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
    await router.push('/review/assignment')
    await router.isReady()
    await flushPromises()
    scroll.mockRestore()
    expect(router.currentRoute.value.name).toBe('learn')
    expect(router.currentRoute.value.query.review).toBeUndefined()
  })

  it('has a lesson route with params', () => {
    const route = router.getRoutes().find((item) => item.path === '/learn/:lessonSlug')
    expect(route?.name).toBe('lesson')
    expect(typeof route?.components?.default).toBe('function')
  })

  it('has a practice route with params', () => {
    const route = router.getRoutes().find((item) => item.path === '/practice/:lessonSlug')
    expect(route?.name).toBe('practice')
    expect(typeof route?.components?.default).toBe('function')
  })

  it('keeps legacy lesson routes with module params', () => {
    const route = router.getRoutes().find((item) => item.path === '/learn/:moduleSlug/:lessonSlug')
    expect(route?.name).toBe('lesson-legacy')
  })

  it('keeps legacy practice routes with module params', () => {
    const route = router
      .getRoutes()
      .find((item) => item.path === '/practice/:moduleSlug/:lessonSlug')
    expect(route?.name).toBe('practice-legacy')
  })
})
