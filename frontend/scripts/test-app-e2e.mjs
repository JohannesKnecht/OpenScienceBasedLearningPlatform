import { strict as assert } from 'node:assert'
import { after, before, test } from 'node:test'
import { chromium, webkit } from 'playwright-core'
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { gzipSync } from 'node:zlib'
import { preview } from 'vite'
import { curriculum, program, reply, smallCS } from './questions.mjs'
import {
  able,
  english,
  err,
  germanLessonsOf,
  german as germanWords,
  inGerman,
  learn,
  lessonsOf,
  oneOfEach,
  plain,
  problemsOf,
  questionOn,
  recall,
  solve,
} from './small-lessons.mjs'

// Exercise the real compiled public app from a new, isolated browser profile.
// Do not inject a learner state, mock the scheduler, or call Vue internals.
const engine = process.env.OSBLP_TEST_ENGINE === 'webkit' ? webkit : chromium
const base = '/OpenScienceBasedLearningPlatform/'
const live = process.env.OSBLP_LIVE_TEST === '1'
const url = live ? 'https://johannesknecht.github.io' + base : `http://127.0.0.1:4181${base}`
const revision = process.env.OSBLP_EXPECTED_REVISION
const previewCS = !live && process.env.OSBLP_COURSE_PREVIEW === 'computer-science'
if (previewCS)
  assert(smallCS, 'Install the small computer science lessons before testing the preview')
const opening = smallCS ? lessonsOf('computer-science') : [program]
const firstTopic = smallCS ? 'WHAT IS A PROGRAM?' : 'INTRODUCTION TO COMPUTER SCIENCE'
const readyLimit = 15000
if (live) assert.match(revision ?? '', /^[a-f0-9]{40}$/)
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const start = (page) => page.getByRole('button', { name: 'Start', exact: true })

async function openLearn(page, limit = readyLimit) {
  // Pages/CDN propagation can briefly serve the previous deployment. Never
  // count a successful journey through the previous release as a live pass.
  const deadline = Date.now() + (live ? 120000 : 0)
  do {
    const began = Date.now()
    const result = await page.goto(url + '#/learn', { waitUntil: 'domcontentloaded' })
    assert(result?.ok(), 'Learning page did not return a successful HTTP status')
    if (
      !live ||
      (await page
        .locator('meta[name="osblp-revision"]')
        .getAttribute('content', { timeout: 1000 })
        .catch(() => null)) === revision
    ) {
      await start(page).waitFor({ timeout: limit })
      const elapsed = Date.now() - began
      if (live) {
        console.log(`Live ${engine.name()} initial readiness: ${elapsed}ms (revision ${revision})`)
        assert(elapsed <= limit, `Live app exceeded ${limit}ms startup budget: ${elapsed}ms`)
      }
      return
    }
    await pause(5000)
  } while (Date.now() < deadline)
  throw new Error('Expected Pages revision was not served: ' + revision)
}
let browser, server
before(async () => {
  if (!live)
    server = await preview({ base, preview: { host: '127.0.0.1', port: 4181, strictPort: true } })
  browser = await engine.launch({
    executablePath:
      engine === chromium
        ? process.env.CHROME_BIN || (live ? engine.executablePath() : '/usr/bin/google-chrome')
        : undefined,
  })
})
after(async () => {
  await browser?.close()
  await server?.close()
})

async function journey(width, run, expected) {
  const mobile = width < 600
  const context = await browser.newContext({
    viewport: { width, height: 844 },
    isMobile: mobile,
    hasTouch: mobile,
    timezoneId: 'Europe/Berlin',
  })
  const page = await context.newPage()
  page.setDefaultTimeout(10000)
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('response', (response) => {
    if (
      response.status() >= 400 &&
      response.url().startsWith(url) &&
      !expected?.test(response.url())
    )
      errors.push(response.url())
  })
  // Keep the last pointer and scroll events. They show why a click missed its link.
  await page.addInitScript(() => {
    const trace = (window.lastEvents = [])
    window.reportedScroll = 0
    const note = (event) => {
      if (event.type === 'scroll' && event.target === document) window.reportedScroll = scrollY
      const link = document.querySelector('.workspace-nav a')?.getBoundingClientRect()
      const target = event.target.closest?.('a, button')?.innerText ?? event.target.nodeName
      const at = event.clientY === undefined ? '' : ` at ${event.clientX},${event.clientY}`
      trace.push(
        `${Math.round(event.timeStamp)}ms ${event.type} ${target}${at}, page scrolled to ${scrollY}, first link at ${link?.top}`,
      )
      if (trace.length > 12) trace.shift()
    }
    for (const type of ['mousedown', 'mouseup', 'click', 'scroll', 'resize'])
      addEventListener(type, note, { capture: true })
  })
  // WebKit moves the hit area of the fixed tabs only with the scroll event, which can come later
  // than the scroll. No human clicks that fast, so wait for the event and three still frames.
  const settled = () =>
    page.evaluate(
      () =>
        new Promise((resolve) => {
          let still = 0
          let frames = 0
          let last = scrollY
          const check = () => {
            still = scrollY === last && scrollY === window.reportedScroll ? still + 1 : 0
            last = scrollY
            if (still < 3 && ++frames < 180) requestAnimationFrame(check)
            else resolve()
          }
          requestAnimationFrame(check)
        }),
    )
  const press = async (control) => {
    if (mobile) await control.tap()
    else await control.click()
  }
  const follow = async (link, path) => {
    await settled()
    await press(link)
    try {
      await page.waitForURL(`**/#/${path}`)
    } catch (cause) {
      const events = await page.evaluate(() => window.lastEvents.join('\n'))
      const state = `The page ${path} did not open. URL: ${page.url()}. Browser errors: ${errors.join(', ') || 'none'}. Last events:\n${events}`
      throw new Error(state, { cause })
    }
  }
  const tabs = page.getByRole('navigation', { name: 'Primary navigation' })
  const paths = { Today: 'learn', Courses: 'courses', 'What I can do': 'can' }
  /** Before the first lesson there are no tabs. The start page leads to the courses, and every other page leads back. */
  const tab = async (name) => {
    await page.locator('.workspace-topbar').waitFor()
    if (await tabs.count())
      return follow(tabs.getByRole('link', { name, exact: true }), paths[name])
    if (!page.url().endsWith('#/learn'))
      await follow(page.getByRole('link', { name: '← Start page' }), 'learn')
    if (name === 'Courses')
      await follow(page.getByRole('link', { name: 'Choose a course' }), 'courses')
  }
  const widthCheck = async () => {
    assert(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'Page overflows viewport',
    )
  }
  try {
    await run({ page, press, tab, widthCheck })
    assert.deepEqual(errors, [], 'Browser errors')
  } finally {
    await context.close()
  }
}

