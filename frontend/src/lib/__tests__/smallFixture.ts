import { curriculum } from '../../content'
import type { CourseUnit, CurriculumDocument } from '../../content/model'
import { addSteps, type GermanSteps, type StepBank } from '../../content/steps'

const problem = (n: number) => ({
  task: `Add 1 and ${n}.`,
  answers: [String(n + 1)],
  solution: `The sum is ${n + 1}.`,
})
const texts = (name: string) => ({
  can: `Use ${name}.`,
  screens: [
    {
      text: `Look at ${name}.`,
      ask: `Which one is ${name}?`,
      choices: [
        ['This one', 'It fits.'],
        ['Another one', 'It has another shape.'],
      ] as [string, string][],
    },
    { ask: `How many parts has ${name}?`, answers: ['2'], why: 'Count both.' },
  ],
  words: { part: 'A part is a piece of the whole.' },
  reviews: [problem(20), problem(30)],
})
export const small = (id: string, n: number): CourseUnit => ({
  id,
  title: `Small ${id}`,
  lesson: `Keep ${id} in mind.`,
  cards: [
    [`What is ${id}?`, `The idea ${id}.`],
    [`Where is ${id}?`, `In step ${n}.`],
  ],
  ...problem(n),
  ...texts(id),
})

/** The first lesson of a base course and of a degree course get two small lessons each. */
export const rows = { program: 'computer-science:program', contract: 'cs-structures:contract' }
export function dividedCurriculum() {
  const document: CurriculumDocument = structuredClone(curriculum)
  const steps = [small('alpha', 1), small('beta', 2)]
  const entry = { steps, ...texts('both') }
  const banks: Record<string, StepBank> = {
    'computer-science': { program: entry },
    'cs-structures': { contract: entry },
  }
  const lesson = document.lessons.find((row) => row.id === 'program')!
  const unit = document.degreeModules!.find((row) => row.id === 'cs-structures')!.units![0]!
  // The compiled curriculum knows only the titles.
  for (const row of [lesson, unit])
    row.steps = steps.map(({ id, title, can }) => ({ id, title, can }) as CourseUnit)
  const add = (german?: Record<string, GermanSteps>) => addSteps(document, banks, german)
  return { document, banks, add }
}
