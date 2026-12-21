import { describe, it, expect, vi } from 'vitest'
import router from '../index'

describe('router', () => {
  it('has 10 routes', () => {
    expect(router.getRoutes()).toHaveLength(10)
  })

  it('redirects / to /learn', () => {
    const homeRoute = router.getRoutes().find((route) => route.path === '/')
    expect(homeRoute?.redirect).toBe('/learn')
  })

  it('has a learn overview route at /learn', () => {
    const route = router.getRoutes().find((item) => item.path === '/learn')
    expect(route?.name).toBe('learn')
  })

  it('keeps Flashcards under Learn and separate from lesson detail', () => {
    expect(router.resolve('/learn/cards').name).toBe('flashcards')
    expect(router.resolve('/learn/assignment').name).toBe('lesson')
  })

  it('has a graph route at /graph', () => {
    const route = router.getRoutes().find((item) => item.path === '/graph')
    expect(route?.name).toBe('graph')
  })

  it('has a diagnostic route at /diagnostic', () => {
    const route = router.getRoutes().find((item) => item.path === '/diagnostic')
    expect(route?.name).toBe('diagnostic')
  })

  it('redirects an old review link to Learn, not a separate page', async () => {
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
    await router.push('/review/assignment')
    await router.isReady()
    scroll.mockRestore()
    expect(router.currentRoute.value.name).toBe('learn')
    expect(router.currentRoute.value.query.review).toBe('assignment')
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