if (live && engine === chromium) {
  test('Deployed app: cold mobile startup on constrained network', async () => {
    await journey(390, async ({ page }) => {
      const cdp = await page.context().newCDPSession(page)
      await cdp.send('Network.enable')
      await cdp.send('Network.emulateNetworkConditions', {
        offline: false,
        latency: 80,
        downloadThroughput: 5_000_000 / 8,
        uploadThroughput: 1_000_000 / 8,
        connectionType: 'cellular4g',
      })
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
      await openLearn(page, 8000)
    })
  })
}

test(`${engine.name()} 360px: choose a course and search without scrolling on first visit`, async () => {
  await journey(360, async ({ page, press, widthCheck }) => {
    await page.setViewportSize({ width: 360, height: 640 })
    await openLearn(page)
    const inView = async (control) => {
      await control.waitFor()
      await page.evaluate(() => document.fonts.ready.then(() => undefined))
      const box = await control.boundingBox()
      assert(box && box.y >= 0 && box.y + box.height <= 640, 'Control must fit on the first screen')
      assert.equal(await page.evaluate(() => scrollY), 0)
      await widthCheck()
    }
    const choose = page.getByRole('link', { name: 'Choose a course' })
    await inView(choose)
    await press(choose)
    const search = page.getByRole('searchbox', { name: 'Search courses and topics' })
    await inView(search)
    await press(page.getByRole('button', { name: /Show all .* programs/ }))
    await page.getByRole('button', { name: 'Show fewer programs', expanded: true }).waitFor()
    await widthCheck()
  })
})

for (const de of [false, true]) {
  test(`${engine.name()}: open the learning calendar from home and menu in ${de ? 'German' : 'English'}`, async () => {
    await journey(de ? 320 : 1280, async ({ page, press, widthCheck }) => {
      await page.clock.setFixedTime(new Date('2026-03-01T04:00:00+01:00'))
      await openLearn(page)
      if (de) await press(page.getByRole('button', { name: 'Deutsch' }))
      const calendar = page.getByRole('link', { name: de ? 'Kalender ansehen' : 'View calendar' })
      await calendar.waitFor()
      assert.equal(await page.locator('.week time').count(), 7)
      assert.equal(await page.locator('.week time.active').count(), 0)
      await press(calendar)
      const current = page.locator('time[aria-current="date"]')
      await current.waitFor()
      assert.equal(await current.getAttribute('datetime'), '2026-03-01')
      const next = page.getByRole('button', { name: de ? 'Nächster Monat' : 'Next month' })
      assert(await next.isDisabled())
      await press(page.getByRole('button', { name: de ? 'Vorheriger Monat' : 'Previous month' }))
      await page.locator('time[datetime="2026-02-28"]').waitFor()
      assert.equal(await page.locator('table time').count(), 28)
      await widthCheck()
      await press(next)
      await current.waitFor()
      await press(page.getByRole('link', { name: de ? '← Startseite' : '← Start page' }))
      await press(page.getByRole('button', { name: de ? 'Menü' : 'Menu', exact: true }))
      await press(page.getByRole('link', { name: de ? 'Lernstatistik' : 'Learning stats' }))
      await current.waitFor()
      await widthCheck()
    })
  })
}

for (const [de, width, title] of [
  [true, 320, 'Schulmathematik'],
  [false, 320, 'Physics I · Mechanics'],
  [true, 1280, 'Physik I · Mechanik'],
  [false, 1280, 'School Mathematics'],
]) {
  const language = de ? 'German' : 'English'
  test(`${engine.name()} ${language} ${width}px: choose a course from the menu before the first lesson`, async () => {
    await journey(width, async ({ page, press, widthCheck }) => {
      await openLearn(page)
      if (de) await press(page.getByRole('button', { name: 'Deutsch' }))
      const menu = page.getByRole('button', { name: de ? 'Menü' : 'Menu', exact: true })
      const courses = de ? 'Kurse' : 'Courses'
      await press(menu)
      await widthCheck()
      await press(page.getByRole('link', { name: courses, exact: true }))
      await page.getByRole('heading', { name: courses, exact: true }).waitFor()
      assert.equal(await menu.getAttribute('aria-expanded'), 'false')
      await page.getByRole('searchbox').fill(title)
      await press(page.getByRole('link', { name: title, exact: true }))
      await page.getByRole('heading', { name: title, exact: true }).waitFor()
      const add = de ? 'Zum Lernplan hinzufügen' : 'Add to study plan'
      const added = de ? 'Aus dem Lernplan entfernen' : 'Remove from study plan'
      const toggle = (name, pressed) => page.getByRole('button', { name, exact: true, pressed })
      await press(toggle(add, false))
      await widthCheck()
      await press(toggle(added, true))
      await press(toggle(add, false))
      await toggle(added, true).waitFor()
      await press(page.getByRole('link', { name: '← ' + courses, exact: true }))
      const remove = de ? 'Aus dem Plan entfernen: ' : 'Remove from plan, '
      const chosen = page.getByRole('button', { name: remove + title, exact: true })
      await chosen.waitFor()
      await page.reload()
      await chosen.waitFor()
      await widthCheck()
    })
  })
}

