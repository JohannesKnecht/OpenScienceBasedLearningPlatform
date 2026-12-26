// @vitest-environment node
import { expect, it } from 'vitest'
import { report } from '../../scripts/check-figures'
import { authoredFlashcards, curriculum } from '../content'

// Keep each field within the normal test timeout as the catalog grows.
// Iterate over actual modules so a newly added field is covered automatically.
const { degreeModules = [], ...core } = curriculum

it('renders inline and display math in lessons, exercises and cards', () => {
  expect(JSON.stringify(core)).toMatch(/\$[^$\d]+\$/)
  expect(report({ core, authoredFlashcards })).toEqual({})
})

for (const field of new Set(degreeModules.map((course) => course.fieldId))) {
  it('renders math in every course of ' + field, () => {
    expect(report(degreeModules.filter((course) => course.fieldId === field))).toEqual({})
  })
}
