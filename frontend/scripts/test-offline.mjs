import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { copyFile, mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { preview } from 'vite'
import { curriculum, smallCS } from './questions.mjs'

const base = '/OpenScienceBasedLearningPlatform/'
const progress = (page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('osblp.learning.progress.v1')))
const ideas = async (page) => (await progress(page)).ideas
const hash = (data) => 'sha256-' + createHash('sha256').update(data).digest('base64')
const texts = /<script type="application\/json" id="content-[a-f0-9]+\.json">[^<]*<\/script>/g
/** The download is the app of the release and the texts of the chosen courses. */
async function checkDownload(file, app) {
  const html = await readFile(file, 'utf8')
  assert(html.match(texts)?.length, 'The file holds the texts of the chosen courses')
  assert.equal(hash(html.replace(texts, '').replace(' data-language="en"', '')), hash(app))
}
async function openBackup(page) {
  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  await page.getByRole('link', { name: 'Save my progress', exact: true }).click()
}
async function choose(page, site, course) {
  await page.goto(site + '#/courses/module/' + course)
  await page.getByRole('button', { name: 'Add to study plan', exact: true }).click()
  await page.goto(site + '#/backup')
}

export async function checkOffline(browser) {
  // Start one release back, then replace it with the real production artifact.
  // Never edit dist or rely on GitHub, external endpoints or a proxy.
  const worker = await readFile('dist/offline-worker.js', 'utf8')
  const app = await readFile('dist/offline.html', 'utf8')
  const previous = app.replace('<head>', '<head><meta name="previous-release">')
  const olderWorker = worker.replace(hash(app), hash(previous))
  assert.notEqual(worker, olderWorker)
  let deployed = 'previous'
  let disconnected = false
  const server = await preview({
    base,
    preview: { host: '127.0.0.1', port: 4191, strictPort: true },
    plugins: [
      {
        name: 'previous-release',
        configurePreviewServer(server) {
          server.middlewares.use((req, res, next) => {
            // Browser download managers can bypass simulated offline mode.
            if (disconnected) {
              req.destroy()
              return
            }
            if (deployed === 'latest') return next()
            if (req.url === base + 'offline-worker.js') {
              res.setHeader('content-type', 'text/javascript')
              res.end(
                deployed === 'previous'
                  ? olderWorker
                  : worker.replace(hash(app), hash('incomplete')),
              )
            } else if (req.url === base + 'offline.html') {
              res.setHeader('content-type', 'text/html')
              res.end(previous)
            } else next()
          })
        },
      },
    ],
  })
  const site = 'http://127.0.0.1:4191' + base
  const context = await browser.newContext({ viewport: { width: 320, height: 800 } })
  context.setDefaultTimeout(25000)
  const dir = await mkdtemp(join(tmpdir(), 'osblp-offline-'))
  const errors = []
  context.on('page', (page) => page.on('pageerror', (err) => errors.push(err.message)))
  try {
    console.log('Offline: install previous app shell')
    const first = await context.newPage()
    // Ordinary local and privately hosted builds must never auto-install.
    await first.goto(site + '#/backup')
    await first.getByText('Download offline app').waitFor()
    assert.equal(
      await first.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length),
      0,
    )
    const direct = first.waitForEvent('download')
    await first.getByRole('button', { name: 'Download offline app' }).click()
    await checkDownload(await (await direct).path(), previous)
    await choose(first, site, 'cs-pipelines')
    // An earlier version of the app taught one lesson outside of the plan. Its questions get saved as well.
    const lesson = smallCS ? 'bio-cell' : 'program'
    const idea = smallCS ? 'biology:bio-cell' : 'computer-science:program'
    await first.evaluate((lesson) => {
      const state = JSON.parse(localStorage.getItem('osblp.learning.progress.v1'))
      const before = new Date(Date.now() - 3 * 86_400_000).toISOString()
      delete state.ideas
      state.skillProgress[lesson] = {
        state: 'mastered',
        masteryCount: 1,
        masteryAchievedAt: before,
        reviewDueAt: new Date().toISOString(),
        reviewCount: 0,
        lastAssessedAt: before,
      }
      localStorage.setItem('osblp.learning.progress.v1', JSON.stringify(state))
      localStorage.setItem(
        'osblp.flashcards.schedule.v1',
        JSON.stringify({ ['fact-' + lesson]: { streak: 1, dueAt: Date.now() - 1 } }),
      )
    }, lesson)
    await first.evaluate(async () => {
      await caches.open('another-project-cache')
      await caches.open('osblp-public-shell:' + location.origin + '/unrelated/:earlier')
    })
    await context.addInitScript(() => {
      document.addEventListener(
        'readystatechange',
        () => document.documentElement.setAttribute('data-offline-preview', ''),
        { once: true },
      )
    })
    await first.reload()
    await first.getByText(/Ready offline/).waitFor()
    assert.equal(
      await first.evaluate(async () => {
        const registration = await Promise.race([
          navigator.serviceWorker.ready,
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error('Service worker not ready')), 25000),
          ),
        ])
        return registration.scope
      }),
      site,
    )
    await first.close()
    disconnected = true
    await context.setOffline(true)

    console.log('Offline: open new tab and resume persisted state')
    // Start from a new tab, change the study plan offline and reload twice.
    const page = await context.newPage()
    const result = await page.goto(site + '#/courses/module/cs-pipelines')
    assert(result?.fromServiceWorker())
    assert.equal(await page.locator('meta[name=previous-release]').count(), 1)
    await page.locator('.chapter').first().waitFor()
    const save = async (label, name) => {
      const file = join(dir, name)
      const download = page.waitForEvent('download')
      await page.getByText(label, { exact: true }).click()
      await (await download).saveAs(file)
      return file
    }
    await page.goto(site + '#/backup')
    await page.getByText(/Ready offline/).waitFor()
    await checkDownload(await save('Download offline app', 'OSBLP.html'), previous)
    await page.goto(site + '#/courses/module/cs-pipelines')
    await page.locator('.preparation > summary').click()
    await page.getByRole('button', { name: 'Add course with all prerequisites' }).click()
    await page.getByText('Full path added to your study plan.').waitFor()
    const plan = (await progress(page)).selectedModules
    assert(plan.includes('cs-pipelines') && plan.includes('cs-number-systems'))
    await page.reload()
    await page.locator('.chapter').first().waitFor()
    assert.deepEqual((await progress(page)).selectedModules, plan)
    await page.getByRole('link', { name: 'Today', exact: true }).click()
    // The round starts with a question about the earlier lesson and keeps the answer without a connection.
    await page.getByRole('button', { name: 'Start', exact: true }).click()
    const bank = curriculum.assessments.find((row) => row.id === lesson + '-review-check')
    await page.getByRole('radio', { name: bank.items[0].correctAnswer, exact: true }).check()
    await page.getByRole('button', { name: 'Check answer', exact: true }).click()
    await page
      .getByText(smallCS ? 'This was: Where a cell begins' : 'This was: What is a program?')
      .waitFor()
    const dates = await ideas(page)
    assert.deepEqual(Object.keys(dates), [idea])
    assert.equal(dates[idea].asked, 1)
    assert(dates[idea].gap > 1)
    await page.reload()
    await page.getByRole('progressbar', { name: 'This round' }).waitFor()
    assert.deepEqual(await ideas(page), dates)
    await page.getByRole('link', { name: 'Close' }).click()
    // A course outside of the plan is not saved, but the pages that do not need it show no message about it.
    await page.getByRole('button', { name: 'Menu', exact: true }).waitFor()
    await page.goto(site + '#/courses/module/ee-two-port')
    const alert = page.getByRole('alert').filter({ hasText: 'could not be loaded' })
    await alert.waitFor()
    await openBackup(page)
    assert.equal(await alert.count(), 0)
    // The courses that the plan gained without a connection are not saved yet.
    await page.getByText(/Some courses in your study plan still need a connection/).waitFor()
    await page.getByText('Download offline app', { exact: true }).click()
    await page.getByText(/Offline copy unavailable. Connect to the site/).waitFor()
    console.log('Offline: export backup')
    const backup = await save('Save a file', 'progress.json')
    const snapshot = JSON.parse(await readFile(backup, 'utf8'))
    assert.deepEqual(snapshot.learning.selectedModules, plan)
    assert.deepEqual(snapshot.learning.ideas, dates)

    const missed = await page.evaluate(async () => {
      const tests = [
        ['../another-project/'],
        ['./private.json'],
        ['./?query=private'],
        ['./offline.html?private'],
        ['./offline.html', { method: 'POST' }],
        ['./offline.html', { headers: { authorization: 'test' } }],
      ]
      return Promise.all(
        tests.map(([url, opts]) =>
          fetch(url, opts).then(
            () => false,
            () => true,
          ),
        ),
      )
    })
    assert(missed.every(Boolean))
    const unrelated = await context.newPage()
    await assert.rejects(unrelated.goto(site + '?private=1'))
    await unrelated.close()

    disconnected = false
    await context.setOffline(false)
    // A successful deployment replaces only this app cache. The existing
    // session keeps its document until navigation, including its hash route.
    const update = async (target) => {
      await page.evaluate(async () => {
        const registration = await Promise.race([
          navigator.serviceWorker.ready,
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error('Service worker not ready')), 25000),
          ),
        ])
        window.offlineUpdate = null
        registration.addEventListener(
          'updatefound',
          () => {
            const candidate = registration.installing
            candidate.addEventListener('statechange', () => {
              window.offlineUpdate = candidate.state
            })
          },
          { once: true },
        )
        await Promise.race([
          registration.update(),
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error('Service worker update hung')), 25000),
          ),
        ])
      })
      await page.waitForFunction((state) => window.offlineUpdate === state, target)
    }
    console.log('Offline: activate the next release')
    deployed = 'latest'
    await update('activated')
    assert.equal(await page.locator('meta[name=previous-release]').count(), 1)
    await page.reload()
    await page.getByText('Download offline app').waitFor()
    assert.equal(await page.locator('script[type=module][src]').count(), 1)
    await page.getByText(/Ready offline/).waitFor()
    const keys = await page.evaluate(async () => {
      const names = await caches.keys()
      const urls = []
      for (const name of names) {
        for (const request of await (await caches.open(name)).keys()) urls.push(request.url)
      }
      return { names, urls }
    })
    // Beside the app, the cache holds only the texts of the learner's courses.
    const saved = keys.urls.filter((url) => url !== site + 'offline.html')
    assert.equal(keys.urls.length, saved.length + 1)
    assert(saved.length > 0 && saved.length < 40, `${saved.length} saved texts`)
    for (const url of saved) assert.match(url, /\/assets\/content-[a-f0-9]+\.json$/)
    assert.equal(keys.names.length, 4)
    assert(
      keys.names.includes('osblp-public-shell:' + new URL(site).origin + '/unrelated/:earlier'),
    )
    assert(keys.names.includes('another-project-cache'))
    assert(keys.names.some((name) => name.endsWith(hash(app))))
    // If a CDN supplies a mismatched release the previous copy must survive.
    deployed = 'incomplete'
    await update('redundant')
    assert((await page.evaluate(() => caches.keys())).some((name) => name.endsWith(hash(app))))
    disconnected = true
    await context.setOffline(true)
    await page.goto(site + 'index.html#/courses/computer-science?view=flashcards')
    await page.locator('.reader a[aria-current="page"]').filter({ hasText: 'Flashcards' }).waitFor()
    assert.equal(await page.locator('meta[name=previous-release]').count(), 0)
    assert.equal(await page.locator('script[type=module][src]').count(), 0)
    assert.deepEqual((await progress(page)).selectedModules, plan)
    assert.deepEqual(await ideas(page), dates)
    await page.goto(site + '?refresh=1700000000000#/backup')
    await page.getByText(/Ready offline/).waitFor()
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320)
    assert.deepEqual(errors, [])
    console.log('Offline tabs, cache scope, updates, a round and file downloads passed')
  } finally {
    await context.close()
    await server.close()
    await rm(dir, { recursive: true, force: true })
  }
}