for (const width of [320, 1280]) {
  test(`${engine.name()} ${width}px: select, mix, remove and reset courses and programs`, async () => {
    await journey(width, async ({ page, press, tab, widthCheck }) => {
      const topic = page.locator('.start .eyebrow')
      const plan = page.getByLabel('In your study plan').getByRole('button')
      const chosen = async (...titles) => {
        await plan.nth(titles.length - 1).waitFor()
        const names = (await plan.allInnerTexts()).map((name) => name.replace('×', '').trim())
        assert.deepEqual(names.sort(), titles.sort())
      }
      /** The start page names a lesson that can really be started. */
      const begin = async () => {
        await tab('Today')
        const name = await topic.innerText()
        await press(start(page))
        await page.getByRole('progressbar', { name: 'This round' }).waitFor()
        await page.waitForURL(/#\/(learn|courses|play)\/./)
        await press(page.getByRole('link', { name: 'Close' }))
        await topic.waitFor()
        assert.equal(await topic.innerText(), name)
        return name
      }
      await openLearn(page)
      // Without a choice the first lesson of computer science comes first. It stays unfinished here. A stale
      // round used to prevent a newly selected course from starting.
      assert.equal(await topic.innerText(), firstTopic)
      await press(start(page))
      const [{ title }] = opening
      await page.getByRole('heading', { name: plain(title), exact: true }).waitFor()
      await press(page.getByRole('link', { name: 'Close' }))
      await press(page.getByRole('link', { name: 'Choose a course' }))
      const fields = page.getByRole('region', { name: 'Study programs' }).locator('[data-field]')
      await fields.first().waitFor()
      const search = page.getByRole('searchbox', { name: 'Search courses and topics' })
      await search.fill('a-nonexistent-course-e2e')
      await page.getByText('No courses match these filters.').waitFor()
      await press(page.getByRole('button', { name: 'Clear filters' }))
      assert.equal(await search.inputValue(), '')
      await search.fill('Physics I · Mechanics')
      const physics = page.getByRole('article', { name: 'Physics I · Mechanics', exact: true })
      const place = () =>
        physics.evaluate((card) => Math.round(card.getBoundingClientRect().top + scrollY))
      const before = await place()
      await press(physics.getByRole('button', { name: 'Add course, Physics I · Mechanics' }))
      await physics
        .getByRole('button', { name: 'Remove course, Physics I · Mechanics', pressed: true })
        .waitFor()
      // The first choice replaces the hint above the courses. The page used to move by 25 pixels
      // at this moment, and the next click could miss its link in WebKit.
      assert.equal(await place(), before, 'The chosen course must stay in its place')
      await chosen('Physics I · Mechanics')
      await page.reload()
      await chosen('Physics I · Mechanics')
      // The new plan replaces the open round, and its first lesson can be learned.
      assert.notEqual(await begin(), firstTopic)
      await tab('Courses')
      await press(page.getByRole('link', { name: 'Physics', exact: true }))
      const bulk = page.getByRole('group', { name: 'Entire study program' })
      await press(bulk.getByRole('button', { name: 'Add entire program' }))
      await bulk.getByRole('button', { name: 'Remove program courses', pressed: true }).waitFor()
      await page.reload()
      await bulk.getByRole('button', { name: 'Remove program courses', pressed: true }).waitFor()
      const all = await plan.count()
      assert(all > 5, 'The whole program is in the plan')
      await widthCheck()
      await tab('Courses')
      await search.fill('Introduction to Biology')
      await press(page.getByRole('button', { name: 'Add course, Introduction to Biology' }))
      await plan.nth(all).waitFor()
      await widthCheck()
      await press(page.getByRole('link', { name: 'Physics', exact: true }))
      await press(bulk.getByRole('button', { name: 'Remove program courses' }))
      await chosen('Introduction to Biology')
      await begin()
      await page.reload()
      await tab('Courses')
      await chosen('Introduction to Biology')
      await press(page.getByRole('button', { name: 'Clear selection' }))
      assert.equal(await plan.count(), 0)
      await tab('Today')
      await start(page).waitFor()
      await widthCheck()
      // The default all-program selection must also be focusable directly.
      await tab('Courses')
      await press(page.getByRole('link', { name: 'Physics', exact: true }))
      await press(bulk.getByRole('button', { name: 'Focus this program' }))
      await bulk.getByRole('button', { name: 'Remove program courses', pressed: true }).waitFor()
      assert.equal(await plan.count(), all)
      // Removing one course turns the complete program back into individual courses.
      await press(physics.getByRole('button', { name: 'Remove course, Physics I · Mechanics' }))
      await bulk.getByRole('button', { name: 'Add entire program', pressed: false }).waitFor()
      assert.equal(await plan.count(), all - 1)
      await widthCheck()
    })
  })
}

async function firstOriginalLesson({ page, press }, bar) {
  const second = curriculum.lessons.find((row) => row.id === 'input-output')
  assert.equal(await bar.getAttribute('value'), '0')
  await press(page.getByRole('button', { name: 'Lit', exact: true }))
  await press(page.getByRole('link', { name: /Start practice/ }))
  // Deliberately fail the first question. One answer must NEVER finish the lesson.
  await page.getByRole('radio', { name: 'The plastic toy', exact: true }).check()
  await press(page.getByRole('button', { name: 'Check answer', exact: true }))
  await page.getByText('2 right answers and you are done: 0 of 2').waitFor()
  await page.getByText('The answer is:').waitFor()
  assert.equal(await page.getByRole('button', { name: /Continue learning/ }).count(), 0)
  await press(page.getByRole('button', { name: /Next question/ }))
  for (const answer of ['Lit', 'Pause']) {
    await page.getByRole('radio', { name: answer, exact: true }).check()
    await press(page.getByRole('button', { name: 'Check answer', exact: true }))
    if (answer === 'Lit') {
      await page.getByText('2 right answers and you are done: 1 of 2').waitFor()
      await press(page.getByRole('button', { name: /Next question/ }))
    }
  }
  await press(page.getByRole('button', { name: /Continue learning/ }))
  const end = page.getByRole('heading', { name: 'Done!' })
  await end.waitFor()
  assert.equal(await bar.getAttribute('value'), '1')
  await page.getByText('New today: What is a program?').waitFor()
  // Without a choice the app stays with the course that the learner has begun.
  await page.getByText('Next: ' + second.title).waitFor()
}

async function revisitOriginalLesson({ page, press, tab, widthCheck }, bar, tabs) {
  const [review] = curriculum.assessments.find((row) => row.id === 'program-review-check').items
  // A miss shows the reason and brings another question in the same round.
  const wrong = review.options.find((option) => option !== review.correctAnswer)
  await page.getByRole('radio', { name: wrong, exact: true }).check()
  await press(page.getByRole('button', { name: 'Check answer', exact: true }))
  await page.getByText('This was: What is a program?').waitFor()
  await page.getByRole('link', { name: 'Look at it again' }).waitFor()
  await widthCheck()
  // The phone drops the page. The answer counts, and nobody has to give it twice.
  await page.reload()
  await page.getByRole('link', { name: /Start practice/ }).waitFor()
  assert.equal(await bar.getAttribute('value'), '0.5')
  await press(page.getByRole('link', { name: 'Close' }))
  // The round is still open, and the button says so.
  await page.getByRole('button', { name: 'Go on', exact: true }).waitFor()

  // The list names what the learner can do. They try it again and miss it, but the date stays as the round has set it.
  await tab('What I can do')
  await page.getByText('1 lesson learned').waitFor()
  await page.getByText('2 days with learning').waitFor()
  assert.deepEqual(
    await page
      .locator('.calendar time.learned')
      .evaluateAll((days) => days.map((day) => day.getAttribute('datetime'))),
    ['2026-01-12', '2026-01-13'],
  )
  await widthCheck()
  const idea = () =>
    page.evaluate(
      () =>
        JSON.parse(localStorage.getItem('osblp.learning.progress.v1')).ideas[
          'computer-science:program'
        ],
    )
  const missed = await idea()
  const line = page.getByRole('link', { name: /^What is a program\?/ })
  const question = () => page.locator('.again .body').innerText()
  for (const way of ['Go on practising', 'Close']) {
    await press(line)
    await page.waitForURL('**/#/again/computer-science/program')
    assert.equal(await tabs.count(), 0)
    const first = await question()
    await reply(page, press, curriculum, false)
    await widthCheck()
    // A look at the lesson leads back to the next question and not to the start of the practice.
    await press(page.getByRole('link', { name: 'Look at it again' }))
    await page.waitForURL('**/#/courses/computer-science?lesson=program&from=again')
    await widthCheck()
    await press(page.getByRole('link', { name: way, exact: true }))
    await page.waitForURL('**/#/again/computer-science/program')
    assert.notEqual(await question(), first)
    await reply(page, press, curriculum, true)
    await press(page.getByRole('link', { name: 'Back to my list' }))
    await line.waitFor()
  }
  assert.deepEqual(await idea(), missed)
}

async function revisitSmallLessons(tools, bar, tabs) {
  const { page, press, tab, widthCheck } = tools
  const [first, second, third] = opening
  const title = page.locator('.play h1')
  // The phone drops the page after a miss. The answer counts, and nobody has to give it twice.
  const missed = await recall(tools, [first, second], { miss: true, reload: true })
  await bar.waitFor()
  await press(page.getByRole('link', { name: 'Close' }))
  // The round is still open, and the button says so.
  await press(page.getByRole('button', { name: 'Go on', exact: true }))
  assert.notEqual((await recall(tools, [first, second])).id, missed.id)
  assert(Number(await bar.getAttribute('value')) > 0.4)
  await title.getByText(plain(third.title), { exact: true }).waitFor()
  await learn(tools, third)
  await press(page.locator('.play .end').getByRole('button', { name: 'Continue', exact: true }))
  // The missed one returns in the same round.
  assert.equal((await recall(tools, [first, second])).id, missed.id)
  await page.getByRole('heading', { name: 'Done!' }).waitFor()
  assert.equal(await bar.getAttribute('value'), '1')

  // The list names what the learner can do. Right answers there leave the dates as the round has set them.
  await press(page.getByRole('link', { name: 'Close' }))
  await tab('What I can do')
  await page.getByText('3 lessons learned').waitFor()
  await page.getByText('2 days with learning').waitFor()
  assert.deepEqual(
    await page
      .locator('.calendar time.learned')
      .evaluateAll((days) => days.map((day) => day.getAttribute('datetime'))),
    ['2026-01-12', '2026-01-13'],
  )
  assert.equal(await page.locator('.can li').count(), 3)
  await widthCheck()
  const ideas = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem('osblp.learning.progress.v1')).ideas)
  const before = await ideas()
  // The latest one stands first.
  const line = page.locator('.can li').first().getByRole('link')
  await line.getByText(able(third), { exact: true }).waitFor()
  await press(line)
  await page.waitForURL(`**/#/again/computer-science/${third.row}/${third.id}`)
  assert.equal(await tabs.count(), 0)
  const area = page.locator('.again .body')
  const question = await questionOn(area, third.reviews)
  await err(tools, area, question, english)
  const solution = area.getByRole('button', { name: /^(I don’t know yet|Show me how)$/ })
  if (await solution.count()) await press(solution)
  await widthCheck()
  // A look at the lesson leads back to the next question and not to the start of the practice.
  await press(page.getByRole('link', { name: 'Look at it again' }))
  await page.waitForURL(`**/#/play/computer-science/${third.row}/${third.id}?from=again`)
  await press(page.getByRole('link', { name: 'Close' }))
  await page.waitForURL(`**/#/again/computer-science/${third.row}/${third.id}`)
  const other = await questionOn(area, third.reviews)
  assert.notEqual(other.task, question.task)
  await solve(tools, area, other, english)
  await widthCheck()
  await press(page.getByRole('link', { name: 'Back to my list' }))
  await line.waitFor()
  assert.deepEqual(await ideas(), before)
}

