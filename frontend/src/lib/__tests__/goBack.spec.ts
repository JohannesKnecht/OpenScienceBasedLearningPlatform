import { createRouter, createWebHashHistory } from 'vue-router'
import { expect, it, vi } from 'vitest'
import { goBack } from '../goBack'

const page = { render: () => null }
async function visit(...paths: string[]) {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
  window.history.replaceState(null, '', '#/')
  const router = createRouter({
    history: createWebHashHistory(),
    routes: ['', 'list', 'again', 'lesson'].map((name) => ({
      path: '/' + name,
      name: name || 'start',
      component: page,
    })),
  })
  for (const path of paths) await router.push(path)
  return router
}
const position = () => window.history.state.position as number

it('takes a step back to the page that led here, also if its address says more', async () => {
  const router = await visit('/list?open=40', '/again')
  const before = position()
  goBack(router, { name: 'list' })
  await vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe('/list?open=40'))
  expect(position()).toBe(before - 1)
})

it('takes the place of a page that somebody has reached on another way', async () => {
  const router = await visit('/list', '/again', '/lesson')
  const before = position()
  goBack(router, { name: 'list' })
  await vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe('/list'))
  expect(position()).toBe(before)
})

it('works for somebody who came by an address', async () => {
  const router = await visit('/again')
  goBack(router, { name: 'list' })
  await vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe('/list'))
})
