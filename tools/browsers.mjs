import assert from 'node:assert/strict'
import { readFile, realpath } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, sep } from 'node:path'
import { once } from 'node:events'
import { pathToFileURL } from 'node:url'
import { chromium, webkit } from 'playwright-core'

const prefix = '/OpenScienceBasedLearningPlatform/'
const endpoint = '/OSBLP-Content/courses.json'
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain',
  '.md': 'text/plain',
  '.ico': 'image/x-icon',
}

export async function startServer() {
  const root = await realpath('dist')
  const status = process.env.OSBLP_STATUS
  let response, graph, size = 0
  if (status) {
    const source = new URL(status)
    assert.equal(source.origin, 'https://johannesknecht.github.io')
    assert.equal(source.pathname, endpoint)
    const result = await fetch(source, { redirect: 'error', signal: AbortSignal.timeout(15000) })
    assert.equal(result.status, 200)
    assert.match(result.headers.get('content-type') ?? '', /^application\/json\b/i)
    response = await result.text()
    const { courses } = JSON.parse(response)
    size = courses.reduce((n, c) => n + c.lessons.length + (c.later ?? 0), 0)
    if (courses.some(course => course.later)) {
      const result = await fetch(new URL('graph.json', source), { redirect: 'error', signal: AbortSignal.timeout(15000) })
      assert.equal(result.status, 200)
      graph = await result.text()
      JSON.parse(graph)
    }
  }
  const server = createServer(async (req, res) => {
    try {
      const path = new URL(req.url, 'http://127.0.0.1').pathname
      if (path === '/OSBLP-Content/graph.json' && graph) {
        res.writeHead(200, { 'Content-Type': 'application/json' })
        return res.end(graph)
      }
      if (path === endpoint) {
        res.writeHead(response ? 200 : 503, { 'Content-Type': 'application/json' })
        return res.end(response)
      }
      if (!path.startsWith(prefix)) return res.writeHead(404).end()
      const name = decodeURIComponent(path.slice(prefix.length)) || 'index.html'
      const file = await realpath(root + sep + name)
      const mime = types[extname(file)]
      if (!file.startsWith(root + sep) || !mime) return res.writeHead(404).end()
      const bytes = await readFile(file)
      res.writeHead(200, { 'Content-Type': mime, 'X-Content-Type-Options': 'nosniff' })
      res.end(bytes)
    } catch {
      res.writeHead(404).end()
    }
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  return {
    size,
    base: `http://127.0.0.1:${server.address().port}${prefix}`,
    close: () => new Promise(resolve => {
      server.close(resolve)
      server.closeAllConnections()
    }),
  }
}

let stage = 'server'

// Only static assets and explicitly expected anonymous reads may leave a page.
// Keep URLs, request bodies, DOM snapshots and browser messages out of CI logs.
async function monitor(ctx, base, errors, fixture) {
  const local = new URL(base).origin
  ctx.setDefaultTimeout(15000)
  ctx.on('page', page => {
    page.on('pageerror', () => errors.push('script'))
    page.on('popup', () => errors.push('popup'))
    page.on('response', r => {
      const expected = !fixture && !process.env.OSBLP_STATUS &&
        new URL(r.url()).pathname === endpoint && r.status() === 503
      if (r.status() >= 400 && !expected) errors.push('response')
    })
  })
  await ctx.routeWebSocket(/.*/, async socket => {
    errors.push('socket')
    await socket.close()
  })
  await ctx.route('**/*', async route => {
    const req = route.request()
    const { origin, pathname, search } = new URL(req.url())
    if (origin === local && req.method() === 'GET') {
      if (pathname === prefix && (!search || /^\?language=(de|en)$/.test(search))) return route.continue()
      if (pathname.startsWith(prefix + 'assets/') && !search) return route.continue()
      const headers = await req.allHeaders()
      if (!search && !headers.cookie && !headers.authorization && !headers.referer) {
        if (fixture) {
          const result = fixture(pathname)
          if (result) return route.fulfill(result)
        } else if (pathname === endpoint || pathname === '/OSBLP-Content/graph.json') {
          return route.continue()
        }
      }
    }
    errors.push('unexpected request')
    await route.abort()
  })
}

async function checkGraph(page, size) {
  const find = sel => page.locator(sel)
  if (!size) {
    await find('.no-map a[href$="#/courses"]').waitFor()
    return
  }
  stage = 'graph layout'
  const selected = '.graph-node[aria-pressed=true]'
  const checkVisible = async () => {
    await page.waitForFunction(count => {
      const summary = document.querySelector('.graph-heading p')
      const map = document.querySelector('.map-overview')?.getBoundingClientRect()
      const controls = document.querySelector('.zoom-row')?.getBoundingClientRect()
      const legend = document.querySelector('.map-legend')?.getBoundingClientRect()
      const node = document.querySelector('.graph-node[aria-pressed=true]')
      const marker = node?.querySelector('.marker')?.getBoundingClientRect()
      if (!summary?.textContent?.match(/\d+/g)?.includes(String(count)) ||
          !map || !controls || !legend || !marker || !marker.width || !marker.height) return false
      const x = marker.x + marker.width / 2
      const y = marker.y + marker.height / 2
      return map.height > 120 && controls.height < 120 && controls.bottom <= map.top + 1 &&
        map.bottom <= legend.top + 1 && x > map.left && x < map.right && y > map.top && y < map.bottom &&
        node.contains(document.elementFromPoint(x, y)) &&
        document.documentElement.scrollWidth <= innerWidth + 1
    }, size)
  }
  await checkVisible()
  const viewport = page.viewportSize()
  if (viewport.width > 1400) {
    await page.setViewportSize({ width: 1418, height: 745 })
    await checkVisible()
    await page.setViewportSize(viewport)
    await checkVisible()
  }
  stage = 'graph zoom and modes'
  const zoom = find('.zoom-controls button')
  await zoom.nth(1).click()
  await find('.map-overview.is-zoomed').waitFor()
  await zoom.last().click()
  await find('.map-overview.is-zoomed').waitFor({ state: 'detached' })
  for (const index of [1, 2, 0]) {
    const mode = find('.map-mode button').nth(index)
    await mode.click()
    assert.equal(await mode.getAttribute('aria-pressed'), 'true')
    await find(selected).waitFor()
  }
  stage = 'graph keyboard and details'
  await find(selected).press('End')
  await find('.graph-node:focus').waitFor()
  await page.keyboard.press('Enter')
  await find('.path-panel #selected-lesson').waitFor()
  await page.keyboard.press('Escape')
  await find('.path-panel').waitFor({ state: 'detached' })
  await find('.map-legend .locate').click()
  stage = 'graph search'
  const title = await find(selected + ' .full-name').textContent()
  const search = find('.lesson-index input')
  await find('.lesson-index summary').click()
  await find('.lesson-index input:focus').waitFor()
  await search.fill('!'.repeat(200))
  await find('.search-results p').waitFor()
  await search.press('Escape')
  await find('.lesson-index:not([open]) summary:focus').waitFor()
  await find('.lesson-index summary').press('Enter')
  await search.fill(title)
  const result = await find('.index-node strong').first().textContent()
  await search.press('Enter')
  await find('#selected-lesson').waitFor()
  assert.ok((await find('#selected-lesson').textContent()).trim() === result.trim())
  await find('.path-panel .dismiss').click()
  await find('.path-panel').waitFor({ state: 'detached' })
  stage = 'graph modal'
  await find('.graph-page .expand').click()
  await find('dialog[open] .graph-page.expanded').waitFor()
  await checkVisible()
  await page.keyboard.press('Escape')
  await find('.graph-page:not(.expanded)').waitFor()
  assert.equal(await find('dialog[open]').count(), 0)
  stage = 'graph scope'
  const picker = find('.graph-scope select')
  const groups = picker.locator('optgroup')
  if (await groups.count() > 1) {
    await picker.selectOption(await groups.first().locator('option').first().getAttribute('value'))
    await find('.program-graph [data-node]').first().waitFor()
  }
  const course = await groups.last().locator('option').last().getAttribute('value')
  await picker.selectOption(course)
  await page.waitForFunction(value =>
    document.querySelector('.graph-node[aria-pressed=true]')?.dataset.subject === value, course)
  await picker.selectOption('')
  await checkVisible()
}

async function checkCatalogue(page) {
  stage = 'course search and selection'
  const find = sel => page.locator(sel)
  const input = find('.catalog input[type=search]')
  const first = find('.catalog [data-course]').first()
  const title = await first.getAttribute('aria-label')
  await input.fill('!'.repeat(200))
  await first.waitFor({ state: 'detached' })
  await input.fill(title)
  await first.waitFor()
  assert.ok(await first.getAttribute('aria-label') === title)
  await input.clear()
  const toggle = find('.catalog .toggle').first()
  await toggle.click()
  await find('.active-courses button').waitFor()
  await page.reload()
  await input.waitFor()
  if (await find('[data-show-progress]').isVisible()) await find('[data-show-progress]').click()
  await find('.active-courses button').click()
  assert.equal(await toggle.getAttribute('aria-pressed'), 'false')
  await find('#program-tiles a').first().press('Enter')
  await find('#program-tiles a[aria-current=true]').waitFor()
  await find('#program-tiles a[aria-current=true]').click()
  await find('#program-tiles a[aria-current=true]').waitFor({ state: 'detached' })
}

// Standalone protocol exercise. Numeric tokens only, no catalogue or lesson samples.
async function checkRecovery(browser, base, lang, width, height) {
  stage = 'invalid and empty responses'
  const ctx = await browser.newContext({ viewport: { width, height }, locale: lang, reducedMotion: 'reduce' })
  const errors = []
  await ctx.addCookies([{ name: 'probe', value: '1', url: new URL('/', base).href }])
  const label = n => ({ de: String(n), en: String(n) })
  const program = { id: 'p', title: label(0) }
  const rowKey = n => 'x' + n + '__1'
  const courses = Array.from({ length: 3 }, (_, n) => {
    const id = 'x' + n
    const title = label(n + 1)
    const lessons = [{
      id: rowKey(n), title, requires: n === 1 ? [rowKey(0)] : [], minutes: 1, cards: n === 2 ? 0 : 1, locked: n === 2,
    }]
    return { id, title, program, semester: 1, lessons }
  })
  const schemaVersion = 1
  const files = new Map()
  const paths = []
  for (const { id: course, lessons: [{ id, title }] } of courses) {
    const root = endpoint.slice(0, endpoint.lastIndexOf('/') + 1)
    files.set(root + 'plans/' + course + '.json', { schemaVersion, course, lessons: [{ id, title }] })
    const body = {
      text: ['11'], cards: [['12', '13']],
      check: { prompt: '14', answers: ['15'], explanation: '16' },
    }
    const name = root + 'lessons/' + course + '/' + id + '.json'
    if (paths.length < 2) files.set(name, { schemaVersion, course, id, de: body, en: body })
    paths.push('#/play/' + course + '/' + id)
  }
  let catalogue = { contentType: 'application/json', body: '{' }
  let attempts = 0
  await monitor(ctx, base, errors, path => {
    if (path === endpoint) return catalogue
    const json = files.get(path)
    if (!json) return
    if (json.id && ++attempts === 1) return { json: {} }
    return { json }
  })
  const page = await ctx.newPage()
  const find = sel => page.locator(sel)
  const visit = async (hash, selector) => {
    await page.goto(base + '?language=' + lang + hash)
    await find(selector + ', [data-open-progress]').first().waitFor()
    if (await find('[data-open-progress]').isVisible()) await find('[data-open-progress]').click()
    await find(selector).waitFor()
    assert.deepEqual(errors, [])
  }
  try {
    await page.clock.install({ time: new Date('2026-03-28T12:00:00Z') })
    await visit('#/learn', '.hero .promise[role=status]')
    catalogue = { json: { schemaVersion, courses: [] } }
    await find('.hero button.primary').click()
    await find('.hero a.method').waitFor()
    assert.equal(await find('.hero button.primary').count(), 0)
    assert.equal(await find('.workspace-notices a').count(), 3)
    catalogue = { json: { schemaVersion, courses } }
    await page.reload()
    await find('.hero .actions button').first().waitFor()
    await visit('#/graph', '.map-overview')
    await checkGraph(page, courses.length)
    await visit('#/courses', '.catalog')
    await checkCatalogue(page)
    stage = 'unpublished and retry'
    await visit(paths[2], '.catalog [role=alert]')
    assert.equal(attempts, 0)
    await visit(paths[0], '.content-status[role=alert] button')
    assert.equal(attempts, 1)
    await find('.content-status[role=alert] button').click()
    await find('.play .title h1').waitFor()
    assert.equal(attempts, 2)
    stage = 'independent starts and reload'
    for (const index of [1, 0]) {
      await page.goto(base + '?language=' + lang + paths[index])
      await page.waitForURL(url => url.hash === paths[index])
      await page.waitForFunction(title =>
        document.querySelector('.play .title h1')?.textContent?.trim() === title, courses[index].title[lang])
    }
    await page.reload()
    await find('.play .title h1, [data-open-progress]').first().waitFor()
    if (await find('[data-open-progress]').isVisible()) await find('[data-open-progress]').click()
    await find('.play .title h1').waitFor()
    assert.equal(attempts, 4)
    stage = 'cards and exercises'
    await visit('#/courses/' + courses[0].id, '.tabs')
    for (const [view, selector, expected] of [
      ['flashcards', '.cards .card', '13'],
      ['exercises', '.questions article', '16'],
    ]) {
      await find('.tabs a[href*="view=' + view + '"]').click()
      await find('.tabs a[aria-current=page][href*="view=' + view + '"]').waitFor()
      const topic = find('.topic-title').first()
      if (await topic.getAttribute('aria-expanded') !== 'true') await topic.click()
      const entry = find(selector).first()
      const answer = entry.locator('.answer')
      await entry.locator('details > summary').waitFor()
      assert.equal(await answer.isVisible(), false)
      await entry.locator('details > summary').press('Enter')
      await answer.waitFor()
      assert.ok((await answer.textContent()).includes(expected))
    }
    assert.deepEqual(errors, [])
  } finally {
    await ctx.close()
  }
}

async function check(browser, base, lang, width, height, size) {
  stage = 'navigation'
  const ctx = await browser.newContext({ viewport: { width, height }, locale: lang, reducedMotion: 'reduce' })
  const errors = []
  await monitor(ctx, base, errors)
  const page = await ctx.newPage()
  await page.addInitScript(() => {
    window.storageUses = []
    for (const name of ['localStorage', 'sessionStorage', 'indexedDB', 'caches']) {
      const property = Object.getOwnPropertyDescriptor(window, name)
      if (!property?.configurable || !property.get) continue
      Object.defineProperty(window, name, {
        ...property,
        get() {
          window.storageUses.push(name)
          return property.get.call(this)
        },
      })
    }
    for (const method of ['getItem', 'setItem', 'removeItem', 'clear', 'key']) {
      const original = Storage.prototype[method]
      Storage.prototype[method] = function (...args) {
        window.storageUses.push(method)
        return original.apply(this, args)
      }
    }
    const workers = navigator.serviceWorker
    if (workers) {
      const register = workers.register
      workers.register = function (...args) {
        window.storageUses.push('worker')
        return register.apply(this, args)
      }
    }
  })
  const checkPublicView = async () => {
    const uses = await page.evaluate(() => {
      window.dispatchEvent(new Event('pageshow'))
      document.dispatchEvent(new Event('visibilitychange'))
      window.dispatchEvent(new Event('storage'))
      return window.storageUses
    })
    assert.deepEqual(uses, [], 'Browser storage accessed while browsing the catalogue')
  }
  const $ = sel => page.locator(sel)
  const choice = '.hero a[href$="#/courses"]'
  const view = async (name, sel) => {
    await page.waitForURL(url => url.hash.split('?')[0] === '#/' + name)
    await $(sel).first().waitFor({ state: 'visible' })
    await page.evaluate(() => document.fonts.ready.then(() => undefined))
    assert.ok(await page.evaluate(() =>
      document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1
    ), `Horizontal overflow on ${name} at ${width}×${height}`)
    const locale = await $('html').getAttribute('lang')
    const footer = $('.workspace-notices')
    assert.ok(await footer.isVisible())
    for (const hash of [locale, 'privacy-' + locale]) {
      const selector = 'a[href="/OSBLP-Content/impressum.html#' + hash + '"]'
      assert.ok(await footer.locator(selector).isVisible())
      assert.equal(await $('.menu .list ' + selector).count(), 1)
    }
    assert.equal((await footer.locator('a').first().innerText()).trim(),
      locale === 'de' ? 'Impressum' : 'Legal notice')
    assert.deepEqual(errors, [])
  }
  const menu = async (name, sel) => {
    await $('.menu > button').click()
    assert.ok(await $('.menu .list a[href^="/OSBLP-Content/impressum.html#"]').first().isVisible())
    await $(`.menu .list a[href$="#/${name}"]`).click()
    await view(name, sel)
  }
  try {
    await page.goto(`${base}?language=${lang}`)
    await view('learn', '.hero h1')
    await checkPublicView()
    let resume
    const hold = new Promise(resolve => { resume = resolve })
    const delay = async route => { await hold; await route.fallback() }
    await page.route('**' + endpoint, delay)
    try {
      const requested = page.waitForRequest(r => new URL(r.url()).pathname === endpoint)
      await page.reload({ waitUntil: 'domcontentloaded' })
      await requested
      await $('.opening').waitFor()
      assert.equal(await $('.opening').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(255, 255, 255)')
      assert.equal(await $('.opening .fallback').isVisible(), false)
      assert.equal(await $('.opening a:visible').count(), 0)
      assert.deepEqual(await $('.opening').boundingBox(), { x: 0, y: 0, width, height })
    } finally {
      resume()
    }
    await view('learn', '.hero h1')
    assert.equal(await $('.opening').count(), 0)
    await page.unroute('**' + endpoint, delay)
    assert.equal(await $('html').getAttribute('lang'), lang)
    assert.equal((await $('#stats-heading').innerText()).trim(),
      lang === 'de' ? 'Lernstatistik' : 'Learning stats')
    assert.equal((await $(choice).innerText()).trim(),
      lang === 'de' ? 'Kurs auswählen' : 'Choose a course')
    assert.equal(await $('.workspace-notices a').count(), 3)
    await $('.today a[href$="#/how"]').click()
    await view('how', '#how-heading')
    assert.equal(await $('.methods li').count(), 4)
    assert.equal(await $('.methods li .eyebrow').first().innerText().then(s => s.toLowerCase()),
      lang === 'de' ? 'wissensgraph' : 'knowledge graph')
    for (const tip of await $('.methods details').all()) {
      await tip.locator('summary').click()
      await tip.locator('p').waitFor()
    }
    await checkPublicView()
    await page.reload()
    await view('how', '.methods .evidence')
    await $('.methods a[href$="#/learn"]').click()
    await view('learn', '.hero')
    await menu('how', '#how-heading')
    await $('.methods a[href$="#/learn"]').click()
    await view('learn', '.hero')
    await $(choice).click()
    await view('courses', 'input[type=search]')
    await checkPublicView()
    await page.reload()
    await view('courses', 'input[type=search]')
    await checkPublicView()
    assert.equal(await $('html').getAttribute('lang'), lang)
    if (size) await checkCatalogue(page)
    stage = 'calendar and backup'
    await menu('can', '.calendar')
    assert.ok(await page.evaluate(() => window.storageUses.includes('getItem')))
    await menu('courses', 'input[type=search]')
    await menu('backup', '[data-export]')
    assert.ok(await $('[data-export]').isEnabled())
    {
      const [file] = await Promise.all([
        page.waitForEvent('download'),
        $('[data-export]').click(),
      ])
      assert.equal(await file.failure(), null)
      assert.match(file.suggestedFilename(), /\.json$/i)
      assert.equal(JSON.parse(await readFile(await file.path(), 'utf8')).format, 'osblp-1')
    }
    await menu('graph', 'main h1')
    await checkGraph(page, size)
    stage = 'language toggle'
    await menu('courses', 'input[type=search]')
    const other = lang === 'de' ? 'en' : 'de'
    await $(`.language-toggle [lang="${other}"]`).click()
    await $(`html[lang="${other}"] input[type=search]`).waitFor()
    await view('courses', 'input[type=search]')
    assert.equal(new URL(page.url()).searchParams.get('language'), other)
    await checkPublicView()
    await page.goto(base + '#/can')
    await view('can', '[data-open-progress]')
    await checkPublicView()
    await $('[data-open-progress]').click()
    await view('can', '.calendar')
    assert.ok(await page.evaluate(() => window.storageUses.includes('getItem')))
    assert.deepEqual(errors, [])
  } finally {
    await ctx.close()
  }
}

async function main() {
  const server = await startServer()
  try {
    for (const engine of [chromium, webkit]) {
      const browser = await engine.launch()
      try {
        const disabled = await browser.newContext({ javaScriptEnabled: false })
        try {
          const page = await disabled.newPage()
          await page.goto(server.base)
          assert.equal(await page.locator('.opening a[href^="/OSBLP-Content/impressum.html"]:visible').count(), 2)
        } finally {
          await disabled.close()
        }
        for (const lang of ['de', 'en']) {
          for (const [width, height] of [[360, 640], [1440, 900]]) {
            console.log('Testing', engine.name(), lang, width, height)
            await check(browser, server.base, lang, width, height, server.size)
            await checkRecovery(browser, server.base, lang, width, height)
            console.log('OK', engine.name(), lang, width, height)
          }
        }
      } finally {
        await browser.close()
      }
    }
  } finally {
    await server.close()
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    const line = error?.stack?.match(/browsers\.mjs:(\d+):/)?.[1]
    console.error('Browser check failed', stage, 'line', line ?? '?')
    process.exitCode = 1
  })
}
