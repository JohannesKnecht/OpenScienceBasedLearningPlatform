import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { strict as assert } from 'node:assert'
import { readFile } from 'node:fs/promises'
import { curriculum, program, reply, smallCS } from './questions.mjs'
import { english, learn, lessonsOf, plain, questionOn, solve } from './small-lessons.mjs'

const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN || '/usr/bin/google-chrome',
})
const server = await preview({ preview: { host: '127.0.0.1', port: 4175, strictPort: true } })
const url = 'http://127.0.0.1:4175/'
const errors = []
const first = smallCS ? lessonsOf('computer-science')[0] : program
const lessonPath = smallCS ? `${first.row}/${first.id}` : first.id
const key = 'computer-science:' + lessonPath
const toolsOf = (page) => ({
  page,
  press: (target) => target.tap(),
  widthCheck: () => checkWidth(page),
})
/** Work through the first lesson of all. */
async function learnFirst(page) {
  if (smallCS) return learn(toolsOf(page), first)
  await finishLesson(page, 'program')
  await page.getByRole('heading', { name: 'Done!' }).waitFor()
}
const start = (page) => page.getByRole('button', { name: 'Start', exact: true })
const learned = (page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('osblp.learning.progress.v1')))
async function device(width) {
  const page = await browser.newPage({
    viewport: { width, height: 800 },
    hasTouch: true,
    isMobile: true,
  })
  page.setDefaultTimeout(7000)
  page.on('pageerror', (error) => errors.push(error.message))
  return page
}
async function checkWidth(page) {
  const width = page.viewportSize().width
  const content = await page.evaluate(() => document.documentElement.scrollWidth)
  assert(
    content <= width,
    `${page.url().split('#')[0]} is ${content}px wide on a ${width}px screen`,
  )
}
const paths = { Today: 'learn', Courses: 'courses', 'What I can do': 'can' }
const tabs = (page) => page.getByRole('navigation', { name: 'Primary navigation' })
/** Before the first lesson there are no tabs. The start page leads to the courses, and every other page leads back. */
async function openTab(page, name) {
  await page.locator('.workspace-topbar').waitFor()
  if (await tabs(page).count()) {
    const tab = tabs(page).getByRole('link', { name, exact: true })
    await tab.click()
    await page.waitForURL(`**/#/${paths[name]}`)
    assert.equal(await tab.getAttribute('aria-current'), 'page')
  } else {
    if (!page.url().endsWith('#/learn'))
      await page.getByRole('link', { name: '← Start page' }).click()
    await page.waitForURL('**/#/learn')
    if (name === 'Courses') await page.getByRole('link', { name: 'Choose a course' }).click()
    await page.waitForURL(`**/#/${paths[name]}`)
  }
  await checkWidth(page)
}
/** The pages about the app stand in the menu. */
async function openPage(page, name, path) {
  await page.getByRole('button', { name: 'Menu', exact: true }).tap()
  const link = page.getByRole('link', { name, exact: true })
  await link.waitFor()
  await checkWidth(page)
  await link.tap()
  await page.waitForURL(`**/#/${path}`)
  await link.waitFor({ state: 'hidden' })
  await checkWidth(page)
}
async function checkMethodPage(page) {
  const before = await page.evaluate(() => JSON.stringify(localStorage))
  await openPage(page, 'Why the app works this way', 'method')
  await page
    .getByRole('heading', { level: 1, name: 'Why the app works this way', exact: true })
    .waitFor()
  const wait = page.locator('.demo').getByRole('status')
  await wait.getByText('The next question comes one day later.').waitFor()
  // The demo uses the rule of the app. Each right answer doubles the wait, and a miss starts over.
  for (const days of [2, 4, 8]) {
    await page.getByRole('button', { name: 'I know it' }).tap()
    await wait.getByText(`The next question comes ${days} days later.`).waitFor()
  }
  await page.getByRole('button', { name: 'I have forgotten it' }).tap()
  await wait.getByText('The next question comes one day later.').waitFor()
  await checkWidth(page)
  await page.getByRole('button', { name: 'I have forgotten it' }).tap()
  await wait.getByText('You go through the lesson once more.').waitFor()
  await page.getByRole('button', { name: 'I know it' }).tap()
  await page.getByRole('button', { name: 'Start again' }).tap()
  assert.equal(await page.locator('.demo li').count(), 1)
  await page.getByText('No study has tested this whole app yet.').waitFor()
  await checkWidth(page)
  assert.equal(await page.evaluate(() => JSON.stringify(localStorage)), before)
}
async function checkTabs(page) {
  const nav = tabs(page)
  assert.deepEqual(
    (await nav.getByRole('link').allInnerTexts()).map((name) => name.trim()),
    Object.keys(paths),
  )
  const visible = await nav.evaluate(async (element) => {
    await document.fonts.ready
    const links = Array.from(element.querySelectorAll('a'))
    return links.every((link) => {
      const { left, right, top, bottom } = link.getBoundingClientRect()
      return (
        left >= 0 &&
        right <= innerWidth &&
        top >= 0 &&
        bottom <= innerHeight &&
        link.contains(document.elementFromPoint((left + right) / 2, (top + bottom) / 2))
      )
    })
  })
  assert(visible, 'All tabs must be inside the viewport and tappable')
}
async function checkBackupPage(page) {
  await openPage(page, 'Save my progress', 'backup')
  await page.getByRole('heading', { level: 1, name: 'Your progress' }).waitFor()
  assert.equal(await page.getByRole('dialog').count(), 0)
}
/** After the first lesson the learner tries it again. The last line of a long list keeps its place. */
async function checkList(page) {
  await page.setViewportSize({ width: 360, height: 640 })
  await openTab(page, 'What I can do')
  await checkTabs(page)
  await page.getByText('1 lesson learned').waitFor()
  await page.getByText('1 day with learning').waitFor()
  const before = (await learned(page)).ideas
  if (smallCS) await page.locator('.can li').getByRole('link').tap()
  else await page.getByRole('link', { name: /^What is a program\?/ }).tap()
  await page.waitForURL(`**/#/again/computer-science/${lessonPath}`)
  assert.equal(await tabs(page).count(), 0)
  // An answer cannot change the date of a lesson of today.
  const area = page.locator('.again .body')
  if (smallCS) await solve(toolsOf(page), area, await questionOn(area, first.reviews), english)
  else await reply(page, toolsOf(page).press, curriculum, false)
  await page.getByRole('button', { name: 'Another question', exact: true }).waitFor()
  await checkWidth(page)
  await page.getByRole('link', { name: 'Close' }).tap()
  await page.waitForURL('**/#/can')
  assert.deepEqual((await learned(page)).ideas, before)
  await page.setViewportSize({ width: 390, height: 800 })
}
/** A phone held sideways is low. All tabs fit into the bar at the top there, and the map gets most of the room. */
async function checkSideways(page) {
  await page.setViewportSize({ width: 640, height: 360 })
  await openTab(page, 'What I can do')
  await checkTabs(page)
  await openPage(page, 'How topics connect', 'graph')
  const map = page.getByRole('group', { name: 'Complete knowledge graph' })
  await map.waitFor()
  await checkTabs(page)
  const { y, height } = await map.boundingBox()
  assert(height > 150 && y + height <= 360, `The map has only ${height}px at ${y}px`)
  await page.setViewportSize({ width: 390, height: 800 })
}
/** Somebody who has learned for months has a long list. A step back leads to the same line. */
async function checkLongList() {
  const { degreeModules } = curriculum
  const { id, units } = degreeModules.find((row) => row.id === 'cs-algorithms')
  const keys = units.slice(0, 50).map((unit) => id + ':' + unit.id)
  const page = await device(360)
  await page.goto(url)
  await start(page).waitFor()
  await page.evaluate((keys) => {
    const last = Date.now() - 86_400_000
    const idea = { gap: 30, due: last + 30 * 86_400_000, last, asked: 1 }
    const progress = {
      skillProgress: {},
      assessmentProgress: {},
      days: { '2026-01-01': 100 },
      solvedUnits: keys,
      ideas: Object.fromEntries(keys.map((key) => [key, idea])),
    }
    localStorage.setItem('osblp.learning.progress.v1', JSON.stringify(progress))
  }, keys)
  await page.goto(url + '#/can')
  await page.reload()
  await page.getByText('50 lessons learned').waitFor()
  await page.getByText('100 days with learning').waitFor()
  // The sentences come with the texts of the course.
  const lines = page.locator('.can li')
  await lines.nth(19).waitFor()
  assert.equal(await lines.count(), 20)
  await page.getByRole('button', { name: 'Show more' }).tap()
  await lines.nth(39).waitFor()
  assert.equal(await lines.count(), 40)
  await checkWidth(page)
  const line = lines.nth(33).getByRole('link')
  await line.scrollIntoViewIfNeeded()
  const place = () => line.evaluate((link) => Math.round(link.getBoundingClientRect().top))
  const before = await place()
  for (const way of ['Close', 'back']) {
    await line.tap()
    await page.waitForURL('**/#/again/cs-algorithms/**')
    await page.locator('.again .body').waitFor()
    if (way === 'back') await page.goBack()
    else await page.getByRole('link', { name: way }).tap()
    await page.waitForURL('**/#/can')
    await line.waitFor()
    await page.waitForFunction(() => scrollY > 100)
    assert.equal(await place(), before)
  }
  await page.close()
}
/** The first page asks for one thing. */
async function checkStart(page) {
  await start(page).waitFor()
  assert.deepEqual(
    (await page.locator('main').locator('a, button').allInnerTexts()).map((text) => text.trim()),
    ['Start', 'Choose a course', 'I know some of this', 'I was here before', 'View calendar'],
  )
  await checkWidth(page)
}
async function checkDialogWidth(dialog) {
  // Modal overflow is independent of the page's scroll width.
  const fits = await dialog.evaluate((el) => {
    const box = el.getBoundingClientRect()
    return box.left >= 0 && box.right <= innerWidth && el.scrollWidth <= el.clientWidth
  })
  assert(fits, 'The dialog must fit the screen without horizontal scrolling')
}
async function checkGraphTargets(scope) {
  const map = scope.getByRole('group', { name: 'Complete knowledge graph' })
  const issue = await map.evaluate(async (el) => {
    await document.fonts.ready
    const bounds = el.querySelector('.map-stage').getBoundingClientRect()
    const targets = Array.from(el.querySelectorAll('button'), (button) => ({
      name: button.getAttribute('aria-label'),
      cropped: [...button.querySelectorAll('.compact-name')].some(
        (text) => text.scrollHeight > text.clientHeight + 1,
      ),
      box: button.getBoundingClientRect(),
    })).sort((a, b) => a.box.top - b.box.top)
    if (!targets.length) return 'Empty graph'
    for (const [i, { name, box, cropped }] of targets.entries()) {
      if (cropped) return `Clipped label: ${name}`
      if (box.left < bounds.left || box.right > bounds.right) return `Clipped lesson: ${name}`
      for (let j = i + 1; j < targets.length && targets[j].box.top < box.bottom; j++) {
        const other = targets[j]
        if (other.box.left < box.right && box.left < other.box.right)
          return `Overlapping lessons: ${name} and ${other.name}`
      }
    }
    return null
  })
  assert.equal(issue, null)
}
async function checkMathLayout() {
  const page = await device(320)
  await page.goto(url + '#/courses?field=field-math')
  await page.getByRole('button', { name: 'Final problem in Calculus I', exact: true }).tap()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: /Show solution for part 4/ }).tap()
  await dialog.locator('.katex-display .katex-mathml math').first().waitFor({ state: 'attached' })
  const stats = await dialog.evaluate(async (el) => {
    await document.fonts.ready
    const formulas = Array.from(el.querySelectorAll('.study-equation'))
    return {
      blocks: el.querySelectorAll('.katex-display').length,
      literal: el.textContent.includes('$'),
      overflow: formulas.some((eq) => eq.scrollWidth > eq.clientWidth + 1),
    }
  })
  assert(stats.blocks >= 5, 'The integral and the final derivation must be typeset')
  assert.equal(stats.literal, false)
  assert.equal(stats.overflow, false)
  await checkDialogWidth(dialog)
  await page.close()
}
async function checkReader() {
  const page = await device(320)
  await page.goto(url + '#/courses')
  await page.getByRole('link', { name: 'Electrical Engineering I', exact: true }).tap()
  await page.getByRole('navigation', { name: 'Course contents' }).waitFor()
  const before = await page.evaluate(() => JSON.stringify(localStorage))
  const tabs = page.getByRole('navigation', { name: 'Course contents' })
  for (const label of ['Lessons', 'Exercises', 'Flashcards', 'Challenges']) {
    await tabs.getByRole('link', { name: new RegExp('^' + label) }).tap()
    if (label !== 'Challenges') {
      const topics = page.locator('.topic-title')
      await topics.last().tap()
      assert.equal(await topics.last().getAttribute('aria-expanded'), 'true')
    }
    if (label !== 'Lessons') await page.locator('.reader details summary').last().click()
    await checkWidth(page)
  }
  assert.equal(await page.evaluate(() => JSON.stringify(localStorage)), before)
  await page.goto(url + '#/graph?field=field-ee')
  const map = page.getByRole('region', { name: 'Course map' })
  await map.getByRole('button', { name: 'Linear Networks and Circuit Dynamics' }).tap()
  await map.getByRole('link', { name: 'Open course' }).tap()
  const search = page.getByRole('searchbox', { name: 'Search lessons' })
  await search.fill('no-matching-node-test')
  await page.getByText('No matches. Try a different term.').waitFor()
  await search.clear()
  await page.getByRole('button', { name: 'Expand all' }).tap()
  await page.locator('.chapter .explanation').last().waitFor()
  await checkWidth(page)
  await page.getByRole('button', { name: 'Collapse all' }).tap()
  assert.equal(await page.locator('.chapter .explanation').count(), 0)
  await page.getByRole('link', { name: /^Challenges/ }).tap()
  const reveal = page.getByRole('button', { name: 'Show worked solution' })
  await reveal.tap()
  await page.getByRole('heading', { name: 'Worked solution' }).waitFor()
  assert.equal(await page.evaluate(() => JSON.stringify(localStorage)), before)
  await page.close()
}
async function finishLesson(page, id) {
  assert.equal(await page.locator('.flashcard').count(), 0)
  await page.getByRole('link', { name: /Start practice/ }).click()
  const bank = curriculum.assessments.find((a) => a.id === id + '-check')
  for (let i = 0; i < bank.passRule.minCorrect; i++) {
    await page.getByRole('radio', { name: bank.items[i].correctAnswer, exact: true }).check()
    await page.getByRole('button', { name: 'Check answer', exact: true }).click()
    if (i + 1 < bank.passRule.minCorrect)
      await page.getByRole('button', { name: /Next question/ }).click()
  }
  await page.getByRole('button', { name: /Continue learning/ }).click()
}