// Open the download from disk, with no server, worker or previous browser data.
export async function checkStandalone(browser, site) {
  const visit = await browser.newPage({ viewport: { width: 320, height: 800 } })
  await choose(visit, site, 'cs-pipelines')
  const download = visit.waitForEvent('download')
  await visit.getByRole('button', { name: 'Download offline app' }).click()
  const copy = await (await download).path()
  await checkDownload(copy, await readFile('dist/offline.html', 'utf8'))
  const page = await browser.newPage({ viewport: { width: 320, height: 800 } })
  page.setDefaultTimeout(25000)
  const network = []
  const errors = []
  const dir = await mkdtemp(join(tmpdir(), 'osblp-backup-'))
  const app = pathToFileURL(join(dir, 'OSBLP.html')).href
  await copyFile(copy, join(dir, 'OSBLP.html'))
  await visit.close()
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) network.push(r.url())
  })
  page.on('pageerror', (error) => errors.push(error.message))
  try {
    await page.route(/^https?:/, (route) => route.abort('internetdisconnected'))
    await page.goto(app + '#/courses/module/cs-pipelines')
    await page.locator('.preparation > summary').click()
    await page.getByRole('button', { name: 'Add course with all prerequisites' }).click()
    await page.getByText('Full path added to your study plan.').waitFor()
    const plan = (await progress(page)).selectedModules
    await openBackup(page)
    await page.getByText(/not every browser keeps it/).waitFor()
    assert.equal(await page.getByText('Send myself a link').count(), 0)
    const saved = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Save a file' }).click()
    const backup = join(dir, 'backup.json')
    await (await saved).saveAs(backup)
    assert.deepEqual(JSON.parse(await readFile(backup, 'utf8')).learning.selectedModules, plan)
    await page.evaluate(() => localStorage.clear())
    await page.reload()
    await page.getByText(/not every browser keeps it/).waitFor()
    // A link would lead to the website and never to this file.
    await page.getByText('Choose the file that you have saved.').waitFor()
    assert(!(await progress(page))?.selectedModules?.length)
    await page.locator('input[type=file]').setInputFiles(backup)
    await page.getByRole('heading', { name: 'Your progress is back.' }).waitFor()
    await page.getByRole('link', { name: 'Go on' }).click()
    await page.waitForURL(app + '#/learn')
    await page.reload()
    assert.deepEqual((await progress(page)).selectedModules, plan)
    await page.goto(app + '#/courses/module/anatomy')
    await page.getByRole('alert').filter({ hasText: 'does not contain the course' }).waitFor()
    assert.deepEqual(network, [])
    assert.deepEqual(errors, [])
    console.log('Single HTML download, local backup and restore passed with networking off')
  } finally {
    await page.close()
    await rm(dir, { recursive: true, force: true })
  }
}
