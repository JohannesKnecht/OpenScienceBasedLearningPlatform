import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium, webkit } from 'playwright-core'
import { preview } from 'vite'
import { checkOffline, checkStandalone } from './test-offline.mjs'

const base = '/OpenScienceBasedLearningPlatform/'
const server = await preview({ base, preview: { host: '127.0.0.1', port: 4177, strictPort: true } })
const site = 'http://127.0.0.1:4177' + base
const curriculum = JSON.parse(await readFile('src/content/curriculum.json', 'utf8'))

async function checkBrowser(engine, width) {
  const mobile = width < 600
  console.log(engine.name(), width, 'starting Pages catalog checks')
  const browser = await engine.launch({
    executablePath:
      engine === chromium
        ? process.env.CHROME_BIN || '/usr/bin/google-chrome'
        : engine.executablePath(),
  })
  const errors = []
  async function tab() {
    const page = await browser.newPage({
      viewport: { width, height: 844 },
      isMobile: mobile,
      hasTouch: mobile,
    })
    page.setDefaultTimeout(10000)
    page.on('pageerror', (err) => errors.push(err.message))
    page.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.url())
    })
    return page
  }
  async function press(locator) {
    await locator.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    if (mobile) await locator.tap()
    else await locator.click()
  }
  async function browse(page, id, arrow = false) {
    const link = page.locator('a.subject[data-course="' + id + '"]')
    const title = await link.locator('h2').innerText()
    const expected = await link.evaluate((el) => el.href)
    const target = link.locator(arrow ? '.browse span' : '.browse')
    assert.match(await link.locator('.browse').innerText(), /Browse contents/)
    await press(target)
    await page.waitForURL(expected)
    assert.equal(new URL(expected).hash.split('?')[0], '#/courses/' + id)
    await page.getByRole('navigation', { name: 'Course contents' }).waitFor()
    assert.equal(await page.locator('.reader h1').innerText(), title)
    await page.locator('.reader .topic-title').first().waitFor()
  }
  // WebKit caps history writes at 100 per 10 seconds. Each Vue navigation
  // writes twice. Keep independent scenarios in fresh contexts with a maximum
  // of 32 navigations. Every click must succeed on its first attempt.
  async function checkCatalog(exercise) {
    // Once the catalog is open, a tab asks for nothing but the texts of a course.
    const page = await tab()
    await page.goto(site + '#/courses')
    await page.locator('.subject').first().waitFor()
    const before = await page.evaluate(() => JSON.stringify(localStorage))
    const lateAssets = []
    await page.route(/\.(js|css)($|\?)/, (route) => {
      lateAssets.push(route.request().url())
      return route.abort()
    })
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text())
    })
    await exercise(page)
    assert.deepEqual(lateAssets, [])
    assert.equal(await page.evaluate(() => JSON.stringify(localStorage)), before)
    await page.close()
    assert.deepEqual(errors, [])
  }
  try {
    // Serve each earlier catalog document with only files from the proposed Pages artifact.
    await checkCatalog(async (page) => {
      const search = page.getByRole('searchbox', { name: 'Search courses and topics' })
      for (const term of ['CNN', 'RNN', 'LSTM', 'Transformer', 'Forget gate']) {
        await search.fill(term)
        await page.locator('a[data-course="machine-learning"] .browse').waitFor()
      }
      await search.fill('Data Structures')
      await press(page.locator('[data-program=cs-structures] .browse'))
      await page.locator('.chapter').first().waitFor()
      if (mobile) {
        await page.setViewportSize({ width: 320, height: 844 })
        await page.goto(site + '#/courses/module/cs-algorithms')
        // The last course stays on the screen until the texts of the next one have arrived.
        const next = curriculum.degreeModules.find((m) => m.id === 'cs-algorithms')
        await page.getByRole('heading', { level: 1, name: next.title }).waitFor()
        await page.locator('.chapter').nth(18).waitFor()
        // So many open topics would freeze a phone. After a search the button is there.
        const expand = page.getByRole('button', { name: 'Expand all' })
        assert.equal(await expand.count(), 0)
        await page.getByRole('searchbox', { name: 'Search lessons' }).fill('path')
        await press(expand)
        await page.locator('.chapter .explanation').nth(18).waitFor()
        await page.evaluate(() => document.fonts.ready)
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320)
      }
    })
    if (mobile) {
      // Verify deep links to the advanced material on a phone, including actual
      // equation rendering and disclosure of each independent problem.
      for (const [course, lessons] of [
        [
          'machine-learning',
          ['ml-local-filter', 'ml-bptt', 'ml-lstm', 'ml-attention', 'ml-transformer'],
        ],
        ['artificial-intelligence', ['ai-plan-search', 'ai-rl-qlearning']],
      ]) {
        const page = await tab()
        await page.setViewportSize({ width: 320, height: 844 })
        await page.goto(site + '#/courses/' + course + '?lesson=' + lessons[0])
        const before = await page.evaluate(() => JSON.stringify(localStorage))
        if (course === 'machine-learning') {
          const search = page.getByRole('searchbox', { name: 'Search lessons' })
          for (const [term, id] of [
            ['CNN', 'ml-local-filter'],
            ['RNN', 'ml-bptt'],
            ['LSTM', 'ml-lstm'],
            ['Transformer', 'ml-transformer'],
          ]) {
            await search.fill(term)
            await page.locator('#topic-' + id).waitFor()
            assert.equal(await page.locator('#topic-ml-validation').count(), 0)
          }
          await search.clear()
        }
        const tabs = page.getByRole('navigation', { name: 'Course contents' })
        for (const id of lessons) {
          await page.goto(site + '#/courses/' + course + '?lesson=' + id)
          const topic = page.locator('#topic-' + id)
          await topic.locator('.material .steps').waitFor()
          assert.equal(await topic.locator('.topic-title').getAttribute('aria-expanded'), 'true')
          assert.equal(
            await topic.locator('.card').count(),
            curriculum.lessons.find((l) => l.id === id).definitions.length + 1,
          )
          if (course === 'machine-learning') assert((await topic.locator('.katex').count()) > 0, id)
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320, id)
          await press(tabs.getByRole('link', { name: /^Exercises/ }))
          await topic.locator('.questions article').last().waitFor()
          assert.equal(await topic.locator('.questions article').count(), 6)
          await press(topic.locator('.questions summary').last())
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320, id)
        }
        assert.equal(await page.evaluate(() => JSON.stringify(localStorage)), before)
        await page.close()
        assert.deepEqual(errors, [])
      }
    }
    for (let start = 0; start < curriculum.courses.length; start += 16) {
      await checkCatalog(async (page) => {
        for (const [i, course] of curriculum.courses.slice(start, start + 16).entries()) {
          await browse(page, course.id, i % 2 === 1)
          await press(page.getByRole('link', { name: '← Subjects', exact: true }))
          await page.waitForURL(site + '#/courses')
        }
      })
    }
    await checkCatalog(async (page) => {
      const field = page.getByRole('link', { name: 'Computer Science', exact: true })
      await press(field)
      await page.waitForURL(site + '#/courses?field=field-cs')
      await browse(page, 'computer-science', true)
      await page.goBack()
      await page.waitForURL(site + '#/courses?field=field-cs')
      for (const [name, path] of [
        ['How topics connect', 'graph'],
        ['Why the app works this way', 'method'],
        ['Save my progress', 'backup'],
      ]) {
        await press(page.getByRole('button', { name: 'Menu', exact: true }))
        await press(page.locator('.menu').getByRole('link', { name, exact: true }))
        await page.waitForURL(site + '#/' + path)
      }
      await press(page.getByRole('link', { name: '← Start page' }))
      await page.waitForURL(site + '#/learn')
      await press(page.getByRole('link', { name: 'Choose another subject' }))
      await page.waitForURL(site + '#/courses')
    })
    const fields = curriculum.tracks.filter((track) => track.tags.includes('first-semester'))
    assert.equal(fields.length, 14)
    for (let start = 0; start < fields.length; start += 8) {
      await checkCatalog(async (page) => {
        for (const field of fields.slice(start, start + 8)) {
          await press(page.locator('a[data-field="' + field.id + '"]'))
          await page.waitForURL(site + '#/courses?field=' + field.id)
          assert.deepEqual(
            await page
              .locator('a.subject[data-course]')
              .evaluateAll((links) => links.map((link) => link.dataset.course).sort()),
            [
              ...field.courseIds,
              ...curriculum.degreeModules.filter((m) => m.fieldId === field.id).map((m) => m.id),
            ].sort(),
          )
          if (field.id !== 'field-school') {
            assert.match(await page.locator('.term h4.eyebrow').first().innerText(), /semester 1$/i)
            const ids = await page
              .locator('.term')
              .first()
              .locator('a.subject')
              .evaluateAll((links) => links.map((a) => a.dataset.course))
            assert.deepEqual(
              ids,
              field.courseIds.filter((id) => field.semesters[id] === 1),
            )
          }
          await browse(page, field.courseIds[0], true)
          await press(page.getByRole('link', { name: '← Subjects', exact: true }))
          await page.waitForURL(site + '#/courses?field=' + field.id)
          await press(page.getByRole('link', { name: 'All programs', exact: true }))
          await page.waitForURL(site + '#/courses')
        }
      })
    }
    const taught = curriculum.degreeModules.filter((m) => m.units)
    for (const field of fields) {
      const courses = taught.filter((m) => m.fieldId === field.id)
      if (!courses.length) continue
      await checkCatalog(async (page) => {
        await press(page.locator('a[data-field="' + field.id + '"]'))
        await page.locator('.program article[data-program]').first().waitFor()
        const entries = await page
          .locator('.program article[data-program]')
          .evaluateAll((nodes) =>
            nodes.map((el) => [el.dataset.program, el.querySelector('a').hash]),
          )
        for (const m of courses)
          assert(
            entries.some(([id, href]) => id === m.id && href === '#/courses/module/' + m.id),
            m.id,
          )
        // Each subject must have a real synthesis task, including the school track.
        const assessed = courses.find((m) => m.challenges?.length)
        assert(assessed, field.id)
        for (const course of new Set([courses[0], courses.at(-1), assessed])) {
          await press(page.locator('[data-program="' + course.id + '"] .browse'))
          await page.waitForURL(site + '#/courses/module/' + course.id)
          assert.equal(await page.locator('h1.page-title').innerText(), course.title)
          const units = page.locator('.chapter')
          assert.equal(await units.count(), course.units.length)
          const filter = page.getByRole('searchbox', { name: 'Search lessons' })
          await filter.fill(course.units[0].title)
          await press(units.first().locator('.topic-title'))
          await units.first().locator('.explanation').waitFor()
          await filter.clear()
          assert.equal(await units.count(), course.units.length)
          if (course.units[0].tutorial) {
            const worked = units.first().locator('.walkthrough')
            assert.equal(
              await worked.locator('.reason').count(),
              course.units[0].tutorial.steps.length,
            )
            await press(worked.getByRole('button', { name: /Hide steps/ }))
            assert.equal(await worked.locator('.reason').count(), 0)
            await press(worked.getByRole('button', { name: 'Show all steps' }))
            await worked.getByRole('heading', { name: 'Check the result' }).waitFor()
          }
          await press(units.last().locator('.topic-title'))
          await units.last().locator('.explanation').waitFor()
          const tabs = page.getByRole('navigation', { name: 'Course contents' })
          await press(tabs.getByRole('link', { name: /^Exercises/ }))
          await press(units.first().locator('.topic-title'))
          await press(units.first().getByRole('button', { name: 'I don’t know yet' }).first())
          await page.locator('.reasoning').waitFor()
          await press(tabs.getByRole('link', { name: /^Flashcards/ }))
          // A long course opens one topic at a time, because so many open ones would freeze a phone.
          const short = course.units.length < 40
          const expand = page.getByRole('button', { name: 'Expand all' })
          assert.equal(await expand.count(), Number(short), course.id)
          await press(short ? expand : units.last().locator('.topic-title'))
          assert.equal(
            await page.locator('.units .card').count(),
            short
              ? course.cards.length + course.units.reduce((n, u) => n + u.cards.length, 0)
              : course.units.at(-1).cards.length,
          )
          await press(page.locator('.units .card summary').last())
          await page.locator('.units .card .answer').last().waitFor()
          await press(tabs.getByRole('link', { name: /^Challenges/ }))
          await press(page.getByRole('button', { name: 'Show worked solution' }))
          await page.locator('.comparison').waitFor()
          assert(
            await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
            course.id,
          )
          if (course.challenges) {
            await press(page.getByRole('button', { name: /^Final problem in / }))
            const dialog = page.getByRole('dialog')
            for (const part of [1, 2, 3, 4]) {
              await press(dialog.getByRole('button', { name: 'Show solution for part ' + part }))
            }
            assert.equal(await dialog.getByRole('checkbox').count(), 4)
            await press(dialog.getByRole('button', { name: 'Close', exact: true }))
          }
          await press(page.locator('.module-page .back'))
          await page.waitForURL(site + '#/courses?field=' + field.id)
        }
      })
    }
    console.log(
      engine.name(),
      'checked',
      taught.length,
      'course links and first and last readers by field',
    )
    // A cached index can still point at an expired entry script on a fresh visit.
    const stale = await tab()
    const entry = /\/assets\/index-[\w-]+\.js$/
    let attempts = 0
    await stale.route(entry, (route) => (++attempts === 1 ? route.abort() : route.continue()))
    const hash = '#/courses/computer-science?view=flashcards'
    await stale.goto(site + hash, { waitUntil: 'commit' })
    await stale
      .locator('.reader a[aria-current="page"]')
      .filter({ hasText: 'Flashcards' })
      .waitFor()
    assert.equal(new URL(stale.url()).hash, hash)
    assert.equal(attempts, 2)
    await stale.close()
    const offline = await tab()
    let failures = 0
    await offline.route(entry, (route) => {
      failures++
      return route.abort()
    })
    await offline.goto(site + '#/courses', { waitUntil: 'commit' })
    await offline.getByRole('button', { name: 'try again' }).waitFor()
    assert.equal(failures, 2)
    await offline.close()
    console.log(engine.name(), width, 'checking offline backup and update')
    if (engine === chromium) await checkOffline(browser)
    else await checkStandalone(browser, site)
    assert.deepEqual(errors, [])
    console.log(
      engine.name(),
      width,
      'passed',
      curriculum.courses.length,
      'courses, simulated deployment and stale entry recovery',
    )
  } finally {
    await browser.close()
  }
}
try {
  const browsers = [
    [chromium, 1366],
    [webkit, 390],
  ].filter(
    ([engine]) => !process.env.OSBLP_TEST_ENGINE || engine.name() === process.env.OSBLP_TEST_ENGINE,
  )
  assert(browsers.length, 'Unknown OSBLP_TEST_ENGINE')
  const results = await Promise.allSettled(
    browsers.map(([engine, width]) => checkBrowser(engine, width)),
  )
  const failed = results.filter((result) => result.status === 'rejected')
  if (failed.length)
    throw new AggregateError(
      failed.map((result) => result.reason),
      'Pages browser tests failed',
    )
} finally {
  await server.close()
}
