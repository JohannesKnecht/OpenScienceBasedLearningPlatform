import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, expect, it, vi } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import { curriculum } from '../../content'
import { learningWorkspacePlugin } from '../../lib/workspace'
import { createLearningApp } from '../../workspaceApp'
import BackupControl from '../BackupControl.vue'
import { takeIncoming } from '../incoming'
import type { Backup } from '../transfer'

/** jsdom cannot compress anything. Here a link holds the number of solved lessons. */
const slow = vi.hoisted(() => ({ encode: (text: string) => Promise.resolve(text) }))
vi.mock('../incoming', () => ({ takeIncoming: vi.fn<() => string | undefined>() }))
vi.mock('../transfer', () => ({
  encode: (text: string) => slow.encode(text),
  decode: async (data: string) => {
    if (data === 'broken') throw Error()
    return JSON.parse(data) as Backup
  },
  restore: ({ learning }: Pick<Backup, 'learning'>) => {
    stored = JSON.parse(JSON.stringify(learning)) as Backup['learning']
  },
}))
let stored: Backup['learning'] | null = null
const solved = (text: string) => String((JSON.parse(text) as Backup).learning.solvedUnits!.length)
const units = curriculum
  .degreeModules!.find((row) => row.id === 'cs-structures')!
  .units!.map((unit) => unit.id)

beforeEach(() => {
  stored = null
  slow.encode = (text) => Promise.resolve(solved(text))
  vi.mocked(takeIncoming).mockReturnValue(undefined)
  window.scrollTo = () => {}
  Element.prototype.scrollIntoView = () => {}
})
async function open(incoming?: string, lessons = 1) {
  vi.mocked(takeIncoming).mockReturnValue(incoming)
  const { router, workspace } = createLearningApp(
    { curriculum, learning: { load: () => stored, save() {} } },
    createMemoryHistory(),
  )
  const learn = (n: number) => workspace.progress.solveUnit('cs-structures', units[n]!)
  for (let n = 0; n < lessons; n++) learn(n)
  const page = mount(BackupControl, {
    global: { plugins: [learningWorkspacePlugin(workspace), router] },
    attachTo: document.body,
  })
  const settle = async () => {
    await vi.dynamicImportSettled()
    await flushPromises()
  }
  await settle()
  const button = (name: string) => page.findAll('button').find((item) => item.text() === name)
  const press = async (name: string) => {
    expect(button(name)!.attributes()).not.toHaveProperty('disabled')
    await button(name)!.trigger('click')
    await settle()
  }
  const link = () => page.get('input[readonly]').attributes('value')!.split('#transfer=')[1]
  return { page, workspace, learn, settle, button, press, link }
}
const send = 'Send myself a link'

/** A copy with two lessons, and the first one stands in this browser too. */
const copy = JSON.stringify({
  created: '2026-01-02T00:00:00Z',
  cards: {},
  learning: {
    skillProgress: {},
    solvedUnits: units.slice(0, 2).map((id) => 'cs-structures:' + id),
  },
})

it('asks before it adds a copy to the lessons of this browser', async () => {
  const { page, press } = await open(copy)
  expect(page.text()).toContain('Add this progress?')
  expect(stored).toBeNull()
  await press('Add it')
  expect(page.text()).toContain('Your progress is back.')
  expect(page.text()).toContain('Lessons learned: 2')
  page.unmount()
})

it('takes a copy at once if this browser knows no lesson yet', async () => {
  const { page, workspace } = await open(copy, 0)
  expect(page.text()).toContain('Your progress is back.')
  expect(page.text()).toContain('Lessons learned: 2')
  // The copy comes from an earlier version. From now on its lessons have dates.
  expect(Object.keys(workspace.progress.progressState.ideas!)).toHaveLength(2)
  page.unmount()
})

it('makes a link of its own also after the learner has cancelled one', async () => {
  const { page, press, link } = await open(copy)
  expect(page.text()).toContain('Add this progress?')
  await press('Cancel')
  await press(send)
  expect(link()).toBe('1')
  page.unmount()
})

it('makes a link of its own also after a broken one has arrived', async () => {
  const { page, button, press, link } = await open('broken')
  expect(page.text()).toContain('This link is not complete.')
  await press(send)
  expect(link()).toBe('1')
  expect(button(send)).toBeUndefined()
  page.unmount()
})

it('makes a new link when the learner goes on in another tab', async () => {
  const { page, learn, settle, press, link } = await open()
  await press(send)
  expect(link()).toBe('1')
  learn(1)
  await settle()
  // The old link would miss the latest lesson.
  expect(page.find('input[readonly]').exists()).toBe(false)
  await press(send)
  expect(link()).toBe('2')
  page.unmount()
})

it('never offers an older link that was ready late', async () => {
  const waiting: (() => void)[] = []
  slow.encode = (text) => new Promise((resolve) => waiting.push(() => resolve(solved(text))))
  const { page, learn, settle, button, press, link } = await open()
  expect(button(send)!.attributes()).toHaveProperty('disabled')
  learn(1)
  await settle()
  expect(waiting).toHaveLength(2)
  waiting[1]!()
  await settle()
  waiting[0]!()
  await settle()
  expect(button(send)!.attributes()).not.toHaveProperty('disabled')
  // The next one takes time again. Until then nobody can send this one.
  learn(2)
  await settle()
  expect(button(send)!.attributes()).toHaveProperty('disabled')
  waiting[2]!()
  await settle()
  await press(send)
  expect(link()).toBe('3')
  page.unmount()
})

it('offers only the file if there can be no link', async () => {
  for (const encode of [() => Promise.resolve(''), () => Promise.reject(Error())]) {
    slow.encode = encode
    const { page, button } = await open()
    expect(button(send)).toBeUndefined()
    expect(button('Save a file')).toBeDefined()
    page.unmount()
  }
})
