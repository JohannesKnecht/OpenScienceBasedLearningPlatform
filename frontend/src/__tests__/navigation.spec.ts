import { flushPromises } from '@vue/test-utils'
import { createMemoryHistory } from 'vue-router'
import { expect, it, vi } from 'vitest'
import type { LearningPersistence } from '../lib/learningEngine'
import { publicOptions } from '../public/options'
import { createLearningApp } from '../workspaceApp'
import { openApp } from './appHarness'

const nav = '[aria-label="Primary navigation"]'
const learned = {
  solvedUnits: ['cs-structures:contract/alpha'],
  ideas: { 'cs-structures:contract/alpha': { gap: 1, due: 1, last: 1, asked: 0 } },
}

it('shows three places as soon as the learner has learned something', async () => {
  const app = await openApp('/learn', learned)
  const tabs = app.wrapper.findAll(`${nav} a`)
  expect(tabs.map((link) => link.text())).toEqual(['Today', 'Courses', 'What I can do'])
  const present = () =>
    tabs.filter((link) => link.attributes('aria-current') === 'page').map((link) => link.text())
  expect(present()).toEqual(['Today'])
  await app.press('Courses')
  expect(app.path()).toBe('/courses')
  expect(present()).toEqual(['Courses'])
  await app.press('What I can do')
  expect(app.path()).toBe('/can')
  expect(present()).toEqual(['What I can do'])
  // These pages belong to none of the three places.
  for (const path of ['/graph', '/method']) {
    await app.router.push(path)
    await flushPromises()
    expect(present()).toEqual([])
  }
  // Nothing distracts from a round.
  await app.router.push('/round')
  await flushPromises()
  expect(app.wrapper.find(nav).exists()).toBe(false)
  expect(app.wrapper.find('.menu').exists()).toBe(false)
  app.wrapper.unmount()
})

it('asks a new learner for no decision, but every other page has a way back', async () => {
  const app = await openApp('/learn')
  expect(app.wrapper.find(nav).exists()).toBe(false)
  expect(app.wrapper.get('.workspace-brand').text()).not.toContain('Start page')
  await app.press('Choose a course')
  expect(app.path()).toBe('/courses')
  expect(app.wrapper.find(nav).exists()).toBe(false)
  await app.press('← Start page')
  expect(app.path()).toBe('/learn')
  await app.press('Start')
  await app.lesson('2')
  await app.press('Done for today')
  expect(app.wrapper.findAll(`${nav} a`)).toHaveLength(3)
  app.wrapper.unmount()
})

it('takes the message about missing texts away with the page that needs them', async () => {
  const app = await openApp('/learn', learned, 'offline')
  const alert = () => app.wrapper.find('[role=alert]')
  expect(alert().exists()).toBe(false)
  void app.router.push('/courses/module/cs-structures')
  await vi.waitFor(() => expect(alert().exists()).toBe(true))
  expect(alert().text()).toContain('Some texts could not be loaded.')
  expect(app.path()).toBe('/learn')
  await app.press('Courses')
  expect(app.path()).toBe('/courses')
  expect(alert().exists()).toBe(false)
  app.wrapper.unmount()
})

it.each([null, learned])(
  'opens the catalog from the menu at any level of progress (%#)',
  async (state) => {
    const app = await openApp('/method', state)
    const menu = app.wrapper.get('.menu button')
    await menu.trigger('click')
    const courses = app.wrapper.get('.menu a[href="/courses"]')
    expect(courses.text()).toBe('Courses')
    await courses.trigger('click')
    await flushPromises()
    expect(app.path()).toBe('/courses')
    expect(menu.attributes('aria-expanded')).toBe('false')
    expect(app.wrapper.get('main h1').text()).toBe('Courses')
    expect(app.wrapper.get('input[type="search"]').isVisible()).toBe(true)
    app.wrapper.unmount()
  },
)

it('has a menu that closes again', async () => {
  const app = await openApp('/learn')
  const button = app.wrapper.get('.menu button')
  const list = document.getElementById(button.attributes('aria-controls')!)!
  const isOpen = () => button.attributes('aria-expanded') === 'true' && list.style.display === ''
  const isClosed = () =>
    button.attributes('aria-expanded') === 'false' && list.style.display === 'none'
  expect(button.attributes('aria-label')).toBe('Menu')
  expect(isClosed()).toBe(true)

  await button.trigger('click')
  expect(isOpen()).toBe(true)
  await button.trigger('click')
  expect(isClosed()).toBe(true)

  await button.trigger('click')
  await app.wrapper.get('.menu a').trigger('keydown', { key: 'Escape' })
  await flushPromises()
  expect(isClosed()).toBe(true)
  expect(document.activeElement).toBe(button.element)

  await button.trigger('click')
  await app.wrapper.get('main').trigger('click')
  expect(isClosed()).toBe(true)

  await button.trigger('click')
  const link = app.wrapper.findAll('.menu a').find((item) => item.text().startsWith('Why'))!
  ;(link.element as HTMLElement).focus()
  await app.press('Why the app works this way')
  expect(app.path()).toBe('/method')
  expect(isClosed()).toBe(true)
  // A screen reader goes on at the start of the new page and not at a link that has disappeared.
  expect(document.activeElement).toBe(app.wrapper.get('main').element)

  // A tap on the page that is already open closes the menu too.
  await button.trigger('click')
  await app.press('Why the app works this way')
  expect(isClosed()).toBe(true)
  expect(document.activeElement).toBe(button.element)
  app.wrapper.unmount()
})

const shared = ['Why the app works this way', 'How topics connect']
it.each([
  {
    host: 'local',
    options: publicOptions,
    links: ['Courses', 'Learning stats', 'Save my progress', ...shared, 'The project on GitHub'],
  },
  {
    host: 'embedded',
    options: { curriculum: publicOptions.curriculum },
    links: ['Courses', 'Learning stats', ...shared],
  },
])('opens the pages about the app in the $host menu without a change', async (host) => {
  const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
  const save = vi.fn<LearningPersistence['save']>()
  const { app, router, workspace } = createLearningApp(
    { ...host.options, learning: { load: () => null, save } },
    createMemoryHistory(),
  )
  const root = document.createElement('div')
  await router.push('/method')
  await router.isReady()
  app.mount(root)
  try {
    const menu = root.querySelector('.menu')!
    const method = menu.querySelector<HTMLAnchorElement>('a[href="/method"]')!
    expect([...menu.querySelectorAll('a')].map((link) => link.textContent?.trim())).toEqual(
      host.links,
    )
    expect(method.getAttribute('aria-current')).toBe('page')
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
    expect(root.querySelector('.menu')).toBeNull()
    expect(root.querySelector('.focus-bar')).not.toBeNull()
    save.mockClear()
    const step = workspace.rounds.step()
    await router.push('/method')
    await flushPromises()
    expect(root.querySelector('.focus-bar')).toBeNull()
    expect(root.querySelector('.menu [aria-current="page"]')?.getAttribute('href')).toBe('/method')
    expect(workspace.rounds.step()).toEqual(step)
    expect(save).not.toHaveBeenCalled()
  } finally {
    app.unmount()
    scroll.mockRestore()
  }
})
