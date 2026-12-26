import { beforeEach, expect, it } from 'vitest'
import { openApp } from '../../__tests__/appHarness'

beforeEach(() => localStorage.clear())

it('counts every small lesson, in a course, in its progress and as a prerequisite', async () => {
  const app = await openApp('/courses', {
    solvedUnits: ['computer-science:program/alpha', 'cs-structures:contract/alpha'],
  })
  const { catalog } = app.workspace
  const base = catalog.getOrderedCourseLessons('computer-science').length + 2
  const degree = catalog.curriculum.degreeModules!.find((row) => row.id === 'cs-structures')!
  const card = (id: string) => app.wrapper.get(`[data-program=${id}]`)
  expect(card('computer-science').get('.subject .eyebrow').text()).toContain(`${base} lessons`)
  expect(card('computer-science').get('progress').attributes('value')).toBe('1')
  expect(card('computer-science').get('progress').attributes('max')).toBe(String(base))
  await app.router.push({ name: 'courses', query: { field: degree.fieldId } })
  const length = degree.units!.length + 2
  expect(card('cs-structures').get('.subject .eyebrow').text()).toContain(`${length} lessons`)
  expect(card('cs-structures').get('progress').attributes('value')).toBe('1')
  expect(card('cs-structures').get('.shared').text()).toContain(`${base} lessons`)
  // The number of the program is the sum of its courses.
  const numbers = app.wrapper
    .findAll('[data-program] .subject .eyebrow')
    .map((item) => parseInt(item.text()))
  const tile = app.wrapper.get(`[data-field=${degree.fieldId}] small`).text()
  expect(parseInt(tile)).toBe(numbers.reduce((a, b) => a + b, 0))
  app.wrapper.unmount()
})

it('says what the second number of a course means', async () => {
  const app = await openApp('/courses')
  const { catalog } = app.workspace
  const progress = (id: string) => app.wrapper.get(`[data-program=${id}] .progress`).text()
  const base = catalog.getOrderedCourseLessons('computer-science').length + 2
  expect(progress('computer-science')).toBe(`0 of ${base}`)
  expect(progress('machine-learning')).toMatch(/^0 of \d+ with everything it needs$/)
  app.wrapper.unmount()
})

it('puts search before the programs and keeps switching programs one tap away', async () => {
  const app = await openApp('/courses')
  const main = app.wrapper.get('main')
  expect(main.get('input, [data-field]').attributes('type')).toBe('search')
  const toggle = main.get('[aria-controls="program-tiles"]')
  expect(toggle.attributes('aria-expanded')).toBe('false')
  await toggle.trigger('click')
  expect(toggle.attributes('aria-expanded')).toBe('true')
  await app.router.push('/courses?field=field-cs')
  expect(main.get('[aria-controls="program-tiles"]').attributes('aria-expanded')).toBe('false')
  expect(main.get('[data-field=field-cs]').attributes('aria-current')).toBe('true')
  expect(main.find('[data-field=field-ee]').exists()).toBe(true)
  app.wrapper.unmount()
})