test(`${engine.name()}: a new learner, a wrong answer, the end of a round and the next study day`, async () => {
  const [first, second] = opening
  await journey(390, async (tools) => {
    const { page, press, tab, widthCheck } = tools
    const bar = page.getByRole('progressbar', { name: 'This round' })
    const rest = page.getByRole('heading', { name: 'See you tomorrow.' })
    const tabs = page.getByRole('navigation', { name: 'Primary navigation' })
    /** Also a small phone shows the button without scrolling, and no second one next to it. */
    const checkButton = async (name) => {
      await page.setViewportSize({ width: 360, height: 640 })
      const button = page.locator('main').getByRole('button')
      assert.deepEqual(await button.allInnerTexts(), [name])
      const { y, height } = await button.boundingBox()
      const end = (await tabs.count()) ? (await tabs.boundingBox()).y : 640
      assert(y + height <= end, `The button ends at ${y + height} of ${end} pixels`)
      await page.setViewportSize({ width: 390, height: 844 })
    }
    await page.clock.setFixedTime(new Date('2026-01-12T22:00:00+01:00'))
    await openLearn(page)
    await page.getByText('You need no knowledge from school.').waitFor()
    await page.getByRole('heading', { name: plain(first.title), exact: true }).waitFor()
    // Nothing has been learned yet, so there is only one thing to do.
    assert.equal(await tabs.count(), 0)
    await checkButton('Start')
    // Nobody has to choose a subject first.
    await press(start(page))
    await page.locator(smallCS ? '.play h1' : '.term-list').waitFor()
    // Nothing but the lesson and a way out.
    assert.equal(await tabs.count(), 0)
    if (smallCS) {
      await learn(tools, first, { misses: true })
      await page.locator('.round-end').getByText(plain(second.title), { exact: true }).waitFor()
    } else await firstOriginalLesson(tools, bar)
    await widthCheck()
    // Going back must not open the finished lesson again.
    await page.goBack()
    await page.waitForTimeout(300)
    assert.equal(await page.locator('.play li, .problem, .term-list, .practice').count(), 0)
    await page.goto(url + '#/round')
    if (smallCS) {
      await press(page.getByRole('button', { name: 'One more lesson' }))
      await learn(tools, second)
    }
    await press(page.getByRole('button', { name: 'Done for today' }))
    await rest.waitFor()
    await page.reload()
    await rest.waitFor()
    assert.equal(await page.locator('.week time.active').count(), 1)
    assert.equal(await page.locator('.week time.active').getAttribute('datetime'), '2026-01-12')
    // Advance the browser clock, not the database: the real rules bring the questions on the next day. A study day ends
    // at four in the morning, so a late evening belongs to the day before.
    await page.clock.setFixedTime(new Date('2026-01-13T03:00:00+01:00'))
    await page.reload()
    await rest.waitFor()
    await page.clock.setFixedTime(new Date('2026-01-13T07:00:00+01:00'))
    await page.reload()
    await start(page).waitFor()
    await checkButton('Start')
    await press(start(page))
    await page.getByText('Last seen yesterday').waitFor()
    if (smallCS) await revisitSmallLessons(tools, bar, tabs)
    else await revisitOriginalLesson(tools, bar, tabs)
    // The catalog stays reachable from the menu after the first lesson.
    const ideas = () =>
      page.evaluate(() => JSON.parse(localStorage.getItem('osblp.learning.progress.v1')).ideas)
    const before = await ideas()
    await press(page.getByRole('button', { name: 'Menu', exact: true }))
    await press(page.locator('.menu').getByRole('link', { name: 'Courses', exact: true }))
    await page.getByRole('searchbox', { name: 'Search courses and topics' }).waitFor()
    assert.deepEqual(await ideas(), before)
    // The pages about the app stay out of the way, but everybody finds them.
    await press(page.getByRole('button', { name: 'Menu', exact: true }))
    await press(page.getByRole('link', { name: 'Save my progress' }))
    await page.waitForURL('**/#/backup')
    await page.getByRole('heading', { level: 1, name: 'Your progress' }).waitFor()
    if (smallCS) await page.goto(url + '#/courses/computer-science')
    await widthCheck()
    if (!smallCS) {
      await tab('Today')
      await page.getByRole('button', { name: 'Go on', exact: true }).waitFor()
    }
  })
})

