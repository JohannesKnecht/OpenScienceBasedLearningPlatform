import { mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { expect, it } from 'vitest'
import ProgramGraph from '../components/ProgramGraph.vue'
import { curriculum } from '../content'
import { createLearningWorkspace, learningWorkspacePlugin } from '../lib/workspace'

function openPlan(fieldId: string, semesters?: Record<string, number>) {
  const tracks = curriculum.tracks.map((track) =>
    track.id === fieldId ? { ...track, semesters } : track,
  )
  const workspace = createLearningWorkspace({
    curriculum: { ...curriculum, tracks },
    learning: { load: () => null, save: () => undefined },
  })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { name: 'graph', path: '/graph', component: { template: '<div />' } },
      { name: 'module', path: '/courses/module/:id', component: { template: '<div />' } },
      { name: 'course', path: '/courses/:courseId', component: { template: '<div />' } },
    ],
  })
  const view = mount(ProgramGraph, {
    props: { fieldId },
    global: { plugins: [router, learningWorkspacePlugin(workspace)] },
  })
  return { view, ...workspace }
}

it('groups courses in plan order and includes courses that no later course requires', async () => {
  const { view, catalog } = openPlan('field-cs', { 'artificial-intelligence': 4 })
  expect(view.get('h3').text()).toBe('Semester 1')
  const ids = view.findAll('[data-node]').map((node) => node.attributes('data-node'))
  expect(new Set(ids).size).toBe(ids.length)
  expect(ids).toEqual(expect.arrayContaining(catalog.getTrack('field-cs')!.courseIds))
  const terms = view.findAll('h3').map((heading) => heading.text())
  expect(terms).toEqual(Array.from({ length: 10 }, (_, n) => 'Semester ' + (n + 1)))
  const course = view.get('[data-node="artificial-intelligence"]')
  expect(course.element.closest('section')!.querySelector('h3')!.textContent).toBe('Semester 4')
  await course.trigger('click')
  expect(view.get('aside a').text()).toBe('Open course')
  expect(view.get('aside a').attributes('href')).toBe(
    '/courses/artificial-intelligence?field=field-cs',
  )
  expect(view.find('[data-node="computer-science"]').exists()).toBe(true)
  expect(view.find('[data-node="discrete"]').exists()).toBe(true)
  const add = view.get('aside button')
  await add.trigger('click')
  expect(add.attributes('aria-pressed')).toBe('true')
  expect(course.classes()).toContain('planned')
  await add.trigger('click')
  expect(add.attributes('aria-pressed')).toBe('false')
  await view.get('[data-node="computer-science"]').trigger('click')
  expect(view.find('[data-node="artificial-intelligence"]').exists()).toBe(true)
  view.unmount()
})

it('preserves school grade navigation and labels medicine from semester one', async () => {
  const { view, progress } = openPlan('field-school')
  expect(view.get('h3').text()).toBe('Kindergarten')
  expect(view.find('[data-node="school-math"]').exists()).toBe(true)
  await view.get('[data-node="school-life"]').trigger('click')
  expect(view.get('aside a').attributes('href')).toBe('/courses/school-life?field=field-school')
  await view.get('[data-node="school-life"]').trigger('click')
  await view.get('[data-node="school-grade-1"]').trigger('click')
  expect(view.get('aside a').attributes('href')).toBe('/courses/module/school-grade-1')
  await view.get('aside button').trigger('click')
  expect(progress.progressState.selectedModules).toContain('school-grade-1')
  await view.setProps({ fieldId: 'field-med' })
  expect(view.find('aside').exists()).toBe(false)
  expect(view.get('h3').text()).toBe('Year 1 · Semester 1')
  view.unmount()
})
