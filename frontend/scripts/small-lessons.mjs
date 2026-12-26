/** Work through small lessons in the browser as a learner does. The banks tell the right answers. */
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { formula } from '../src/lib/figure.ts'

const banks = new URL('../../content/steps/', import.meta.url)
const translations = new URL('../../content/de/steps/', import.meta.url)
const read = (folder, course) => JSON.parse(readFileSync(new URL(course + '.json', folder), 'utf8'))
const KINDS = ['choices', 'answers', 'order', 'pairs', 'tap', 'build', 'fill', 'place', 'switch']
const kindOf = (question) => KINDS.find((kind) => kind in question)

/** All small lessons of a course in their order, each with the topic that it belongs to. */
export const lessonsOf = (course) =>
  Object.entries(read(banks, course)).flatMap(([row, { steps }]) =>
    steps.map((lesson) => ({ ...lesson, course, row })),
  )

function current(german, course, key, source) {
  const other = german[key]
  assert(
    other?.of && other.of === source.checked,
    `Missing or stale German lesson: ${course}:${key}`,
  )
  return other
}

export function inGerman(lesson, german = read(translations, lesson.course)) {
  return {
    ...lesson,
    ...current(german, lesson.course, lesson.row + '/' + lesson.id, lesson),
  }
}

/** Both the small steps and the final task of each topic need a current translation. */
export function germanLessonsOf(course) {
  const german = read(translations, course)
  for (const [row, topic] of Object.entries(read(banks, course))) current(german, course, row, topic)
  return lessonsOf(course).map((lesson) => inGerman(lesson, german))
}

/** The larger problems at the end of the topics of a course. They tell whether somebody knows a topic. */
export const problemsOf = (course) =>
  Object.values(read(banks, course)).flatMap(({ reviews }) => reviews)

/** For each kind of question the first lesson in this course that has it. */
export function oneOfEach(course) {
  const found = new Map()
  for (const lesson of lessonsOf(course))
    for (const screen of lesson.screens)
      if (!found.has(kindOf(screen))) found.set(kindOf(screen), lesson)
  return new Set(found.values())
}

export const plain = (text) => text.replace(/[`$*]/g, '').replace(/\s+/g, ' ').trim()
/** What somebody can do after a lesson, as the app shows it. */
export const able = ({ can }) => plain(can).replace(/\.$/, '')
/** A formula loses spaces and signs when the app sets it, so only its characters are compared. */
const bare = (text) => text.replace(/−/g, '-').replace(/[\s`$*^_{}\\]/g, '')

/** What stands on the page, without the hidden copy of each formula for screen readers. */
const seen = (elements) =>
  elements.evaluateAll((nodes) =>
    nodes.map((node) => {
      const copy = node.cloneNode(true)
      for (const twin of copy.querySelectorAll('.katex-mathml')) twin.remove()
      return copy.textContent
    }),
  )

async function pick({ press }, options, text) {
  const texts = await seen(options)
  const index = texts.map(bare).indexOf(bare(text))
  assert(index >= 0, `“${text}” is not among ${texts.join(' | ')}`)
  await press(options.nth(index))
}

/** Which boxes have to be on. The boxes count together, or a formula in a, b, c and d gives the result. */
function switched({ figure, switch: goal }) {
  if (figure.kind === 'grid') return Array(goal).fill(true)
  const { boxes, rule } = figure
  const evaluate = rule && formula(rule)
  const values = (state) => boxes.map(([, value = 1], i) => (state & (1 << i) ? value : 0))
  const total = (state) =>
    rule
      ? evaluate(Object.fromEntries(values(state).map((n, i) => [String.fromCharCode(97 + i), n])))
      : values(state).reduce((sum, value) => sum + value, 0)
  for (let state = 0; state < 1 << boxes.length; state++)
    if (Math.abs(total(state) - goal) < 1e-9) return boxes.map((_, i) => !!(state & (1 << i)))
  throw new Error('No setting gives ' + goal)
}