if (smallCS) {
  test(`${engine.name()}: every kind of computer science question can be answered on a narrow phone`, async () => {
    await journey(320, async (tools) => {
      for (const lesson of oneOfEach('computer-science')) {
        await tools.page.goto(`${url}#/play/${lesson.course}/${lesson.row}/${lesson.id}`)
        await learn(tools, lesson)
      }
    })
  })

  for (const words of [english, germanWords]) {
    const de = words === germanWords
    test(`${engine.name()}: count whole values on a phone in ${de ? 'German' : 'English'}`, async () => {
      const lessons = opening.filter(
        (lesson) =>
          lesson.row === 'value-types' && ['whole-or-with-part', 'type-int'].includes(lesson.id),
      )
      assert.equal(lessons.length, 2)
      await journey(320, async (tools) => {
        const { page, press } = tools
        await openLearn(page)
        if (de) {
          await press(page.getByRole('button', { name: 'Deutsch' }))
          // Changing the language reloads the app before we can open a lesson.
          await page.getByRole('button', { name: 'Deutsch', pressed: true }).waitFor()
        }
        for (const lesson of lessons) {
          await page.goto(`${url}#/play/${lesson.course}/${lesson.row}/${lesson.id}`)
          await learn(tools, de ? inGerman(lesson) : lesson, { words })
        }
      })
    })
  }

  test(`${engine.name()}: a small lesson and its question on the next day in German`, async () => {
    const lesson = inGerman(opening[0])
    await journey(360, async (tools) => {
      const { page, press } = tools
      await page.clock.setFixedTime(new Date('2026-01-12T19:00:00+01:00'))
      await openLearn(page)
      await press(page.getByRole('button', { name: 'Deutsch' }))
      await page.getByRole('heading', { name: plain(lesson.title), exact: true }).waitFor()
      await press(start(page))
      await learn(tools, lesson, { misses: true, words: germanWords })
      await press(page.getByRole('button', { name: 'Fertig für heute' }))
      await page.getByRole('heading', { name: 'Bis morgen.' }).waitFor()
      await page.clock.setFixedTime(new Date('2026-01-13T19:00:00+01:00'))
      await page.goto(url + '#/learn')
      await page.reload()
      await press(start(page))
      await recall(tools, [lesson], { words: germanWords })
    })
  })

  test(
    'Every small computer science lesson and topic check has a current German version',
    { skip: previewCS && 'Local computer science preview, translation in progress' },
    () => {
      germanLessonsOf('computer-science')
    },
  )
}

for (const words of [english, germanWords]) {
  const inGerman = words === germanWords
  test(`${engine.name()}: choose school mathematics, learn and recall in ${inGerman ? 'German' : 'English'}`, async () => {
    const [first, second] = (inGerman ? germanLessonsOf : lessonsOf)('school-math')
    await journey(360, async (tools) => {
      const { page, press, tab, widthCheck } = tools
      await page.setViewportSize({ width: 360, height: 640 })
      await page.clock.setFixedTime(new Date('2026-01-12T19:00:00+01:00'))
      await openLearn(page)
      await page.goto(url + '#/courses')
      await page
        .getByRole('searchbox', { name: 'Search courses and topics' })
        .fill('School Mathematics')
      await press(page.getByRole('button', { name: 'Add course, School Mathematics', exact: true }))
      await page
        .getByRole('button', { name: 'Remove course, School Mathematics', pressed: true })
        .waitFor()
      await tab('Today')
      if (inGerman) await press(page.getByRole('button', { name: 'Deutsch' }))
      await page.getByRole('heading', { name: plain(first.title), exact: true }).waitFor()
      await widthCheck()
      await press(start(page))
      await learn(tools, first, { misses: true, words })
      await press(page.getByRole('button', { name: words.done, exact: true }))
      await page.getByRole('heading', { name: words.rest }).waitFor()
      await page.clock.setFixedTime(new Date('2026-01-13T19:00:00+01:00'))
      await page.reload()
      await press(start(page))
      await recall(tools, [first], { words })
      await page.locator('.play h1').getByText(plain(second.title), { exact: true }).waitFor()
      await widthCheck()
    })
  })
}

test(`${engine.name()}: each kind of school mathematics question on a narrow phone`, async () => {
  await journey(320, async (tools) => {
    for (const lesson of oneOfEach('school-math')) {
      await tools.page.goto(`${url}#/play/${lesson.course}/${lesson.row}/${lesson.id}`)
      await learn(tools, lesson)
    }
  })
})