async function checkSchoolStart() {
  const page = await device(320)
  await page.goto(url + '#/courses?field=field-school')
  const school = page.locator('[data-program=school-life]')
  await school.locator('.browse').tap()
  await page.waitForURL('**/#/courses/school-life?field=field-school')
  await page.goBack()
  await page.getByRole('link', { name: 'Biology', exact: true }).tap()
  await page.locator('[data-program=biology] .toggle').tap()
  await openTab(page, 'Today')
  await page.getByRole('heading', { name: 'What might be alive?' }).waitFor()
  await start(page).tap()
  await page.getByText(/A toy duck moves across a pond/).waitFor()
  await finishLesson(page, 'life-living')
  await page.getByRole('heading', { name: 'Done!' }).waitFor()
  await checkWidth(page)
  await page.close()
}
async function checkSelectionSwitch() {
  const page = await device(320)
  const progress = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem('osblp.learning.progress.v1')))
  const field = curriculum.tracks.find((t) => t.id === 'field-physics')
  const lesson = async () => (await progress()).round.steps.at(-1).key
  await page.goto(url + '#/learn')
  await start(page).tap()
  await page.getByRole('heading', { name: plain(first.title), exact: true }).waitFor()
  assert.equal(await lesson(), key)
  await page.getByRole('link', { name: 'Close' }).tap()
  await openTab(page, 'Courses')
  await page.getByRole('link', { name: 'Physics', exact: true }).tap()
  const physics = page.locator('[data-program=physics-1]')
  await physics.locator('.toggle').tap()
  await physics.getByRole('link', { name: 'Start learning' }).tap()
  await start(page).tap()
  await page.waitForURL(smallCS ? /#\/(learn|play)\/./ : /#\/learn\//)
  const replacement = await lesson()
  assert.notEqual(replacement, key)
  await checkWidth(page)
  await page.reload()
  await page.getByRole('link', { name: 'Close' }).tap()
  await openTab(page, 'Courses')
  await page.getByRole('link', { name: 'Physics', exact: true }).tap()
  const add = page.getByRole('button', { name: 'Add entire program' })
  await add.tap()
  const expectedModules = curriculum.degreeModules
    .filter((m) => m.fieldId === field.id)
    .map((m) => m.id)
    .sort()
  const state = await progress()
  assert.deepEqual([...state.selectedModules].sort(), expectedModules)
  assert.equal(state.targetLessonIds.length, new Set(state.targetLessonIds).size)
  for (const id of field.courseIds) {
    const course = curriculum.courses.find((c) => c.id === id)
    for (const moduleId of course.moduleIds) {
      const module = curriculum.modules.find((m) => m.id === moduleId)
      assert(module.lessonIds.every((lesson) => state.targetLessonIds.includes(lesson)))
    }
  }
  await page.getByRole('button', { name: 'Remove program courses' }).waitFor()
  await checkWidth(page)
  await page.reload()
  await page.getByRole('button', { name: 'Remove program courses' }).waitFor()
  await openTab(page, 'Today')
  await start(page).tap()
  await page.waitForURL(smallCS ? /#\/(learn|play)\/./ : /#\/learn\//)
  assert.equal(await lesson(), replacement)
  await page.close()
}
async function checkFullPath() {
  const page = await device(320)
  await page.goto(url + '#/courses/module/cs-pipelines')
  await page.locator('.preparation > summary').tap()
  await page.getByRole('button', { name: 'Add course with all prerequisites' }).tap()
  await page.getByText('Full path added to your study plan.').waitFor()
  await checkWidth(page)
  await page.reload()
  const state = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('osblp.learning.progress.v1')),
  )
  assert(state.selectedModules.includes('cs-number-systems'))
  assert(state.selectedModules.includes('cs-pipelines'))
  assert(state.targetLessonIds.includes('program'))
  // An old link into a round leads to the lesson that comes now.
  await page.goto(url + '#/courses/module/cs-pipelines?session=active')
  await page.waitForURL(
    smallCS ? `**/#/play/computer-science/${lessonPath}?session=active` : '**/#/learn/program',
  )
  await page.close()
}
async function checkRounds() {
  const page = await device(320)
  await page.goto(url + '#/courses?field=field-ee')
  await page.locator('[data-program=ee-two-port] .toggle').tap()
  await openTab(page, 'Today')
  await start(page).tap()
  for (const [n, id] of ['node-balance', 'floating-source'].entries()) {
    await page.waitForURL('**/#/courses/module/ee-two-port?session=active')
    await page.reload()
    await page.getByRole('button', { name: 'Try the problem' }).tap()
    await page.locator('.exercise').getByRole('textbox').fill('6')
    await page.getByRole('button', { name: 'Check', exact: true }).tap()
    await page.getByRole('button', { name: 'Save & continue' }).tap()
    await page.getByRole('heading', { name: 'Done!' }).waitFor()
    await checkWidth(page)
    const { ideas, round } = await learned(page)
    assert.equal(round.count, n + 1)
    assert.equal(ideas['ee-two-port:' + id].gap, 1)
    // The app suggests a second lesson and then a rest.
    const [first] = await page.locator('.round-end button').allInnerTexts()
    assert.equal(first, n ? 'Done for today' : 'One more lesson')
    await page.locator('.round-end button').first().tap()
  }
  await page.getByRole('heading', { name: 'See you tomorrow.' }).waitFor()
  await checkWidth(page)
  await page.close()
}
/** Somebody has learned on two devices. Afterwards both lessons count on this one. */
async function checkTwoDevices(link, theirs) {
  const page = await device(320)
  await page.goto(url + '#/courses?field=field-ee')
  await page.locator('[data-program=ee-two-port] .toggle').tap()
  await openTab(page, 'Today')
  await start(page).tap()
  await page.getByRole('button', { name: 'Try the problem' }).tap()
  await page.locator('.exercise').getByRole('textbox').fill('6')
  await page.getByRole('button', { name: 'Check', exact: true }).tap()
  await page.getByRole('button', { name: 'Save & continue' }).tap()
  await page.getByRole('heading', { name: 'Done!' }).waitFor()
  const before = await learned(page)
  // The app is open in this tab, so the link changes only the fragment of the address.
  await page.goto(link)
  await page.getByRole('heading', { name: 'Add this progress?' }).waitFor()
  await page.getByText('Lessons in the copy: 1').waitFor()
  await page.getByText('Lessons in this browser: 1').waitFor()
  await checkWidth(page)
  await page.getByRole('button', { name: 'Cancel' }).tap()
  await page.getByRole('button', { name: 'Open my file' }).waitFor()
  assert.deepEqual((await learned(page)).ideas, before.ideas)
  // Whoever has cancelled can still send their own progress.
  await page.getByRole('button', { name: 'Send myself a link' }).tap()
  const own = await page.getByLabel('Link with your progress').inputValue()
  assert(own.startsWith(url + '#transfer=') && own !== link)
  const both = { ...before.ideas, ...theirs.ideas }
  for (const round of [1, 2]) {
    await page.goto(link)
    await page.getByText(`Lessons in this browser: ${round}`).waitFor()
    await page.getByRole('button', { name: 'Add it' }).tap()
    await page.getByRole('heading', { name: 'Your progress is back.' }).waitFor()
    await page.getByText('Lessons learned: 2').waitFor()
    const { ideas, selectedModules } = await learned(page)
    assert.deepEqual(ideas, both)
    assert.deepEqual(selectedModules, before.selectedModules)
  }
  await page.close()
}
async function checkModule() {
  const page = await device(320)
  await page.goto(url + '#/courses?field=field-ee')
  await page.locator('[data-program=ee-two-port] .toggle').tap()
  await checkWidth(page)
  await page.reload()
  await page
    .getByRole('button', { name: 'Remove from plan, Linear Networks and Circuit Dynamics' })
    .waitFor()
  await openTab(page, 'Today')
  await start(page).tap()
  await page.waitForURL('**/#/courses/module/ee-two-port?session=active')
  const attempt = page.getByRole('button', { name: 'Try the problem' })
  await attempt.waitFor()
  const guide = page.locator('.walkthrough')
  await page.getByRole('heading', { name: 'The idea' }).waitFor()
  await page.getByRole('heading', { name: 'How to think about it' }).waitFor()
  await guide.getByRole('heading', { name: 'Worked example' }).waitFor()
  assert.equal(await guide.locator('.reason').count(), 0)
  await guide.getByRole('button', { name: /Show first step/ }).tap()
  assert.equal(await guide.locator('.reason').count(), 1)
  while (await guide.getByRole('button', { name: /Next step/ }).count()) {
    await guide.getByRole('button', { name: /Next step/ }).tap()
  }
  assert((await guide.locator('.reason').count()) >= 2)
  await guide.getByRole('heading', { name: 'Check the result' }).waitFor()
  await checkWidth(page)
  assert.equal(await page.locator('.exercise').count(), 0)
  await attempt.tap()
  assert.equal(await page.locator('.explanation').count(), 0)
  const input = page.locator('.exercise').getByRole('textbox')
  const check = page.getByRole('button', { name: 'Check', exact: true })
  await input.fill('6')
  await check.tap()
  await checkWidth(page)
  await page.getByRole('button', { name: 'Save & continue' }).tap()
  await page.getByRole('button', { name: 'Done for today' }).tap()
  await page.getByRole('heading', { name: 'See you tomorrow.' }).waitFor()
  const idea = async () => (await learned(page)).ideas['ee-two-port:node-balance']
  const visit = async (days) => {
    await page.clock.setFixedTime(Date.now() + days * 86_400_000)
    await page.goto(url + '#/learn')
    await page.reload()
    await start(page).tap()
  }
  // Each date brings another question. A right answer doubles the wait, and nobody rates a problem.
  await visit(1)
  await page.getByText(/A linear DC network connects/).waitFor()
  await page.getByText('Last seen yesterday').waitFor()
  assert.equal(await page.locator('.explanation,.reasoning,.cards,.walkthrough').count(), 0)
  await input.fill('2.5')
  await check.tap()
  await checkWidth(page)
  assert.equal((await idea()).gap, 2)
  await page.getByRole('button', { name: 'Continue', exact: true }).tap()
  await page.waitForURL('**/#/courses/module/ee-two-port?session=active')
  await visit(3)
  const card = page.getByRole('region', { name: 'Current flashcard' })
  await card.getByRole('button', { name: 'Reveal answer' }).tap()
  await card.getByRole('heading', { name: 'Answer', exact: true }).waitFor()
  await checkWidth(page)
  await card.getByRole('button', { name: 'I knew it' }).tap()
  assert.equal((await idea()).gap, 4)
  // The second card of the lesson comes after four more days, then the problem again.
  await visit(7)
  await card.getByRole('button', { name: 'Reveal answer' }).tap()
  await card.getByRole('button', { name: 'I knew it' }).tap()
  assert.equal((await idea()).gap, 8)
  await visit(15)
  await page.getByText(/A linear DC network connects/).waitFor()
  await input.fill('99')
  await check.tap()
  // The first try decides about the next date. The learner then sees the way or repairs the answer.
  await page.getByText('Not yet. Look at the question again and try once more.').waitFor()
  assert.equal(await page.locator('.reasoning').count(), 0)
  const missed = await idea()
  assert.deepEqual([missed.gap, missed.misses, missed.lost], [2, 1, 1])
  await page.getByRole('button', { name: 'Show me how' }).tap()
  await page.getByRole('heading', { name: 'The way to the answer' }).waitFor()
  assert.equal(await input.inputValue(), '99')
  await page.locator('.exercise .answer').getByText('2.5').waitFor()
  assert.deepEqual(await idea(), missed, 'Help after the first try must not change the date again')
  await page.getByRole('link', { name: 'Look at it again' }).waitFor()
  await checkWidth(page)
  await page.getByRole('button', { name: 'Continue', exact: true }).tap()
  await page.waitForURL('**/#/courses/module/ee-two-port?session=active')
  await page.close()
}
async function checkNarrowScreen() {
  const page = await device(320)
  await page.goto(url)
  await checkMethodPage(page)
  await openTab(page, 'Courses')
  const semester = page.getByRole('region', { name: 'Study programs' })
  const biology = page.getByRole('article', { name: 'Introduction to Biology' })
  await biology.waitFor()
  await semester.getByRole('link', { name: 'Electrical Engineering', exact: true }).tap()
  await page.waitForURL('**/#/courses?field=field-ee')
  const course = page.getByRole('article', { name: 'Electrical Engineering I', exact: true })
  await course.waitFor()
  await biology.waitFor({ state: 'detached' })
  await course.getByRole('button', { name: 'Add course, Electrical Engineering I' }).tap()
  const plan = course.getByRole('button', { name: 'Remove course, Electrical Engineering I' })
  await plan.waitFor()
  await semester.getByRole('link', { name: 'Biology', exact: true }).tap()
  await biology.getByRole('button', { name: 'Add course, Introduction to Biology' }).tap()
  await page.reload()
  await biology.getByRole('button', { name: 'Remove course, Introduction to Biology' }).waitFor()
  await semester.getByRole('link', { name: 'Electrical Engineering', exact: true }).tap()
  await plan.waitFor()
  await page.reload()
  await plan.waitFor()
  await checkWidth(page)

  const finalProblem = course.getByRole('button', { name: /^Final problem in / })
  await finalProblem.tap()
  const exam = page.getByRole('dialog')
  const score = exam.getByLabel('Self-assessment')
  assert.equal(await score.innerText(), '0 / 4')
  assert.equal(await exam.getByRole('button', { name: /^Show solution for part/ }).count(), 4)
  assert.equal(await exam.getByRole('checkbox').count(), 0)
  for (const part of [1, 4]) {
    await exam.getByRole('button', { name: `Show solution for part ${part}` }).tap()
    await exam.getByRole('checkbox', { name: `My reasoning was correct for part ${part}` }).check()
  }
  assert.equal(await score.innerText(), '2 / 4')
  await checkDialogWidth(exam)
  await exam.getByRole('button', { name: 'Close', exact: true }).tap()
  await exam.waitFor({ state: 'hidden' })
  await finalProblem.tap()
  assert.equal(await score.innerText(), '0 / 4')
  assert.equal(await exam.getByRole('checkbox').count(), 0)
  await page.keyboard.press('Escape')
  await exam.waitFor({ state: 'hidden' })

  await course.getByRole('link', { name: /^Graph for / }).tap()
  await page.waitForURL('**/#/graph?course=electrical-engineering')
  await checkGraphTargets(page)
  const expand = page.getByRole('button', { name: 'Expand graph' })
  await expand.tap()
  const graph = page.getByRole('dialog', { name: 'Expanded knowledge graph' })
  await graph.getByRole('button', { name: 'Exit full screen' }).waitFor()
  await checkGraphTargets(graph)
  const strip = graph.getByRole('slider', { name: 'Scroll through the lesson map' })
  const whole = graph.getByRole('group', { name: 'Complete knowledge graph' })
  await strip.tap({ position: { x: 2, y: 1 } })
  if (smallCS)
    assert(await whole.evaluate((element) => element.scrollTop < element.scrollHeight / 20))
  else assert.equal(await whole.evaluate((element) => element.scrollTop), 0)
  await strip.press('End')
  assert(await whole.evaluate((element) => element.scrollTop > 0))
  await graph.getByRole('button', { name: 'Centre selected lesson' }).tap()
  const current = whole.getByRole('button', { name: /^Resistor conventions,/ })
  await current.focus()
  await current.press('ArrowDown')
  assert.equal(await current.evaluate((el) => document.activeElement === el), false)
  assert.equal(await current.getAttribute('aria-pressed'), 'true')
  await graph.getByRole('button', { name: 'Connections', exact: true }).tap()
  const map = page.getByRole('group', { name: 'Direct lesson connections' })
  await map.getByRole('button', { name: /^Potential difference,/ }).tap()
  await graph.getByRole('button', { name: 'Zoom in' }).tap()
  await checkDialogWidth(graph)
  await graph.getByRole('button', { name: 'Reset zoom' }).tap()
  await checkDialogWidth(graph)
  await page.keyboard.press('Escape')
  await graph.waitFor({ state: 'hidden' })
  await expand.waitFor()
  assert.equal(
    await page.getByRole('combobox', { name: 'Course focus' }).inputValue(),
    'electrical-engineering',
  )
  await map.getByRole('button', { name: /^Potential difference,/, pressed: true }).waitFor()
  const selected = new URL(page.url()).hash
  assert.match(selected, /lesson=em-/)
  await page.goBack()
  await map.getByRole('button', { name: /^Resistor conventions,/, pressed: true }).waitFor()
  await page.goForward()
  await map.getByRole('button', { name: /^Potential difference,/, pressed: true }).waitFor()
  assert.equal(new URL(page.url()).hash, selected)
  await checkWidth(page)
  await page.close()
}
try {
  await checkMathLayout()
  await checkReader()
  await checkSchoolStart()
  await checkSelectionSwitch()
  await checkFullPath()
  await checkModule()
  await checkRounds()
  await checkNarrowScreen()
  await checkLongList()
  const phone = await device(390)
  await phone.addInitScript(() => {
    navigator.share = async (data) => void (window.shared = data)
    navigator.storage.persist = async () => (window.asked = true)
  })
  await phone.goto(url)
  await checkStart(phone)
  await openTab(phone, 'Courses')
  await phone.getByRole('button', { name: 'Add course, Engineering Mathematics' }).click()
  await phone.getByRole('link', { name: 'Start learning', exact: true }).waitFor()
  await openPage(phone, 'How topics connect', 'graph')
  await phone.getByRole('heading', { name: 'Knowledge graph' }).waitFor()
  await phone.getByRole('combobox', { name: 'Course focus' }).selectOption('electrical-engineering')
  assert.equal(await phone.locator('.path-panel').count(), 0)
  await phone.getByRole('button', { name: /^Resistor conventions,/ }).tap()
  await phone.getByRole('heading', { name: 'Resistor conventions' }).waitFor()
  await phone.getByRole('button', { name: 'Close lesson details' }).tap()
  await phone.locator('.path-panel').waitFor({ state: 'detached' })
  await phone.getByRole('button', { name: 'Connections', exact: true }).click()
  const map = phone.getByRole('group', { name: 'Direct lesson connections' })
  await map.getByRole('button', { name: /^Potential difference,/ }).click()
  await phone.getByRole('button', { name: 'Path', exact: true }).click()
  const path = phone.getByRole('group', { name: 'Prerequisite path' })
  await path.getByRole('button', { name: /^Electric field,/ }).waitFor({ state: 'attached' })
  assert.equal(await path.getByRole('button', { name: /^Resistor conventions,/ }).count(), 0)
  await checkWidth(phone)
  await openTab(phone, 'Today')
  // The suggested lesson can change as the prerequisite courses grow.
  await phone.getByText('You need this for “Engineering Mathematics”.', { exact: true }).waitFor()
  await phone.locator('.start h1').waitFor()
  assert((await phone.locator('.start h1').innerText()).trim())
  await checkStart(phone)
  await openTab(phone, 'Courses')
  await phone
    .getByRole('button', { name: 'Remove course, Engineering Mathematics', pressed: true })
    .waitFor()
  await phone.getByRole('button', { name: 'Clear selection' }).click()
  await openTab(phone, 'Today')
  await start(phone).click()
  assert.equal(await phone.evaluate(() => window.asked), undefined)
  await learnFirst(phone)
  // Now there is something to lose, so the app asks the browser to keep it.
  assert(await phone.evaluate(() => window.asked))
  await phone.getByRole('button', { name: 'Done for today' }).click()
  await phone.getByRole('heading', { name: 'See you tomorrow.' }).waitFor()
  await checkList(phone)
  await checkSideways(phone)
  await checkBackupPage(phone)
  const downloading = phone.waitForEvent('download')
  await phone.getByRole('button', { name: 'Save a file' }).click()
  const file = await readFile(await (await downloading).path())
  await phone.getByRole('button', { name: 'Send myself a link' }).click()
  await phone.getByRole('img', { name: 'Scan to open your progress on another device' }).waitFor()
  await checkWidth(phone)
  const link = await phone.getByLabel('Link with your progress').inputValue()
  assert(link.startsWith(url + '#transfer='))
  assert.equal(await phone.evaluate(() => window.shared?.url), link)
  const mine = await learned(phone)
  assert.deepEqual(Object.keys(mine.ideas), [key])
  for (const method of ['file', 'link']) {
    const receiver = await device(method === 'file' ? 320 : 1280)
    await receiver.goto(method === 'link' ? link : url)
    if (method === 'file') {
      await receiver.getByRole('link', { name: 'I was here before' }).tap()
      const upload = (buffer) =>
        receiver
          .locator('input[type=file]')
          .setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer })
      await upload(Buffer.from('{}'))
      await receiver.getByText('This file does not hold progress of this app.').waitFor()
      assert.equal(await learned(receiver), null)
      await upload(file)
    }
    // An empty browser has nothing to lose, so nobody has to decide anything.
    await receiver.getByRole('heading', { name: 'Your progress is back.' }).waitFor()
    await receiver.getByText('Lessons learned: 1').waitFor()
    assert.equal(new URL(receiver.url()).hash, '#/backup')
    await checkWidth(receiver)
    const theirs = await learned(receiver)
    for (const key of ['ideas', 'round', 'days']) assert.deepEqual(theirs[key], mine[key])
    await receiver.getByRole('link', { name: 'Go on' }).click()
    await receiver.getByRole('heading', { name: 'See you tomorrow.' }).waitFor()
    await receiver.close()
  }
  await checkTwoDevices(link, mine)
  const invalid = await device(320)
  await invalid.goto(url + '#transfer=invalid!')
  await invalid.getByRole('status').filter({ hasText: 'This link is not complete.' }).waitFor()
  assert.equal(new URL(invalid.url()).hash, '#/backup')
  await openTab(invalid, 'Today')
  await checkBackupPage(invalid)
  assert.equal(await invalid.getByText('This link is not complete.').count(), 0)
  await invalid.close()
  assert.deepEqual(errors, [])
  console.log(
    'Navigation, the list of what the learner can do, How it works demo, university module self-check, multiple courses across fields, final problems, mobile graph, rounds with questions on later days, mobile backup, file and link restores and two devices with different lessons passed.',
  )
} finally {
  await browser.close()
  await server.close()
}
