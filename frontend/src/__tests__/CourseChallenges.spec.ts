import { mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { expect, it, vi } from 'vitest'
import CourseList from '../components/CourseList.vue'
import { curriculum } from '../content'
import type { CourseChallenge } from '../content/model'
import { createLearningWorkspace, learningWorkspacePlugin } from '../lib/workspace'

const practice: CourseChallenge[] = [
  {
    title: 'Trace a switch',
    task: 'Run `ON`, then `OFF`. Is the lamp lit?',
    checks: ['The last instruction switches it off.'],
    targets: ['program', 'input-output'],
  },
  {
    title: 'Trace a display',
    task: 'Predict the display.',
    checks: ['The number appears.'],
    targets: ['first-print'],
  },
]
const exam: CourseChallenge = {
  title: 'Design a lamp controller',
  task: 'A lamp starts switched off.',
  checks: [],
  targets: ['program'],
  parts: [
    { prompt: 'Trace the first instruction.', solution: 'The controller reads `ON`.' },
    { prompt: 'Trace the final instruction.', solution: 'The controller reads `OFF`.' },
    { prompt: 'How might the program fail?', solution: 'A wire could be loose.' },
    { prompt: 'Design a test.', solution: 'Check the circuit.' },
  ],
}

async function mountChallenges(challenges: CourseChallenge[]) {
  const fixture = structuredClone(curriculum)
  for (const course of fixture.courses) delete course.challenges
  fixture.courses[0]!.challenges = challenges
  const save = vi.fn<() => void>()
  const workspace = createLearningWorkspace({
    curriculum: fixture,
    learning: { load: () => null, save },
  })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: ['graph', 'learn', 'courses', 'course'].map((name) => ({
      name,
      path: name === 'course' ? '/courses/:courseId' : '/' + name,
      component: { template: '<div/>' },
    })),
  })
  await router.push('/courses')
  const view = mount(CourseList, {
    global: { plugins: [router, learningWorkspacePlugin(workspace)] },
  })
  const dialog = view.get('dialog')
  // jsdom has no native dialog implementation.
  const element = dialog.element as HTMLDialogElement
  element.showModal = () => {
    element.open = true
  }
  element.close = () => {
    element.open = false
    element.dispatchEvent(new Event('close'))
  }
  return { view, dialog, element, save }
}

it('offers optional ungraded challenges, keeps checks hidden and links individual lessons', async () => {
  const { view, dialog, element, save } = await mountChallenges(practice)
  expect(view.findAll('.challenge-link')).toHaveLength(1)
  expect(view.find('.final-link').exists()).toBe(false)
  await view.get('.challenge-link').trigger('click')
  expect(element.open).toBe(true)
  expect(dialog.text()).toContain('Trace a switch')
  expect(dialog.text()).not.toContain('The last instruction')
  expect(dialog.findAll('a').map((a) => a.attributes('href'))).toEqual([
    '/graph?lesson=program',
    '/graph?lesson=input-output',
  ])
  await dialog.get('.reveal').trigger('click')
  expect(dialog.text()).toContain('The last instruction switches it off.')
  await dialog.get('footer .primary').trigger('click')
  expect(dialog.text()).toContain('Trace a display')
  expect(dialog.find('ol').exists()).toBe(false)
  await dialog.get('footer button').trigger('click')
  expect(dialog.text()).toContain('Trace a switch')
  expect(dialog.find('ol').exists()).toBe(false)
  expect(save).not.toHaveBeenCalled()
  view.unmount()
})