test(`${engine.name()}: a learner who knows a part finds the place to start and gets a question about it later`, async () => {
  const problems = smallCS ? problemsOf('computer-science') : []
  await journey(360, async (tools) => {
    const { page, press, widthCheck } = tools
    const button = (name) => page.getByRole('button', { name, exact: true })
    const known = page.getByText('From a topic that we take as known')
    const area = page.locator('.find .body, .round .body')
    const answer = async (right) =>
      smallCS
        ? (right ? solve : err)(tools, area, await questionOn(area, problems), english)
        : reply(page, press, curriculum, right)
    await page.clock.setFixedTime(new Date('2026-01-12T19:00:00+01:00'))
    await openLearn(page)
    await press(page.getByRole('link', { name: 'I know some of this', exact: true }))
    await page.getByText('At most 8 problems. The first one is easy, then we jump ahead.').waitFor()
    assert.equal(await page.getByRole('navigation', { name: 'Primary navigation' }).count(), 0)
    await widthCheck()
    // The next problem has the same button. A quick second tap says nothing about it, wherever the button stands. The clock of
    // the button stops for this test, so it does not matter how fast the browser is.
    const bar = page.getByRole('progressbar')
    await button('This is new to me').waitFor()
    const stop = await page.addStyleTag({ content: '.new-to-me { animation-play-state: paused }' })
    await press(button('This is new to me'))
    if (smallCS) await page.locator('.new-to-me').waitFor({ state: 'attached' })
    else await page.getByRole('button', { name: 'Check answer', includeHidden: true }).waitFor()
    const { x, y, width, height } = await page.locator('.new-to-me').boundingBox()
    await page.touchscreen.tap(x + width / 2, y + height / 2)
    await stop.evaluate((style) => style.remove())
    await button('This is new to me').waitFor()
    assert.equal(await bar.getAttribute('value'), String(1 / 8))
    // Nothing is stored yet, so the search starts again.
    await page.reload()
    await page.getByText('At most 8 problems.').waitFor()
    for (const right of [true, true, false]) {
      await button('This is new to me').waitFor()
      await answer(right)
      if (right) await press(button('Continue'))
    }
    // A miss is no drama, and nobody has to guess. Two in a row end the search.
    await page.getByText(smallCS ? 'We will get to this.' : 'Not yet.').waitFor()
    await widthCheck()
    await press(button('Continue'))
    await press(button('This is new to me'))
    await page.getByText('We would start here').waitFor()
    await widthCheck()
    const title = page.getByRole('heading', { level: 1 })
    const proposed = await title.innerText()
    // The learner decides. Two quick taps go two topics on, because no other button comes under the finger.
    const at = async (name) => {
      const { x, y, width, height } = await button(name).boundingBox()
      return [x + width / 2, y + height / 2]
    }
    const later = await at('One topic later')
    for (let n = 0; n < 2; n++) await page.touchscreen.tap(...later)
    await page.getByText('You start here').waitFor()
    assert.deepEqual(await at('One topic later'), later)
    await widthCheck()
    for (let n = 0; n < 2; n++) {
      assert.notEqual(await title.innerText(), proposed)
      await press(button('One topic earlier'))
    }
    await page.getByRole('heading', { name: proposed, exact: true }).waitFor()
    await page.getByText('We would start here').waitFor()
    await press(button('Start here'))
    const atProposedTopic = async () => {
      if (!smallCS) {
        await page.locator('.term-list').waitFor()
        return (await title.innerText()) === proposed
      }
      await page.locator('.play li').first().waitFor()
      return (await page.locator('.play .eyebrow').first().textContent()).includes(proposed)
    }
    assert(await atProposedTopic())

    // The page of the course does not call a skipped topic learned.
    await page.goto(url + '#/courses/computer-science')
    const first = page.locator('.topic').first()
    await first.getByText('Taken as known').waitFor()
    await widthCheck()

    // On the next day one question checks a skipped topic. After a miss the learner goes through it.
    await page.clock.setFixedTime(new Date('2026-01-13T19:00:00+01:00'))
    await page.goto(url + '#/learn')
    await page.reload()
    await press(start(page))
    await known.waitFor()
    await answer(false)
    if (smallCS) await press(button(/^(I don’t know yet|Show me how)$/))
    await page.getByText('Now we go through this topic step by step.').waitFor()
    await widthCheck()
    await press(button('Continue'))
    assert(!(await atProposedTopic()))
  })
})

test(`${engine.name()}: look at a lesson again, go on in another tab and learn the next morning`, async () => {
  const { degreeModules } = curriculum
  const course = degreeModules.find((row) => row.id === 'ee-two-port')
  const [unit, second] = course.units
  await journey(390, async ({ page, press, widthCheck }) => {
    const lesson = '**/#/courses/module/' + course.id + '?session=active'
    const button = (tab, name) => tab.getByRole('button', { name, exact: true })
    const solve = async (tab, { answers }) => {
      await tab.waitForURL(lesson)
      await press(button(tab, 'Try the problem'))
      await tab.locator('.exercise').getByRole('textbox').fill(answers[0])
      await press(button(tab, 'Check'))
      await press(button(tab, 'Save & continue'))
    }
    await page.clock.setFixedTime(new Date('2026-01-12T12:00:00+01:00'))
    await openLearn(page)
    await page.goto(url + '#/courses/module/' + course.id)
    await press(button(page, 'Add to study plan'))
    await page.goto(url + '#/learn')
    await press(start(page))
    await solve(page, unit)
    await page.getByRole('heading', { name: 'Done!' }).waitFor()

    // A phone keeps the page open over night. In the morning a question about yesterday comes first.
    await page.clock.setFixedTime(new Date('2026-01-13T08:00:00+01:00'))
    await press(button(page, 'One more lesson'))
    await page.getByText('Last seen yesterday').waitFor()
    const answer = page.locator('.exercise').getByRole('textbox')
    await answer.fill('no idea')
    await press(button(page, 'Check'))
    await press(button(page, 'Show me how'))
    // The learner sees the own answer and the right one, and why.
    assert.equal(await answer.inputValue(), 'no idea')
    await page.getByRole('heading', { name: 'The way to the answer' }).waitFor()
    await page.getByText('Later in this round you get another question about it.').waitFor()
    await widthCheck()

    // Only this one lesson, and one way back into the middle of the round.
    await press(page.getByRole('link', { name: 'Look at it again' }))
    await page.waitForURL(`**/#/courses/module/${course.id}?lesson=${unit.id}&from=round`)
    await page.getByRole('heading', { name: unit.title, exact: true }).waitFor()
    assert.equal(await page.getByRole('navigation', { name: 'Primary navigation' }).count(), 0)
    assert.equal(await page.getByRole('heading', { name: second.title, exact: true }).count(), 0)
    await widthCheck()
    await press(page.getByRole('link', { name: 'Close' }))
    await page.waitForURL(lesson)

    // Another tab knows the answer from this one and goes on where it stopped.
    const other = await page.context().newPage()
    other.setDefaultTimeout(10000)
    await other.goto(url + '#/learn')
    await press(button(other, 'Go on'))
    await solve(other, second)
    // The missed lesson comes back with another question.
    await press(button(other, 'Reveal answer'))
    await press(button(other, 'I knew it'))
    await other.getByRole('heading', { name: 'Done!' }).waitFor()
    // The first tab has heard about it and does not write its older state over the newer one.
    await page.bringToFront()
    await page.goto(url + '#/round')
    await page.getByRole('heading', { name: 'Done!' }).waitFor()
    await press(button(page, 'Done for today'))
    await page.getByRole('heading', { name: 'See you tomorrow.' }).waitFor()
    await page.getByText('You have learned 2 lessons.').waitFor()
    await widthCheck()
  })
})

