import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { strict as assert } from 'node:assert'
import { readFile } from 'node:fs/promises'

const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN || '/usr/bin/google-chrome',
})
const server = await preview({ preview: { host: '127.0.0.1', port: 4175, strictPort: true } })
const url = 'http://127.0.0.1:4175/'
const errors = []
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
async function openTab(page, name) {
  const tab = page
    .getByRole('navigation', { name: 'Primary navigation' })
    .getByRole('link', { name, exact: true })
  await tab.click()
  const route = name === 'How it works' ? 'method' : name.toLowerCase()
  await page.waitForURL(`**/#/${route}`)
  assert.equal(await tab.getAttribute('aria-current'), 'page')
  await checkWidth(page)
}
async function checkMethodTab(page) {
  const before = await page.evaluate(() => JSON.stringify(localStorage))
  await openTab(page, 'How it works')
  await page
    .getByRole('heading', { level: 1, name: 'How this learning app works', exact: true })
    .waitFor()
  const principles = page.getByRole('region', { name: 'What helps an idea stick?' })
  await principles.waitFor()
  assert.deepEqual(await principles.locator('dt').allTextContents(), [
    'Retrieval practice',
    'Spaced repetition',
    'Cognitive load',
    'Prior knowledge',
    'Mastery learning',
    'Interleaving',
  ])
  await checkWidth(page)
  await page.getByRole('button', { name: 'The same', exact: true }).tap()
  await page.getByText('4% less').waitFor()
  await page
    .getByRole('navigation', { name: 'In this guide' })
    .getByRole('button', { name: /Flashcards/ })
    .tap()
  await page.getByRole('button', { name: 'Reveal answer', exact: true }).tap()
  for (const rating of ['Again', 'Hard', 'Good', 'Easy']) {
    await page.getByRole('button', { name: new RegExp(`^${rating}\\b`) }).waitFor()
  }
  await checkWidth(page)
  await page.getByRole('button', { name: /^Good\b/ }).tap()
  await page.getByText(/Next review in/).waitFor()
  await page.getByRole('button', { name: 'Reset demo' }).tap()
  await page.getByRole('button', { name: 'Reveal answer', exact: true }).waitFor()
  const guide = page.getByRole('navigation', { name: 'In this guide' })
  await guide.getByRole('button', { name: /FAQ/ }).tap()
  const faq = page.getByRole('region', { name: 'What makes this approach different?' })
  assert(await faq.getByRole('heading').evaluate((heading) => document.activeElement === heading))
  for (const question of await faq.locator('summary').all()) {
    await question.tap()
    await checkWidth(page)
  }
  await faq.getByText(/still needs testing/).waitFor()
  await faq.getByText(/exam readiness/).waitFor()
  await page.getByRole('button', { name: /Back to top/ }).tap()
  await checkWidth(page)
  assert.equal(await page.evaluate(() => JSON.stringify(localStorage)), before)
}
async function checkBackupTab(page) {
  const nav = page.getByRole('navigation', { name: 'Primary navigation' })
  assert.deepEqual(
    await nav
      .getByRole('link')
      .allTextContents()
      .then((items) => items.map((s) => s.trim())),
    ['Learn', 'Courses', 'Graph', 'How it works', 'Backup'],
  )
  assert.equal(await page.getByRole('button', { name: /local.*backup/i }).count(), 0)
  await openTab(page, 'Backup')
  await page.getByRole('heading', { name: 'Backup & transfer' }).waitFor()
  assert.equal(await page.getByRole('dialog').count(), 0)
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
async function checkPlan(page, ratings, answers = 0) {
  await page.getByRole('link', { name: 'Start Learning Session' }).waitFor()
  assert.equal(await page.getByRole('region', { name: 'Available courses' }).count(), 0)
  assert.equal(await page.getByRole('button', { name: /^Set goal/ }).count(), 0)
  const days = page.getByRole('group', { name: 'Choose a day for details' }).getByRole('button')
  assert.equal(await days.count(), 7)
  assert.match(
    await days.last().getAttribute('aria-label'),
    new RegExp(`, ${ratings} card ratings?, ${answers} answers?$`),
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
  const curriculum = JSON.parse(await readFile('src/content/curriculum.json', 'utf8'))
  if (id === 'program') {
    await page.getByText('Run ON').first().waitFor()
    await page.getByRole('button', { name: /^Run ON/ }).click()
    await page.getByRole('button', { name: /^Run OFF/ }).click()
    await page.getByRole('button', { name: /^Run ON/ }).click()
    await page.getByRole('radio', { name: 'The program', exact: true }).check()
    await page.getByRole('button', { name: 'Check answer', exact: true }).click()
    await page.getByRole('link', { name: /Continue the lesson/ }).click()
  }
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
  await openTab(page, 'Learn')
  await page.getByRole('heading', { name: 'What might be alive?' }).waitFor()
  await page.getByRole('link', { name: 'Start Learning Session' }).tap()
  await page.getByText(/A toy duck moves across a pond/).waitFor()
  await finishLesson(page, 'life-living')
  for (const prompt of [
    'What do we call a single living thing?',
    'What do we call a living thing building more of itself and getting bigger?',
    'What is evidence for an idea?',
    'What can a seed do after a long time without visible movement?',
  ]) {
    await page.getByText(prompt, { exact: true }).waitFor()
    await checkWidth(page)
    await page.getByRole('button', { name: 'Reveal answer' }).tap()
    await page.getByRole('button', { name: /^Easy/ }).tap()
  }
  await page.getByRole('heading', { name: 'Session complete' }).waitFor()
  await checkWidth(page)
  await page.close()
}
async function checkSelectionSwitch() {
  const page = await device(320)
  const progress = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem('osblp.learning.progress.v1')))
  const curriculum = JSON.parse(await readFile('src/content/curriculum.json', 'utf8'))
  const field = curriculum.tracks.find((t) => t.id === 'field-physics')
  await page.goto(url + '#/learn')
  await page.getByText('All study programs selected').waitFor()
  const defaultPrograms = curriculum.tracks.filter((track) => track.tags.includes('first-semester'))
  assert.equal(
    await page.locator('.course-pill[data-selection-kind=program]').count(),
    defaultPrograms.length,
  )
  assert.equal(await page.locator('.course-pill svg').count(), defaultPrograms.length)
  await checkWidth(page)
  const defaultArt = await page.locator('[data-selection-id=field-physics] svg').innerHTML()
  await page.getByRole('link', { name: 'Start Learning Session' }).tap()
  await page.getByText('Run ON').first().waitFor()
  assert.equal((await progress()).dailyLesson.key, 'lesson:program')
  await openTab(page, 'Courses')
  await page.getByRole('link', { name: 'Physics', exact: true }).tap()
  assert.equal(await page.locator('[data-field=field-physics] svg').innerHTML(), defaultArt)
  const physics = page.locator('[data-program=physics-1]')
  await physics.locator('.toggle').tap()
  await physics.getByRole('link', { name: 'Start learning' }).tap()
  await page.waitForURL(/#\/learn\//)
  const replacement = (await progress()).dailyLesson.key
  assert.notEqual(replacement, 'lesson:program')
  assert.equal(await page.getByText('You’re caught up').count(), 0)
  await checkWidth(page)
  await page.reload()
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
  await openTab(page, 'Learn')
  await page.getByRole('region', { name: 'Selected programs' }).waitFor()
  assert.equal(await page.locator('.course-pill').count(), 1)
  assert.equal(await page.locator('.course-pill[data-selection-id=field-physics] svg').count(), 1)
  await checkWidth(page)
  await page.getByRole('link', { name: 'Start Learning Session' }).tap()
  await page.waitForURL(/#\/learn\//)
  assert.equal((await progress()).dailyLesson.key, replacement)
  assert.equal(await page.getByText('You’re caught up').count(), 0)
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
  await page.goto(url + '#/courses/module/cs-pipelines?session=active')
  await page.waitForURL('**/#/courses/module/cs-pipelines')
  await page.locator('.views').waitFor()
  await page.close()
}
async function checkDailyGoal() {
  const page = await device(320)
  await page.goto(url + '#/courses?field=field-ee')
  await page.locator('[data-program=ee-two-port] .toggle').tap()
  await openTab(page, 'Learn')
  const goal = page.getByRole('combobox', { name: 'Daily goal' })
  assert.equal(await goal.inputValue(), '1')
  await goal.selectOption('2')
  await page.reload()
  await page.getByText('0 of 2 lessons done today').waitFor()
  await checkWidth(page)
  await page.getByRole('link', { name: 'Start Learning Session' }).tap()
  for (const id of ['node-balance', 'floating-source']) {
    await page.waitForURL('**/#/courses/module/ee-two-port?session=active')
    await page.getByRole('button', { name: 'Try the problem' }).tap()
    assert.equal(await page.locator('.flashcard').count(), 0)
    await page.locator('.exercise').getByRole('textbox').fill('6')
    await page.getByRole('button', { name: 'Check', exact: true }).tap()
    await page.getByRole('button', { name: 'Save & continue' }).tap()
    for (let i = 0; i < 2; i++) {
      await page.getByRole('button', { name: 'Reveal answer' }).tap()
      await page.getByRole('button', { name: /^Easy/ }).tap()
      if (id === 'floating-source' && i === 0) await page.reload()
    }
    assert.deepEqual(
      Object.keys(JSON.parse(await cards(page))).filter((k) =>
        k.startsWith('unit:ee-two-port:' + id + ':'),
      ),
      ['unit:ee-two-port:' + id + ':1', 'unit:ee-two-port:' + id + ':2'],
    )
  }
  await page.getByText(/Daily goal reached/).waitFor()
  await page.getByRole('link', { name: 'Done', exact: true }).tap()
  await page.getByText('2 of 2 lessons done today').waitFor()
  await goal.selectOption('0')
  await page.reload()
  await page.getByText('New lessons paused').waitFor()
  await checkWidth(page)
  await goal.selectOption('3')
  await page.getByText('2 of 3 lessons done today').waitFor()
  await page.getByRole('link', { name: 'Start Learning Session' }).tap()
  await page.getByRole('button', { name: 'Try the problem' }).waitFor()
  const day = await page.evaluate(
    () => JSON.parse(localStorage.getItem('osblp.learning.progress.v1')).dailyLesson,
  )
  assert.equal(day.key, 'unit:ee-two-port:mesh')
  assert.equal(day.completedBefore, 2)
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
  await openTab(page, 'Learn')
  await page.getByRole('link', { name: 'Start Learning Session' }).tap()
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
  for (let i = 0; i < 2; i++) {
    await page.getByRole('button', { name: 'Reveal answer' }).tap()
    await page.getByRole('button', { name: /^Easy/ }).tap()
    if (i === 0) await page.reload()
  }
  await page.getByRole('heading', { name: 'Session complete' }).waitFor()
  assert.deepEqual(Object.keys(JSON.parse(await cards(page))), [
    'unit:ee-two-port:node-balance:1',
    'unit:ee-two-port:node-balance:2',
  ])
  await page.reload()
  await page.getByRole('heading', { name: 'You’re caught up' }).waitFor()
  // Bring just this problem due while keeping the real FSRS memory and current lesson.
  await page.evaluate(() => {
    const key = 'osblp.learning.progress.v1'
    const state = JSON.parse(localStorage.getItem(key))
    state.unitReviews['ee-two-port:node-balance'].dueAt = Date.now() - 1
    localStorage.setItem(key, JSON.stringify(state))
  })
  await page.reload()
  await page.getByRole('heading', { name: 'Solve from memory' }).waitFor()
  await page.getByText(/A linear DC network connects/).waitFor()
  assert.equal(
    await page.locator('.explanation,.reasoning,.cards,.walkthrough,.insight').count(),
    0,
  )
  await input.fill('99')
  await check.tap()
  // The first try decides about the next date. The learner then sees the way or repairs the answer.
  await page.getByText('Not yet. Look at the question again and try once more.').waitFor()
  assert.equal(await page.locator('.reasoning').count(), 0)
  const schedule = () =>
    page.evaluate(() =>
      JSON.stringify(JSON.parse(localStorage.getItem('osblp.learning.progress.v1')).unitReviews),
    )
  const missed = await schedule()
  assert.equal(JSON.parse(missed)['ee-two-port:node-balance'].streak, 0)
  await page.getByRole('button', { name: 'Show me how' }).tap()
  await page.getByRole('heading', { name: 'The way to the answer' }).waitFor()
  // The later problem is another one than the problem of the lesson.
  assert.equal(await input.inputValue(), '2.5')
  assert.equal(await schedule(), missed, 'Help after the first try must not change the date again')
  await checkWidth(page)
  await page.getByRole('button', { name: 'Continue', exact: true }).tap()
  await page.getByRole('heading', { name: 'Session complete' }).waitFor()
  await page.close()
}
async function checkNarrowScreen() {
  const page = await device(320)
  await page.goto(url)
  await checkMethodTab(page)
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
  assert.equal(await whole.evaluate((element) => element.scrollTop), 0)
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
const cards = (page) => page.evaluate(() => localStorage.getItem('osblp.flashcards.schedule.v1'))
try {
  await checkMathLayout()
  await checkReader()
  await checkSchoolStart()
  await checkSelectionSwitch()
  await checkFullPath()
  await checkModule()
  await checkDailyGoal()
  await checkNarrowScreen()
  const phone = await device(390)
  await phone.goto(url)
  await checkPlan(phone, 0)
  await openTab(phone, 'Courses')
  await phone.getByRole('button', { name: 'Add course, Engineering Mathematics' }).click()
  await phone.getByRole('link', { name: 'Start learning', exact: true }).waitFor()
  await openTab(phone, 'Graph')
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
  await openTab(phone, 'Learn')
  // Engineering Mathematics starts with the number skills its first equation needs.
  await phone.getByRole('heading', { name: 'Counting and comparing' }).waitFor()
  await checkPlan(phone, 0)
  await openTab(phone, 'Courses')
  await phone
    .getByRole('button', { name: 'Remove course, Engineering Mathematics', pressed: true })
    .waitFor()
  await phone.getByRole('button', { name: 'Clear selection' }).click()
  await openTab(phone, 'Learn')
  await phone.getByText('Start Learning Session').click()
  await finishLesson(phone, 'program')
  for (let i = 0; i < 4; i++) {
    await phone.getByText('Reveal answer').click()
    await phone.getByText('Good', { exact: true }).click()
  }
  await phone.getByRole('heading', { name: 'Session complete' }).waitFor()
  await openTab(phone, 'Learn')
  await checkPlan(phone, 4, 2)
  await phone.getByRole('button', { name: 'Previous seven days' }).click()
  await checkPlan(phone, 0)
  await phone.getByRole('button', { name: 'Next seven days' }).click()
  await checkPlan(phone, 4, 2)
  await checkBackupTab(phone)
  const downloading = phone.waitForEvent('download')
  await phone.getByText('Download backup file').click()
  const file = await readFile(await (await downloading).path())
  await phone.getByText('Create link & QR code').click()
  await phone.getByRole('img', { name: 'Scan to open your progress on another device' }).waitFor()
  await checkWidth(phone)
  const link = await phone.getByLabel('Transfer link').inputValue()
  assert(link.startsWith(url + '#transfer='))
  assert(await cards(phone))
  for (const method of ['file', 'link']) {
    const receiver = await device(method === 'file' ? 320 : 1280)
    await receiver.goto(method === 'link' ? link : url)
    if (method === 'file') {
      await checkBackupTab(receiver)
      const upload = (buffer) =>
        receiver
          .locator('input[type=file]')
          .setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer })
      await upload(Buffer.from('{}'))
      await receiver.getByText(/Invalid or oversized/).waitFor()
      await upload(file)
      await receiver.getByRole('button', { name: 'Cancel' }).tap()
      assert.equal(await cards(receiver), null)
      await upload(file)
    }
    await receiver.getByText('Restore progress?').waitFor()
    assert.equal(new URL(receiver.url()).hash, '#/backup')
    assert.equal(await receiver.getByRole('dialog').count(), 0)
    assert.equal(await cards(receiver), null)
    await checkWidth(receiver)
    await Promise.all([
      receiver.waitForEvent('load'),
      receiver.getByText('Replace local progress').click(),
    ])
    assert.deepEqual(JSON.parse(await cards(receiver)), JSON.parse(await cards(phone)))
    await checkPlan(receiver, 4, 2)
    assert.equal(new URL(receiver.url()).hash, '#/learn')
    await receiver.getByText('Start Learning Session').click()
    await receiver.getByRole('heading', { name: 'You’re caught up' }).waitFor()
  }
  const invalid = await device(320)
  await invalid.goto(url + '#transfer=invalid!')
  await invalid.getByRole('status').filter({ hasText: 'Invalid transfer link' }).waitFor()
  assert.equal(new URL(invalid.url()).hash, '#/backup')
  await openTab(invalid, 'Learn')
  await checkBackupTab(invalid)
  assert.equal(await invalid.getByText(/Invalid transfer link/).count(), 0)
  await invalid.close()
  assert.deepEqual(errors, [])
  console.log(
    'Navigation, How it works card demo, university module self-check, multiple courses across fields, final problems, mobile graph, seven-day activity, mobile backup, file and link restores and personal lesson goals with every new card and closed-book problem reviews passed.',
  )
} finally {
  await browser.close()
  await server.close()
}