it('separates the final problem from practice and reveals only requested solutions', async () => {
  const { view, dialog, save } = await mountChallenges([...practice, exam])
  await view.get('.challenge-link').trigger('click')
  expect(dialog.text()).toContain('Self-check · 1 of 2')
  await dialog.get('footer .primary').trigger('click')
  expect(dialog.get('footer .primary').text()).toBe('Close')
  await dialog.get('footer .primary').trigger('click')
  await view.get('.final-link').trigger('click')
  expect(dialog.get('h2').text()).toBe(exam.title)
  expect(dialog.find('.picker-button').exists()).toBe(false)
  expect(dialog.text()).toContain('ungraded')
  expect(dialog.findAll('section')).toHaveLength(4)
  expect(dialog.find('input').exists()).toBe(false)
  expect(dialog.find('.reveal').exists()).toBe(false)
  expect(dialog.get('a').attributes('href')).toBe('/graph?lesson=program')
  for (const part of exam.parts!) {
    expect(dialog.text()).toContain(part.prompt)
    expect(dialog.text()).not.toContain(part.solution.replace(/`/g, ''))
  }
  const toggle = dialog.get('[aria-label="Show solution for part 1"]')
  expect(toggle.attributes('aria-expanded')).toBe('false')
  await toggle.trigger('click')
  expect(toggle.attributes('aria-expanded')).toBe('true')
  expect(dialog.get('code').text()).toBe('ON')
  expect(dialog.findAll('input')).toHaveLength(1)
  await dialog.get('[aria-label="Show solution for part 3"]').trigger('click')
  expect(dialog.text()).toContain('A wire could be loose.')
  expect(dialog.findAll('input')).toHaveLength(2)
  await toggle.trigger('click')
  expect(dialog.find('code').exists()).toBe(false)
  expect(dialog.text()).toContain('A wire could be loose.')
  expect(save).not.toHaveBeenCalled()
  view.unmount()
})

it('jumps to any practice title without exposing checks or the final problem', async () => {
  const investigations = Array.from({ length: 13 }, (_, index) => ({
    title: `Investigation ${index + 1}`,
    task: `Investigate case ${index + 1}.`,
    checks: [`Solution to case ${index + 1}.`],
    targets: ['first-print'],
  }))
  const { view, dialog, element, save } = await mountChallenges([
    ...practice,
    ...investigations,
    exam,
  ])
  await view.get('.challenge-link').trigger('click')
  await dialog.get('.reveal').trigger('click')
  const picker = dialog.get('.picker-button')
  expect(picker.attributes('aria-expanded')).toBe('false')
  await picker.trigger('click')
  expect(picker.attributes('aria-expanded')).toBe('true')
  const choices = dialog.findAll('.picker-list button')
  expect(choices).toHaveLength(15)
  expect(choices[0]!.attributes('aria-current')).toBe('true')
  expect(dialog.text()).not.toContain(exam.title)
  expect(dialog.text()).not.toContain('The last instruction')
  expect(dialog.text()).not.toContain('Investigate case')
  expect(dialog.text()).not.toContain('Solution to case')
  expect(dialog.find('footer').exists()).toBe(false)

  element.scrollTop = 500
  await choices[14]!.trigger('click')
  expect(element.scrollTop).toBe(0)
  expect(picker.attributes('aria-expanded')).toBe('false')
  expect(dialog.get('h2').text()).toBe('Investigation 13')
  expect(dialog.get('.task').text()).toBe('Investigate case 13.')
  expect(dialog.get('.reveal').attributes('aria-expanded')).toBe('false')
  expect(dialog.get('footer .primary').text()).toBe('Close')
  await picker.trigger('click')
  expect(dialog.get('.picker-list [aria-current]').text()).toContain('Investigation 13')
  await dialog.get('.picker-list button').trigger('click')
  expect(dialog.get('h2').text()).toBe(practice[0]!.title)
  expect(dialog.text()).not.toContain('The last instruction')
  expect(save).not.toHaveBeenCalled()
  view.unmount()
})

it('dismisses the picker on cancel and keeps the existing challenge open', async () => {
  const { view, dialog, element } = await mountChallenges(practice)
  await view.get('.challenge-link').trigger('click')
  await dialog.get('.picker-button').trigger('click')
  const cancel = new Event('cancel', { cancelable: true })
  element.dispatchEvent(cancel)
  expect(cancel.defaultPrevented).toBe(true)
  await view.vm.$nextTick()
  expect(dialog.get('h2').text()).toBe(practice[0]!.title)
  expect(dialog.find('.picker-list').exists()).toBe(false)
  expect(element.open).toBe(true)
  expect(element.dispatchEvent(new Event('cancel', { cancelable: true }))).toBe(true)
  view.unmount()
})

it('omits the picker if only one practice challenge exists', async () => {
  const { view, dialog } = await mountChallenges([practice[0]!, exam])
  await view.get('.challenge-link').trigger('click')
  expect(dialog.text()).toContain('Self-check · 1 of 1')
  expect(dialog.find('.picker-button').exists()).toBe(false)
  expect(dialog.find('footer').exists()).toBe(false)
  view.unmount()
})

it('keeps self-assessment in the open dialog only, including for a standalone final problem', async () => {
  const { view, dialog, save } = await mountChallenges([exam])
  expect(view.find('.challenge-link').exists()).toBe(false)
  const launch = view.get('.final-link')
  await launch.trigger('click')
  expect(dialog.get('output').text()).toBe('0 / 4')
  for (const part of dialog.findAll('section')) {
    await part.get('button').trigger('click')
    await part.get('input').setValue(true)
  }
  expect(dialog.get('output').text()).toBe('4 / 4')
  await dialog.get('input').setValue(false)
  expect(dialog.get('output').text()).toBe('3 / 4')
  await dialog.get('.close').trigger('click')
  expect(view.find('output').exists()).toBe(false)
  await launch.trigger('click')
  expect(dialog.get('output').text()).toBe('0 / 4')
  expect(dialog.find('input').exists()).toBe(false)
  await dialog.get('[aria-label="Show solution for part 2"]').trigger('click')
  expect(dialog.get('input').element.checked).toBe(false)
  expect(save).not.toHaveBeenCalled()
  view.unmount()
})
