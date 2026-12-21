import { mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { expect, it } from 'vitest'
import ProgramCourses from '../components/ProgramCourses.vue'
import { curriculum } from '../content'
import { createLearningWorkspace, learningWorkspacePlugin } from '../lib/workspace'

async function openProgram() {
  const workspace = createLearningWorkspace({
    curriculum,
    learning: { load: () => null, save: () => undefined },
  })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { name: 'graph', path: '/graph', component: { template: '<div />' } },
      { name: 'module', path: '/courses/module/:id', component: { template: '<div />' } },
    ],
  })
  const view = mount(ProgramCourses, {
    props: { fieldId: 'field-ee' },
    global: { plugins: [router, learningWorkspacePlugin(workspace)] },
  })
  await view.get('summary').trigger('click')
  return { view, progress: workspace.progress }
}

it('allows a later module to be previewed, added and removed independently of prerequisites', async () => {
  const { view, progress } = await openProgram()
  expect(view.findAll('h3').map((heading) => heading.text())).toEqual(['Bachelor', 'Master'])
  await view.get('select').setValue('Master')
  expect(view.findAll('h3').map((heading) => heading.text())).toEqual(['Master'])
  const unit = curriculum.degreeModules!.find(
    (item) => item.fieldId === 'field-ee' && item.semester === 8,
  )!
  await view.get('input').setValue(' ' + unit.title.toUpperCase() + ' ')
  expect(view.get('h4').text()).toBe('Semester 8')
  expect(view.get('li a').attributes('href')).toBe('/courses/module/' + unit.id)
  const toggle = view.get('li button')
  await toggle.trigger('click')
  expect(toggle.attributes('aria-pressed')).toBe('true')
  expect(progress.progressState.selectedModules).toEqual([unit.id])
  expect(progress.targetLessonIds.value).toEqual([])
  progress.completeModule(unit.id)
  await toggle.trigger('click')
  expect(toggle.attributes('aria-pressed')).toBe('false')
  expect(progress.progressState.selectedModules).toEqual([])
  expect(view.get('li').text()).toContain('Studied')
  view.unmount()
})

it('clears filters on field changes and shows medical stages by year without degree labels', async () => {
  const { view } = await openProgram()
  await view.get('select').setValue('Master')
  await view.get('input').setValue('missing title')
  expect(view.find('li').exists()).toBe(false)
  await view.get('.empty button').trigger('click')
  expect(view.findAll('h3')).toHaveLength(2)
  await view.get('select').setValue('Bachelor')
  await view.setProps({ fieldId: 'field-med' })
  expect(view.get('details').element.open).toBe(false)
  await view.get('summary').trigger('click')
  expect(view.findAll('h3').map((heading) => heading.text())).toEqual([
    'Preclinical',
    'Clinical studies',
    'Practical year',
  ])
  await view.get('select').setValue('Practical year')
  expect(view.findAll('h4').map((heading) => heading.text())).toEqual([
    'Year 6 · Semester 11',
    'Year 6 · Semester 12',
  ])
  await view.setProps({ fieldId: 'missing' })
  expect(view.find('details').exists()).toBe(false)
  view.unmount()
})