/** A part of a figure has its name for screen readers. A line of a program is read out instead of its number. */
function partOf(item, { kind, lines }, name) {
  const texts = kind === 'lines' ? lines.map((line) => line.trim()) : [name]
  const text = kind === 'lines' ? texts[name - 1] : name
  const twins = kind === 'lines' ? texts.slice(0, name - 1).filter((line) => line === text) : []
  return item.locator(`svg [aria-label=${JSON.stringify(text)}]`).nth(twins.length)
}

/** Give the right answer to a question of any kind. */
export async function solve(tools, item, question, words) {
  const { press } = tools
  const check = () => press(item.getByRole('button', { name: words.check, exact: true }))
  const kind = kindOf(question)
  if (kind === 'choices')
    await pick(tools, item.locator('.options .option'), question.choices[0][0])
  else if (kind === 'answers') {
    await item.getByRole('textbox').fill(question.answers[0])
    await check()
  } else if (kind === 'order' || kind === 'build') {
    for (const tile of question[kind]) await pick(tools, item.locator('.pool .option'), tile)
    await check()
  } else if (kind === 'pairs')
    for (const pair of question.pairs)
      for (const side of [0, 1])
        await pick(tools, item.locator('.pairs > div').nth(side).locator('.option'), pair[side])
  else if (kind === 'tap') {
    for (const name of [question.tap].flat()) await press(partOf(item, question.figure, name))
    if (Array.isArray(question.tap)) await check()
  } else if (kind === 'fill') {
    const boxes = question.fill.rows.flat().filter(Array.isArray)
    for (const [answer] of boxes)
      if (question.from) await pick(tools, item.locator('.pool .option'), answer)
      else {
        await item.getByRole('textbox').fill(answer)
        await check()
      }
  } else if (kind === 'switch') {
    for (const [i, on] of switched(question).entries())
      if (on) await press(item.getByRole('switch').nth(i))
    await check()
  } else {
    // The sliders below the figure do the same as a finger on it.
    for (const [i, value] of [question.place.at].flat().entries())
      await item
        .getByRole('slider')
        .nth(i)
        .evaluate((slider, at) => {
          slider.value = at
          slider.dispatchEvent(new Event('input'))
        }, value)
    await check()
  }
}

/** Give a wrong answer to a question of any kind. */
export async function err(tools, item, question, words) {
  const { press } = tools
  const check = () => press(item.getByRole('button', { name: words.check, exact: true }))
  const kind = kindOf(question)
  if (kind === 'choices')
    await pick(tools, item.locator('.options .option'), question.choices[1][0])
  else if (kind === 'answers' || (kind === 'fill' && !question.from)) {
    await item.getByRole('textbox').fill('-987')
    await check()
  } else if (kind === 'fill') {
    const [[answer]] = question.fill.rows.flat().filter(Array.isArray)
    const wrong = question.from.find((tile) => tile !== answer)
    await pick(tools, item.locator('.pool .option'), wrong)
  } else if (kind === 'order' || kind === 'build') {
    for (const tile of [...question[kind]].reverse())
      await pick(tools, item.locator('.pool .option'), tile)
    await check()
  } else if (kind === 'pairs')
    for (const [side, pair] of [question.pairs[0], question.pairs[1]].entries())
      await pick(tools, item.locator('.pairs > div').nth(side).locator('.option'), pair[side])
  else if (kind === 'tap') {
    const names = [question.tap].flat().map(String)
    const others = await item
      .locator('svg [aria-label][role=button]')
      .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('aria-label')))
    const wrong = others.findIndex((name) => !names.includes(name))
    await press(item.locator('svg [aria-label][role=button]').nth(wrong))
    if (Array.isArray(question.tap)) await check()
  } else await check()
}

/** The question on the page, found by its words. */
export async function questionOn(area, questions) {
  const asked = area.locator('.task, .card-prompt')
  await asked.waitFor()
  const text = bare((await seen(asked))[0])
  const found = questions.find(({ task }) => bare(task) === text)
  assert(found, 'No bank has this question: ' + text)
  return found
}

