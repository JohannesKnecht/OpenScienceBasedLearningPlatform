import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'

// A staged course can sit beside a build that still teaches the original lessons.
export const curriculum = JSON.parse(
  readFileSync(new URL('../src/content/curriculum.json', import.meta.url), 'utf8'),
)
export const program = curriculum.lessons.find((lesson) => lesson.id === 'program')
export const smallCS = Boolean(program.steps?.length)

/** Answers the question on the page. The app shuffles them, and some have a choice while others ask for a number. */
export async function reply(page, press, { assessments }, right) {
  const main = page.locator('main')
  const text = await main.innerText()
  const item = assessments
    .flatMap(({ items, application }) => (application ? [...items, application] : items))
    .find(({ prompt }) => text.includes(prompt))
  assert(item, 'No published question fits: ' + text)
  if (item.options) {
    const option = item.options.find((one) => (one === item.correctAnswer) === right)
    await main.getByRole('radio', { name: option, exact: true }).check()
  } else {
    const answer = item.correctAnswer ?? item.acceptedAnswers[0]
    await main.getByRole('textbox').fill(right ? answer : '-1')
  }
  await press(main.getByRole('button', { name: 'Check answer', exact: true }))
}
