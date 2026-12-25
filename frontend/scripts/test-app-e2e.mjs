import { strict as assert } from 'node:assert'
import { after, before, test } from 'node:test'
import { chromium, webkit } from 'playwright-core'
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { gzipSync } from 'node:zlib'
import { preview } from 'vite'

// Exercise the real compiled public app from a new, isolated browser profile.
// Do not inject a learner state, mock the scheduler, or call Vue internals.
const engine = process.env.OSBLP_TEST_ENGINE === 'webkit' ? webkit : chromium
const base = '/OpenScienceBasedLearningPlatform/'
const live = process.env.OSBLP_LIVE_TEST === '1'
const url = live ? 'https://johannesknecht.github.io' + base : `http://127.0.0.1:4181${base}`
const revision = process.env.OSBLP_EXPECTED_REVISION
const readyLimit = 15000
if (live) assert.match(revision ?? '', /^[a-f0-9]{40}$/)
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function openLearn(page, limit = readyLimit) {
  // Pages/CDN propagation can briefly serve the previous deployment. Never
  // count a successful journey through the previous release as a live pass.
  const deadline = Date.now() + (live ? 120000 : 0)
  do {
    const start = Date.now()
    const result = await page.goto(url + '#/learn', { waitUntil: 'domcontentloaded' })
    assert(result?.ok(), 'Learning page did not return a successful HTTP status')
    if (
      !live ||
      (await page
        .locator('meta[name="osblp-revision"]')
        .getAttribute('content', { timeout: 1000 })
        .catch(() => null)) === revision
    ) {
      await page.getByRole('link', { name: 'Start Learning Session' }).waitFor({ timeout: limit })
      const elapsed = Date.now() - start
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
  // WebKit moves the hit area of the fixed sidebar only with the scroll event, which can come
  // later than the scroll. No human clicks that fast, so wait for the event and three still frames.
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
  const tab = async (name) => {
    await settled()
    await press(
      page
        .getByRole('navigation', { name: 'Primary navigation' })
        .getByRole('link', { name, exact: true }),
    )
    try {
      await page.waitForURL(`**/#/${name.toLowerCase()}`)
    } catch (cause) {
      const events = await page.evaluate(() => window.lastEvents.join('\n'))
      const state = `${name} tab did not open. URL: ${page.url()}. Browser errors: ${errors.join(', ') || 'none'}. Last events:\n${events}`
      throw new Error(state, { cause })
    }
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

for (const width of [320, 1280]) {
  test(`${engine.name()} ${width}px: select, mix, remove and reset courses and programs`, async () => {
    await journey(width, async ({ page, press, tab, widthCheck }) => {
      await openLearn(page)
      const all = page.getByText('All study programs selected', { exact: true })
      await all.waitFor()
      const labels = await page.locator('.course-pill span').allTextContents()
      assert(labels.includes('Physics') && labels.includes('Computer Science'))
      // Leave the default lesson unfinished before changing the plan. A stale
      // daily lesson used to prevent a newly selected course from starting.
      await press(page.getByRole('link', { name: 'Start Learning Session' }))
      await page.getByText('Run ON').first().waitFor()
      await tab('Learn')
      await press(page.getByRole('link', { name: 'Manage →' }))
      const fields = page.getByRole('region', { name: 'Study programs' }).locator('[data-field]')
      await fields.first().waitFor()
      assert.equal(
        labels.length,
        await fields.count(),
        'Every program must appear in the default study plan',
      )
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
      await tab('Learn')
      const selected = page.getByRole('region', { name: 'Selected courses', exact: true })
      await selected.getByText('Physics I · Mechanics', { exact: true }).waitFor()
      assert.equal(await selected.locator('.course-pill').count(), 1)
      await page.reload()
      await selected.getByText('Physics I · Mechanics', { exact: true }).waitFor()
      // A selected course must result in actual teachable material, not a 0-step session.
      await press(page.getByRole('link', { name: 'Start Learning Session' }))
      await page.getByRole('link', { name: /Start practice/ }).waitFor()
      assert.equal(await page.getByText('You’re caught up').count(), 0)
      await tab('Courses')
      await press(page.getByRole('link', { name: 'Physics', exact: true }))
      const bulk = page.getByRole('group', { name: 'Entire study program' })
      await press(bulk.getByRole('button', { name: 'Add entire program' }))
      await bulk.getByRole('button', { name: 'Remove program courses', pressed: true }).waitFor()
      await page.reload()
      await bulk.getByRole('button', { name: 'Remove program courses', pressed: true }).waitFor()
      await tab('Learn')
      const program = page.getByRole('region', { name: 'Selected programs', exact: true })
      await program.getByText('Physics', { exact: true }).waitFor()
      assert.equal(await program.locator('.course-pill').count(), 1)
      await tab('Courses')
      await search.fill('Introduction to Biology')
      await press(page.getByRole('button', { name: 'Add course, Introduction to Biology' }))
      await tab('Learn')
      const mixed = page.getByRole('region', { name: 'Selected programs and courses' })
      await mixed.getByText('Physics', { exact: true }).waitFor()
      await mixed.getByText('Introduction to Biology', { exact: true }).waitFor()
      assert.equal(await mixed.locator('.course-pill').count(), 2)
      await widthCheck()
      await tab('Courses')
      await press(page.getByRole('link', { name: 'Physics', exact: true }))
      await press(bulk.getByRole('button', { name: 'Remove program courses' }))
      await tab('Learn')
      await selected.getByText('Introduction to Biology', { exact: true }).waitFor()
      assert.equal(await selected.locator('.course-pill').count(), 1)
      await page.reload()
      await selected.getByText('Introduction to Biology', { exact: true }).waitFor()
      await tab('Courses')
      await press(page.getByRole('button', { name: 'Clear selection' }))
      await tab('Learn')
      await all.waitFor()
      assert.deepEqual(await page.locator('.course-pill span').allTextContents(), labels)
      await widthCheck()
      // The default all-program selection must also be focusable directly.
      await tab('Courses')
      await press(page.getByRole('link', { name: 'Physics', exact: true }))
      await press(bulk.getByRole('button', { name: 'Focus this program' }))
      await bulk.getByRole('button', { name: 'Remove program courses', pressed: true }).waitFor()
      // Removing one course turns the complete program back into individual courses.
      await press(physics.getByRole('button', { name: 'Remove course, Physics I · Mechanics' }))
      await bulk.getByRole('button', { name: 'Add entire program', pressed: false }).waitFor()
      await tab('Learn')
      await selected.getByText('Physics II · Fields', { exact: true }).waitFor()
      assert.equal(await selected.getByText('Physics I · Mechanics', { exact: true }).count(), 0)
      assert.equal(await selected.locator('[data-selection-kind=program]').count(), 0)
      await widthCheck()
    })
  })
}

test(`${engine.name()}: lesson, wrong then correct answers, flashcards, progress and next study day`, async () => {
  await journey(390, async ({ page, press, tab, widthCheck }) => {
    await page.clock.setFixedTime(new Date('2026-01-12T12:00:00+01:00'))
    await openLearn(page)
    await tab('Courses')
    await page
      .getByRole('searchbox', { name: 'Search courses and topics' })
      .fill('Introduction to Computer Science')
    await press(page.getByRole('button', { name: 'Add course, Introduction to Computer Science' }))
    await tab('Learn')
    await press(page.getByRole('link', { name: 'Start Learning Session' }))
    const progress = page.getByRole('region', { name: 'Learning session progress' })
    const active = progress.locator('[aria-current=step]')
    await page.getByText('Run ON').first().waitFor()
    assert.match(await active.innerText(), /Lesson/)
    assert.equal(await page.getByRole('region', { name: 'Current flashcard' }).count(), 0)
    await press(page.getByRole('button', { name: /^Run ON/ }))
    await press(page.getByRole('button', { name: /^Run OFF/ }))
    await press(page.getByRole('button', { name: /^Run ON/ }))
    await page.getByRole('radio', { name: 'The program', exact: true }).check()
    await press(page.getByRole('button', { name: 'Check answer', exact: true }))
    await press(page.getByRole('link', { name: /Continue the lesson/ }))
    await page.locator('.term-list').waitFor()
    await press(page.getByRole('link', { name: /Start practice/ }))
    // Deliberately fail the first question. One answer must NEVER finish the lesson.
    await page.getByRole('radio', { name: 'The plastic toy', exact: true }).check()
    await press(page.getByRole('button', { name: 'Check answer', exact: true }))
    await page.getByText('0 of 2 correct in a row').waitFor()
    assert.equal(await page.getByRole('button', { name: /Continue learning/ }).count(), 0)
    await press(page.getByRole('button', { name: /Next question/ }))
    for (const answer of ['Lit', 'Pause']) {
      await page.getByRole('radio', { name: answer, exact: true }).check()
      await press(page.getByRole('button', { name: 'Check answer', exact: true }))
      if (answer === 'Lit') {
        await page.getByText('1 of 2 correct in a row').waitFor()
        await press(page.getByRole('button', { name: /Next question/ }))
      }
    }
    await press(page.getByRole('button', { name: /Continue learning/ }))
    const card = page.getByRole('region', { name: 'Current flashcard' })
    await card.waitFor()
    assert.match(await active.innerText(), /New cards/)
    const bar = progress.getByRole('progressbar', { name: 'Session steps completed' })
    assert.equal(await bar.getAttribute('value'), '1')
    assert.equal(await bar.getAttribute('max'), '5')
    const prompt = await card.getByRole('heading', { level: 2 }).innerText()
    // Back from recall must not expose the practice or lesson, or skip the active card.
    await page.goBack()
    await card.getByRole('button', { name: 'Reveal answer' }).waitFor()
    assert.equal(await card.getByRole('heading', { level: 2 }).innerText(), prompt)
    assert.equal(await page.locator('.term-list,.practice').count(), 0)
    for (let i = 0; i < 4; i++) {
      assert.equal(await card.getByRole('heading', { name: 'Answer', exact: true }).count(), 0)
      await press(card.getByRole('button', { name: 'Reveal answer' }))
      await card.getByRole('heading', { name: 'Answer', exact: true }).waitFor()
      await press(card.getByRole('button', { name: /^Good\b/ }))
      assert.equal(await bar.getAttribute('value'), String(i + 2))
      await widthCheck()
    }
    await page.getByRole('heading', { name: 'Session complete', exact: true }).waitFor()
    assert.equal(await bar.getAttribute('value'), await bar.getAttribute('max'))
    await press(page.getByRole('link', { name: 'Done', exact: true }))
    await page.getByText('1 of 1 lesson done today').waitFor()
    await page.reload()
    await page.getByText('1 of 1 lesson done today').waitFor()
    await page.getByRole('button', { name: /4 card ratings, 3 answers$/ }).waitFor()
    await press(page.getByRole('link', { name: 'Start Learning Session' }))
    await page.getByRole('heading', { name: 'You’re caught up' }).waitFor()
    await press(page.getByRole('link', { name: 'Done', exact: true }))
    // Advance the browser clock, not the database: the real scheduler makes reviews due.
    await page.clock.setFixedTime(new Date('2026-02-12T12:00:00+01:00'))
    await page.reload()
    await page.getByText('0 of 1 lesson done today').waitFor()
    const plan = page.getByLabel('Daily study plan')
    assert.match(await plan.innerText(), /[1-9]\d*\s*Cards due/)
    await press(page.getByRole('link', { name: 'Start Learning Session' }))
    await page.getByRole('link', { name: /Start practice/ }).waitFor()
    assert.match(await active.innerText(), /Lesson/)
    assert.equal(await card.count(), 0, 'Teach the new lesson before recall even on a review day')
  })
})

test(`${engine.name()}: switch to German, solve a lesson and switch back`, async () => {
  const { degreeModules } = JSON.parse(readFileSync('src/content/curriculum.json', 'utf8'))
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
    await page.locator('.course-pill').getByText(course.title, { exact: true }).waitFor()
    // The choice belongs to the page view. The plan of the learner stays.
    await press(language.getByRole('button', { name: 'Deutsch' }))
    const start = page.getByRole('link', { name: 'Lerneinheit starten' })
    await start.waitFor()
    assert.equal(await lang(), 'de')
    await page.locator('.course-pill').getByText(text('title'), { exact: true }).waitFor()
    await widthCheck()
    await press(start)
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
    const card = page.getByRole('region', { name: 'Aktuelle Karteikarte' })
    await card.getByText(text(`units/${unit.id}/cards/0/0`), { exact: true }).waitFor()
    await widthCheck()
    // The choice outlives a new visit. English shows the same progress.
    await page.goto(url + '#/learn')
    await page.reload()
    await page.getByText('Heute 1 von 1 Lektion geschafft').waitFor()
    assert.equal(await lang(), 'de')
    await press(language.getByRole('button', { name: 'English' }))
    await page.getByText('1 of 1 lesson done today').waitFor()
    assert.equal(await lang(), 'en')
    await page.locator('.course-pill').getByText(course.title, { exact: true }).waitFor()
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
      await page.getByRole('link', { name: 'Start Learning Session' }).waitFor()
      // The list of courses appears as well. A search for a lesson asks for all titles.
      const { degreeModules } = JSON.parse(readFileSync('src/content/curriculum.json', 'utf8'))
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
    const { degreeModules } = JSON.parse(readFileSync('src/content/curriculum.json', 'utf8'))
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
    const { degreeModules } = JSON.parse(readFileSync('src/content/curriculum.json', 'utf8'))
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