test(`${engine.name()}: switch to German, solve a lesson and switch back`, async () => {
  const { degreeModules } = curriculum
  const read = (name) => JSON.parse(readFileSync(`../content/de/${name}.json`, 'utf8'))
  const german = { ...read('catalog'), ...read('cs-structures') }
  const course = degreeModules.find((row) => row.id === 'cs-structures')
  const [unit] = course.units
  const text = (path) => german[`degreeModules/${course.id}/${path}`][1]
  await journey(390, async ({ page, press, widthCheck }) => {
    const language = page.getByRole('group', { name: /^(Language|Sprache)$/ })
    const lang = () => page.evaluate(() => document.documentElement.lang)
    await page.clock.setFixedTime(new Date('2026-01-12T12:00:00+01:00'))
    await openLearn(page)
    assert.equal(await lang(), 'en')
    await page.goto(url + '#/courses/module/' + course.id)
    await press(page.getByRole('button', { name: 'Add to study plan', exact: true }))
    const title = page.getByRole('heading', { level: 1 })
    const hyphens = () => title.evaluate((element) => getComputedStyle(element).hyphens)
    assert.equal(await hyphens(), 'manual')
    await press(language.getByRole('button', { name: 'Deutsch' }))
    await title.getByText(text('title'), { exact: true }).waitFor()
    assert.equal(await hyphens(), 'auto', 'A long German word breaks between syllables')
    await press(language.getByRole('button', { name: 'English' }))
    await title.getByText(course.title, { exact: true }).waitFor()
    await page.goto(url + '#/learn')
    const topic = page.locator('.start .eyebrow')
    await topic.getByText(course.title, { exact: true }).waitFor()
    // The choice belongs to the page view. The plan of the learner stays.
    await press(language.getByRole('button', { name: 'Deutsch' }))
    await topic.getByText(text('title'), { exact: true }).waitFor()
    assert.equal(await lang(), 'de')
    await widthCheck()
    await press(start(page))
    await page.getByText(text(`units/${unit.id}/title`), { exact: true }).waitFor()
    const chapter = page.locator('.chapter')
    assert.equal(await chapter.getByText(unit.title, { exact: true }).count(), 0)
    // Work through the guided example, then answer with the example hidden.
    await press(chapter.getByRole('button', { name: 'Alle Schritte anzeigen' }))
    await press(chapter.getByRole('button', { name: 'Schritte ausblenden & selbst versuchen' }))
    await press(chapter.getByRole('button', { name: 'Aufgabe versuchen' }))
    const answer = chapter.getByRole('textbox')
    await answer.fill('falsch')
    await press(chapter.getByRole('button', { name: 'Prüfen', exact: true }))
    // A miss offers help and never blocks the way. The learner can repair the answer alone.
    await chapter.getByText(/^Noch nicht\./).waitFor()
    await chapter.getByRole('button', { name: 'Zeig mir, wie es geht' }).waitFor()
    // Capital letters, spaces and a full stop say nothing about the matter.
    await answer.fill(' ' + unit.answers[0].toLowerCase() + '. ')
    await press(chapter.getByRole('button', { name: 'Prüfen', exact: true }))
    await chapter.getByText(text(`units/${unit.id}/solution`), { exact: true }).waitFor()
    await press(chapter.getByRole('button', { name: 'Speichern und weiter' }))
    await page.getByRole('heading', { name: 'Geschafft!' }).waitFor()
    await page.getByText(text(`units/${course.units[1].id}/title`), { exact: true }).waitFor()
    await widthCheck()
    // The choice outlives a new visit. English shows the same progress.
    await page.goto(url + '#/learn')
    await page.reload()
    await page.getByRole('heading', { name: 'Bis morgen.' }).waitFor()
    assert.equal(await lang(), 'de')
    await press(language.getByRole('button', { name: 'English' }))
    await page.getByRole('heading', { name: 'See you tomorrow.' }).waitFor()
    await page.getByText(course.units[1].title, { exact: true }).waitFor()
    assert.equal(await lang(), 'en')
  })
})

