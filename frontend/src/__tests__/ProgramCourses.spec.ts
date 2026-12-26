import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { expect, it } from 'vitest'
import ProgramCourses from '../components/ProgramCourses.vue'
import { curriculum } from '../content'
import { fillCurriculum, OUTLINES, splitCurriculum } from '../content/split'
import { createContentLoader, type ContentLoader } from '../lib/contentLoader'
import { createLearningWorkspace, learningWorkspacePlugin } from '../lib/workspace'

async function openProgram(document = curriculum, content?: ContentLoader) {
  const workspace = createLearningWorkspace({
    curriculum: document,
    content,
    learning: { load: () => null, save: () => undefined },
  })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { name: 'graph', path: '/graph', component: { template: '<div />' } },
      { name: 'course', path: '/courses/:courseId', component: { template: '<div />' } },
      { name: 'courses', path: '/courses', component: { template: '<div />' } },
      { name: 'learn', path: '/learn', component: { template: '<div />' } },
      { name: 'module', path: '/courses/module/:id', component: { template: '<div />' } },
    ],
  })
  const view = mount(ProgramCourses, {
    props: { fieldId: 'field-ee' },
    global: { plugins: [router, learningWorkspacePlugin(workspace)] },
  })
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
  expect(view.get('article a').attributes('href')).toBe('/courses/module/' + unit.id)
  const toggle = view.get('article button')
  await toggle.trigger('click')
  expect(toggle.attributes('aria-pressed')).toBe('true')
  expect(progress.progressState.selectedModules).toEqual([unit.id])
  expect(progress.targetLessonIds.value).toEqual([])
  progress.completeModule(unit.id)
  for (const step of unit.units!) progress.solveUnit(unit.id, step.id)
  await toggle.trigger('click')
  expect(toggle.attributes('aria-pressed')).toBe('false')
  expect(progress.progressState.selectedModules).toEqual([])
  expect(view.get('article').text()).toContain('Studied')
  view.unmount()
})

it('lists the courses at once and finds a lesson as soon as the titles arrive', async () => {
  const { index, chunks } = splitCurriculum(structuredClone(curriculum))
  let arrive = () => {}
  const titles = chunks.find((chunk) => chunk.owners.includes(OUTLINES))!
  const content = createContentLoader([{ file: 'titles', owners: titles.owners }], async () => {
    await new Promise<void>((resolve) => (arrive = resolve))
    fillCurriculum(index, titles.part)
  })
  const { view } = await openProgram(index, content)
  const course = curriculum.degreeModules!.find((item) => item.fieldId === 'field-ee')!
  const lesson = course.units![course.units!.length - 1]!.title
  expect(view.text()).toContain(course.title)
  await view.get('input').setValue(lesson)
  expect(view.find('article').exists()).toBe(false)
  arrive()
  await flushPromises()
  expect(view.get('article').text()).toContain(course.title)
  expect(
    view
      .findAll('article details')
      .map((row) => row.text())
      .join(),
  ).toContain(lesson)
  view.unmount()
})

it('clears filters on field changes and shows medical stages by year without degree labels', async () => {
  const { view } = await openProgram()
  await view.get('select').setValue('Master')
  await view.get('input').setValue('missing title')
  expect(view.find('article').exists()).toBe(false)
  await view.get('.empty button').trigger('click')
  expect(view.findAll('h3')).toHaveLength(2)
  await view.get('select').setValue('Bachelor')
  await view.setProps({ fieldId: 'field-med' })
  expect(view.get('input').element.value).toBe('')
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
  expect(view.find('.program').exists()).toBe(false)
  view.unmount()
})

it('makes the recommended first semester part of the same searchable program', async () => {
  const { view, progress } = await openProgram()
  await view.setProps({ fieldId: 'field-cs' })
  await view.get('select').setValue('Bachelor')
  const first = view.get('.term')
  expect(first.get('h4').text()).toBe('Semester 1')
  expect(first.find('[data-course="computer-science"]').exists()).toBe(true)
  expect(first.find('[data-course="artificial-intelligence"]').exists()).toBe(false)
  expect(view.findAll('[data-course="computer-science"]')).toHaveLength(1)
  await view.get('input').setValue('What is a program?')
  expect(view.findAll('article')).toHaveLength(1)
  await view.get('article button.toggle').trigger('click')
  expect(progress.targetLessonIds.value).toContain('program')
  await view.get('input').setValue('Data Structures')
  expect(view.get('[data-program="cs-structures"] .subject').attributes('href')).toBe(
    '/courses/module/cs-structures',
  )
  await view.get('select').setValue('Master')
  expect(view.find('[data-course="computer-science"]').exists()).toBe(false)
  view.unmount()
})

it('puts a matching course name ahead of mentions in lessons across the catalog', async () => {
  const { view } = await openProgram()
  await view.setProps({ fieldId: undefined })
  await view.get('input').setValue('computer science')
  expect(view.get('article').attributes('data-program')).toBe('computer-science')
  await view.get('input').setValue('  Physics I   Mechanics ')
  expect(view.get('article').attributes('data-program')).toBe('physics-1')
  await view.get('input').setValue('Algorithms')
  expect(view.get('article h2').text()).toMatch(/Algorithms/i)
  await view.get('input').setValue('   ')
  expect(view.get('article').attributes('data-program')).toBe('computer-science')
  view.unmount()
})