/** The words on the buttons in both languages. */
export const english = {
  next: 'Continue',
  check: 'Check',
  alone: 'Now without help',
  save: 'Save & continue',
  first: 'Not yet. A first step:',
  can: 'Now you can',
  unknown: 'I don’t know yet',
  way: 'The way to the answer',
  done: 'Done for today',
  rest: 'See you tomorrow.',
}
export const german = {
  next: 'Weiter',
  check: 'Prüfen',
  alone: 'Jetzt ohne Hilfe',
  save: 'Speichern und weiter',
  first: 'Noch nicht. Ein erster Schritt:',
  can: 'Das kannst du jetzt',
  unknown: 'Das weiß ich noch nicht',
  way: 'Der Weg zur Antwort',
  done: 'Fertig für heute',
  rest: 'Bis morgen.',
}

/** Work through the small lesson on the page and solve its problem alone. With `misses` the learner errs on the way. */
export async function learn(tools, lesson, { misses = false, words = english } = {}) {
  const { page, press, widthCheck } = tools
  const button = (scope, name) => scope.getByRole('button', { name, exact: true })
  await page.locator('.play h1').getByText(plain(lesson.title), { exact: true }).waitFor()
  const items = page.locator('.play ol > li')
  let miss = misses
  for (const [index, screen] of lesson.screens.entries()) {
    const item = items.nth(index)
    if (miss && screen.choices) {
      const [text, reply] = screen.choices[1]
      await pick(tools, item.locator('.options .option'), text)
      await item.locator('.feedback').getByText(plain(reply), { exact: true }).waitFor()
      assert.equal(await button(item, words.next).count(), 0, 'Only the right answer leads on')
      miss = false
    }
    await solve(tools, item, screen, words)
    await item.locator('.good').waitFor()
    await widthCheck()
    await press(button(item, words.next))
    if (misses && index === 1) {
      // A closed or reloaded page goes on where the learner stopped.
      await page.reload()
      await items.nth(2).waitFor()
      assert.equal(await items.count(), 3)
    }
  }
  await press(button(page.locator('.play'), words.alone))
  assert.equal(await items.first().isVisible(), false, 'The steps are hidden during the problem')
  const problem = page.locator('.problem')
  if (misses && lesson.answers) {
    await problem.getByRole('textbox').fill('something else')
    await press(button(problem, words.check))
    // The first line of the solution helps, and the answer stays hidden.
    await problem.locator('.feedback').getByText(words.first).waitFor()
    assert.equal(await button(problem, words.save).count(), 0)
  }
  await solve(tools, problem, lesson, words)
  await problem.locator('.reasoning').waitFor()
  await widthCheck()
  await press(button(problem, words.save))
  // The last lesson of a topic says a little more.
  await page.locator('.play .end .eyebrow').getByText(words.can).waitFor()
  await page.locator('.play .end h1').getByText(able(lesson), { exact: true }).waitFor()
}

/**
 * Answer the question of a round. It belongs to one of these lessons, and the function returns this lesson. With `reload` the
 * phone drops the page before the learner goes on.
 */
export async function recall(
  tools,
  lessons,
  { miss = false, reload = false, words = english } = {},
) {
  const { page, press, widthCheck } = tools
  const area = page.locator('.round .body')
  const card = ([front, back, wrong]) => ({
    task: front,
    ...(wrong ? { choices: [back, ...wrong].map((choice) => [choice]) } : { answers: [back] }),
  })
  const { lesson, ...question } = await questionOn(
    area,
    lessons.flatMap((lesson) =>
      [...lesson.reviews, ...lesson.cards.map(card)].map((entry) => ({ ...entry, lesson })),
    ),
  )
  await widthCheck()
  if (miss) {
    await press(area.getByRole('button', { name: words.unknown, exact: true }))
    await area.getByText(plain(lesson.title), { exact: true }).waitFor()
  } else await solve(tools, area, question, words)
  const next = area.getByRole('button', { name: words.next, exact: true })
  await next.waitFor()
  await widthCheck()
  await (reload ? page.reload() : press(next))
  return lesson
}