if (!live) {
  test('The entry script stays small enough for a phone', () => {
    const entry = readdirSync('dist/assets').filter((name) => /^index-[\w-]+\.js$/.test(name))
    // The Pages test can leave scripts of earlier releases next to the current one.
    const current = entry.find((name) => readFileSync('dist/index.html', 'utf8').includes(name))
    const size = gzipSync(readFileSync('dist/assets/' + current)).length
    // Fifty lessons in each of the 458 courses still fit, as long as their titles stay outside.
    assert(size < 750_000, `The entry script has ${size} compressed bytes`)
  })

  test(`${engine.name()}: slow and interrupted loading of course texts`, async () => {
    await journey(390, async ({ page, press }) => {
      // The study plan needs only the app itself.
      let blocked = true
      await page.route(/\/assets\/content-[\w-]+\.json$/, (route) =>
        blocked ? route.abort() : route.continue(),
      )
      await page.goto(url + '#/learn')
      await start(page).waitFor()
      // The list of courses appears as well. A search for a lesson asks for all titles.
      const { degreeModules } = curriculum
      const course = degreeModules.find((row) => row.id === 'cs-algorithms')
      await page.goto(url + '#/courses')
      const card = page.locator('[data-program=cs-algorithms]')
      const search = page.getByRole('searchbox', { name: 'Search courses and topics' })
      await search.fill(course.title)
      await card.waitFor()
      const alert = page.getByRole('alert').filter({ hasText: 'could not be loaded' })
      await alert.waitFor()
      await search.fill(course.units.at(-1).title)
      await page.getByText('No courses match these filters.').waitFor()
      blocked = false
      await press(alert.getByRole('button', { name: 'Try again' }))
      await card.waitFor()
      await press(card.getByText('Course outline', { exact: true }))
      const outline = await card.locator('ol li').allInnerTexts()
      assert.deepEqual(
        outline.map((row) => row.trim()),
        course.units.map((unit) => unit.title.replace(/\s+/g, ' ')),
      )
      assert.equal(await alert.count(), 0)
      blocked = true
      await page.goto(url + '#/courses/module/cs-algorithms')
      await alert.waitFor()
      assert.equal(await page.locator('.chapter').count(), 0, 'Never show a course without texts')
      blocked = false
      await press(alert.getByRole('button', { name: 'Try again' }))
      await page.locator('.chapter').nth(9).waitFor()
      assert.equal(await alert.count(), 0)
      // A challenge opened from the list shows its text as well.
      await page.goto(url + '#/courses')
      await press(page.getByRole('button', { name: /^Try a challenge in/ }).first())
      await page.locator('dialog .task').waitFor()
      assert((await page.locator('dialog .task').innerText()).length > 40)
      await press(page.getByRole('button', { name: 'Close challenge' }))
      // The start page names the next lesson once the texts of its course are there.
      await page.goto(url + '#/courses/module/cs-algorithms')
      await press(page.getByRole('button', { name: 'Add to study plan', exact: true }))
      await page.evaluate((solved) => {
        const name = 'osblp.learning.progress.v1'
        const progress = { ...JSON.parse(localStorage.getItem(name)), solvedUnits: [solved] }
        localStorage.setItem(name, JSON.stringify(progress))
      }, 'cs-algorithms:' + course.units[0].id)
      await page.goto(url + '#/learn')
      await page.reload()
      await page.getByRole('heading', { name: course.units[1].title, exact: true }).waitFor()
    })
  })

  test(`${engine.name()}: an open tab survives the next deployment`, async () => {
    await journey(
      390,
      async ({ page, press }) => {
        await page.goto(url + '#/courses?field=field-math')
        const link = page.locator('[data-program=math-sequences] .browse')
        await link.waitFor()
        // The deployment replaced the file that the old tab asks for.
        let requests = 0
        await page.route(/\/assets\/content-[\w-]+\.json$/, (route) =>
          ++requests === 1 ? route.fulfill({ status: 404 }) : route.continue(),
        )
        await press(link)
        await page.waitForURL(/\?refresh=\d{13}#\/courses\/module\/math-sequences$/)
        await press(page.getByRole('button', { name: 'Expand all' }))
        assert((await page.locator('.chapter .explanation').first().innerText()).length > 100)
        assert.equal(requests, 2)
      },
      /content-/,
    )
  })

  test(`${engine.name()}: the downloaded app holds the chosen courses`, async () => {
    const files = readdirSync('dist/assets').filter((name) => /^content-[\w-]+\.json$/.test(name))
    await journey(390, async ({ page, press, widthCheck }) => {
      const save = async () => {
        const download = page.waitForEvent('download')
        await press(page.getByRole('button', { name: 'Download offline app' }))
        const html = readFileSync(await (await download).path(), 'utf8')
        assert(html.trimEnd().endsWith('</html>'))
        return [...html.matchAll(/ id="(content-[a-f0-9]+\.json)">/g)].map((match) => match[1])
      }
      await page.goto(url + '#/courses/module/cs-pipelines')
      await press(page.getByRole('button', { name: 'Add to study plan', exact: true }))
      await page.goto(url + '#/backup')
      const mine = await save()
      assert(mine.length > 0 && mine.length < 4, `${mine.length} files for one course`)
      const holds = (name) => readFileSync('dist/assets/' + name, 'utf8').includes('"cs-pipelines"')
      assert(mine.some(holds), 'The chosen course is in the file')
      await press(page.getByRole('radio', { name: /All courses/ }))
      await widthCheck()
      const all = await save()
      assert(all.length > mine.length && all.every((name) => files.includes(name)))
    })
  })

  test(`${engine.name()}: a downloaded app keeps its language`, async () => {
    const german = JSON.parse(readFileSync('../content/de/cs-structures.json', 'utf8'))
    const { degreeModules } = curriculum
    const [unit] = degreeModules.find((row) => row.id === 'cs-structures').units
    const title = german[`degreeModules/cs-structures/units/${unit.id}/title`][1]
    const folder = mkdtempSync(join(tmpdir(), 'osblp-german-'))
    const file = join(folder, 'OSBLP.html')
    await journey(390, async ({ page, press }) => {
      await page.goto(url + '#/courses/module/cs-structures')
      await press(page.getByRole('button', { name: 'Add to study plan', exact: true }))
      await press(page.getByRole('button', { name: 'Deutsch' }))
      await page.locator('.chapter').getByText(title, { exact: true }).waitFor()
      await page.goto(url + '#/backup')
      const download = page.waitForEvent('download')
      await press(page.getByRole('button', { name: 'Offline-App herunterladen' }))
      await (await download).saveAs(file)
    })
    // This browser has never seen the website and knows no choice of language.
    await journey(390, async ({ page, press }) => {
      await page.goto(pathToFileURL(file).href + '#/courses/module/cs-structures')
      await press(page.locator('.chapter').getByText(title, { exact: true }))
      await page.locator('.chapter .explanation').first().waitFor()
      assert.equal(await page.evaluate(() => document.documentElement.lang), 'de')
      assert.equal(await page.getByRole('button', { name: 'English' }).count(), 0)
    })
    rmSync(folder, { recursive: true })
  })

  test(`${engine.name()}: a long course shows its modules and finds one lesson`, async () => {
    const { degreeModules } = curriculum
    const course = degreeModules.find((row) => row.sections)
    await journey(390, async ({ page, press, widthCheck }) => {
      await page.goto(url + '#/courses/module/' + course.id)
      await page
        .locator('.chapter')
        .nth(course.units.length - 1)
        .waitFor()
      const titles = await page.locator('.units h3.section').allInnerTexts()
      assert.deepEqual(
        titles,
        course.sections.map((row) => row.title),
      )
      await widthCheck()
      const last = course.units.at(-1)
      await page.getByRole('searchbox').fill(last.title)
      const topic = page.locator('.chapter').filter({ hasText: last.title })
      await press(topic.getByRole('button').first())
      await topic.locator('.explanation').waitFor()
      await widthCheck()
    })
  })
}
