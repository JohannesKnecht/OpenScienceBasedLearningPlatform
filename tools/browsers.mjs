import assert from 'node:assert/strict'
import { readFile, realpath } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, sep } from 'node:path'
import { once } from 'node:events'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { spawnSync } from 'node:child_process'
import { catalogBytes, courseIndexBytes, graphBytes, indexRequestTimeoutMs, lessonBytes, placementBytes } from '../src/lib/catalogLimits.ts'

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

const site = new URL(prefix, 'https://johannesknecht.github.io')
const graphIndex = '/OSBLP-Content/graph.json'
const placementIndex = '/OSBLP-Content/placement.json'
const rootPath = '/OSBLP-Content/'
const idPattern = /^[a-z0-9][a-z0-9_-]{0,79}$/

// The browser uses its ordinary same-origin requests. Relay only reviewed routes,
// anonymously and without forwarding headers. Keep the original bytes in memory
// for this run, never in the release tree, a cross-run cache or a report.
function limitFor(path) {
  if (path === endpoint) return catalogBytes
  if (path === graphIndex) return graphBytes
  if (path === placementIndex) return placementBytes
  if (/^\/OSBLP-Content\/(?:plans|previews)\/[a-z0-9][a-z0-9_-]{0,79}\.json$/.test(path)) return courseIndexBytes
  if (/^\/OSBLP-Content\/lessons\/[a-z0-9][a-z0-9_-]{0,79}\/[a-z0-9][a-z0-9_-]{0,79}\.json$/.test(path)) return lessonBytes
  return 0
}

async function readPublic(path, limit) {
  const response = await fetch(new URL(path, site), {
    redirect: 'error', credentials: 'omit', referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(path === endpoint || path === graphIndex ? indexRequestTimeoutMs : 7500),
  })
  const type = response.headers.get('content-type')
  assert.ok(response.status === 200 && /^application\/json(?:;|$)/i.test(type))
  const chunks = []
  for await (const chunk of response.body) {
    limit -= chunk.byteLength
    assert.ok(limit >= 0)
    chunks.push(chunk)
  }
  return { type, bytes: Buffer.concat(chunks) }
}

export async function startServer() {
  const root = await realpath('dist')
  const cache = new Map()
  const server = createServer(async (req, res) => {
    try {
      if (req.method !== 'GET') return res.writeHead(405).end()
      const { pathname: path, search } = new URL(req.url, 'http://127.0.0.1')
      const limit = limitFor(path)
      if (limit && !search) {
        if (!cache.has(path)) cache.set(path, readPublic(path, limit))
        const data = await cache.get(path)
        res.writeHead(200, { 'Content-Type': data.type, 'Cache-Control': 'no-store' })
        return res.end(data.bytes)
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
      res.writeHead(502).end()
    }
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  return {
    base: `http://127.0.0.1:${server.address().port}${prefix}`,
    close: () => new Promise(resolve => {
      server.close(resolve)
      server.closeAllConnections()
    }),
  }
}

// Opening a catalogue may never cause background downloads of lesson bodies.
async function monitor(ctx, base, errors) {
  const origin = new URL(base).origin
  const allowed = new Set([endpoint])
  const requested = new Set()
  const late = new Set()
  const lost = new Set()
  ctx.setDefaultTimeout(20000)
  ctx.on('page', page => {
    page.on('pageerror', () => errors.push('script'))
    page.on('crash', () => errors.push('crash'))
    page.on('popup', () => errors.push('popup'))
    page.on('response', r => {
      if (r.status() >= 300) errors.push('response')
    })
  })
  await ctx.routeWebSocket(/.*/, async socket => {
    errors.push('socket')
    await socket.close()
  })
  await ctx.route('**/*', async route => {
    const req = route.request()
    const url = new URL(req.url())
    if (url.origin === origin && req.method() === 'GET') {
      if (url.pathname === prefix && (!url.search || /^\?language=(de|en)$/.test(url.search))) return route.continue()
      if (url.pathname.startsWith(prefix + 'assets/') && !url.search) return route.continue()
      if (!url.search && allowed.has(url.pathname)) {
        const headers = await req.allHeaders()
        if (!headers.cookie && !headers.authorization && !headers.referer) {
          requested.add(url.pathname)
          if (lost.has(url.pathname)) return route.abort()
          if (late.has(url.pathname)) await new Promise(resolve => setTimeout(resolve, 600))
          return route.continue()
        }
      }
    }
    errors.push('unexpected request')
    await route.abort()
  })
  return { allowed, requested, late, lost }
}

const phrases = {
  en: {
    label: 'AI', notice: 'Written and checked by AI. Mistakes are possible.', more: 'More',
    lessons: 'AI writes and checks the lessons. More about this',
    read: 'Read the explanation first', hide: 'Hide the explanation',
    path: 'This is the app’s own study plan, not a university program. It leads to no degree.',
    subject: 'These courses are for self-study. They are not a university program and do not lead to a degree.',
  },
  de: {
    label: 'KI', notice: 'Von KI geschrieben und geprüft. Fehler sind möglich.', more: 'Mehr dazu',
    lessons: 'KI schreibt und prüft die Lektionen. Mehr dazu',
    read: 'Erst die Erklärung lesen', hide: 'Erklärung ausblenden',
    path: 'Das ist ein eigener Lernplan der App, kein Hochschulstudium. Er führt zu keinem Abschluss.',
    subject: 'Diese Kurse sind zum Selbstlernen gedacht. Sie sind kein Hochschulstudium und führen zu keinem Abschluss.',
  },
}
const textOf = async item => (await item.innerText()).replace(/\s+/g, ' ').trim()
const inSight = item => item.evaluate(node => {
  const { left, top, right, bottom } = node.getBoundingClientRect()
  return right > left && bottom > top && left >= 0 && top >= 0 && right <= innerWidth + 1 && bottom <= innerHeight + 1
})

// The small label stands on every view with a lesson. A tap on it shows the whole sentence.
async function checkLabel(page, lang, place = '') {
  const { label, notice } = phrases[lang]
  const button = page.locator(place + ' .ai-label button').first()
  await button.waitFor()
  await button.scrollIntoViewIfNeeded()
  assert.equal(await textOf(button), label)
  assert.equal(await button.getAttribute('aria-label'), notice)
  const tip = page.locator('.ai-label .tip')
  await button.press('Enter')
  await tip.waitFor()
  assert.equal(await textOf(tip), notice)
  assert.ok(await inSight(tip))
  assert.ok(await page.evaluate(() =>
    document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1))
  await button.press('Escape')
  await tip.waitFor({ state: 'detached' })
}

// The notice stands above the first step. A longer explanation opens there as well. A single
// paragraph is the sentence to keep, so it would give the answer away and has no button.
async function checkStart(page, lang, { text, tutorial, screens }) {
  const say = phrases[lang]
  const notice = page.locator('.play .ai-note')
  assert.equal(await textOf(notice), say.notice + ' ' + say.more)
  assert.ok(await inSight(notice))
  await checkLabel(page, lang, '.play')
  if (!screens?.length) return
  const step = page.locator('.play .screen').first()
  await step.waitFor()
  const [above, below] = [await notice.boundingBox(), await step.boundingBox()]
  assert.ok(above.y + above.height <= below.y)
  const explain = page.locator('.play .explain')
  assert.equal(await explain.count(), Number(Boolean(tutorial || text.length > 1)))
  if (!await explain.count()) return
  assert.ok((await explain.boundingBox()).height >= 44)
  for (const [name, open] of [[say.read, false], [say.hide, true], [say.read, false]]) {
    assert.equal(await textOf(explain), name)
    assert.equal(await explain.getAttribute('aria-expanded'), String(open))
    assert.equal(await page.locator('.play .explanation').isVisible(), open)
    await explain.press('Enter')
  }
  await explain.press('Enter')
}

async function checkSymbol(container, symbols, lesson) {
  const icon = container.locator('svg.lesson-symbol')
  await icon.waitFor()
  const path = await icon.locator('path').getAttribute('d')
  assert.ok(path && await icon.evaluate(item => {
    const { width, height } = item.getBoundingClientRect()
    return width > 0 && height > 0 && item.children.length === 1 &&
      item.firstElementChild.getTotalLength() > 0
  }))
  if (symbols) {
    const ref = symbols.lessons[lesson]
    assert.ok(Number.isInteger(ref) && path === symbols.paths[ref])
  }
}

async function checkGraph(page, size, symbols, lang, courses) {
  const find = sel => page.locator(sel)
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
  const selectedNode = find(selected)
  await checkSymbol(selectedNode, symbols, await selectedNode.getAttribute('data-lesson-id'))
  const viewport = page.viewportSize()
  const pickerLabel = find('.subject-picker')
  if (viewport.width > 900 && await pickerLabel.count()) {
    assert.ok(await pickerLabel.evaluate(label => {
      const icon = label.querySelector('svg').getBoundingClientRect()
      const dropdown = label.querySelector('select').getBoundingClientRect()
      return icon.right + 4 <= dropdown.left && dropdown.height >= 40
    }))
  }
  if (viewport.width > 1400) {
    await page.setViewportSize({ width: 1418, height: 745 })
    await checkVisible()
    await page.setViewportSize(viewport)
    await checkVisible()
  }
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
  await find(selected).press('End')
  await find('.graph-node:focus').waitFor()
  await page.keyboard.press('Enter')
  await find('.path-panel #selected-lesson').waitFor()
  await page.keyboard.press('Escape')
  await find('.path-panel').waitFor({ state: 'detached' })
  await find('.map-legend .locate').click()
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
  await find('.graph-page .expand').click()
  await find('dialog[open] .graph-page.expanded').waitFor()
  await checkVisible()
  await page.keyboard.press('Escape')
  await find('.graph-page:not(.expanded)').waitFor()
  assert.equal(await find('dialog[open]').count(), 0)
  const picker = find('.graph-scope select')
  const groups = picker.locator('optgroup')
  if (await groups.count() > 1) {
    const field = await groups.first().locator('option').first().getAttribute('value')
    await picker.selectOption(field)
    await find('.program-graph [data-node]').first().waitFor()
    const entries = courses.flatMap(course => [course, ...(course.also ?? [])])
      .filter(course => course.program.id === field)
    const program = entries[0]?.program
    const bachelorSemesters = program?.bachelorSemesters
    const terms = [...new Set(entries.map(course => course.semester))].sort((a, b) => a - b)
    const labels = (await find('.program-graph .board h3').allTextContents()).map(s => s.trim())
    if (bachelorSemesters !== undefined) {
      assert.equal(await groups.first().getAttribute('label'), lang === 'de' ? 'Studienwege' : 'Study paths')
      assert.deepEqual(labels, terms.map(term => term <= bachelorSemesters
        ? `Bachelor · Semester ${term}` : `Master · Semester ${term - bachelorSemesters}`))
    } else {
      assert.equal(await groups.first().getAttribute('label'), lang === 'de' ? 'Themenbereiche' : 'Subject areas')
      const expected = program?.school
        ? terms.map(grade => grade === 0 ? (lang === 'de' ? 'Vorschule' : 'Kindergarten')
          : (lang === 'de' ? `Klasse ${grade}` : `Grade ${grade}`))
        : [lang === 'de' ? 'Verfügbare Kurse' : 'Available courses']
      assert.deepEqual(labels, expected)
    }
  }
  const course = await groups.last().locator('option').last().getAttribute('value')
  await picker.selectOption(course)
  await page.waitForFunction(value =>
    document.querySelector('.graph-node[aria-pressed=true]')?.dataset.subject === value, course)
  await picker.selectOption('')
  await checkVisible()
}

async function checkCatalogue(page, lang, courses) {
  const find = sel => page.locator(sel)
  const input = find('.catalog input[type=search]')
  const first = find('.catalog [data-course]').first()
  const count = await find('.program .count [role=status]').innerText()
  assert.equal(Number(count.match(/\d+/)?.[0]), courses.length)
  const fields = new Map(courses.flatMap(course => [course, ...(course.also ?? [])])
    .map(({ program }) => [program.id, !!program.school]))
  for (const [id, school, heading] of [
    ['school', true, lang === 'de' ? 'Schule' : 'School'],
    ['university', false, lang === 'de' ? 'Hochschule' : 'University'],
  ]) {
    const expected = courses.filter(course => !!course.program.school === school)
    const group = find(`.course-group[aria-labelledby="courses-${id}"]`)
    assert.equal(await group.count(), Number(expected.length > 0))
    if (expected.length) {
      const expectedIds = new Set(expected.map(course => course.id))
      assert.equal(await textOf(group.locator('h3')), heading)
      assert.ok((await group.locator('[data-course]').evaluateAll(nodes =>
        nodes.map(node => node.dataset.course))).every(id => expectedIds.has(id)))
    }
    const picker = find(`.subject-group[aria-labelledby="subjects-${id}"]`)
    const subjectCount = [...fields.values()].filter(value => value === school).length
    assert.equal(await picker.count(), Number(subjectCount > 0))
    if (subjectCount) {
      assert.equal(await textOf(picker.locator('h3')), heading)
      assert.equal(await picker.locator('[data-field]').count(), subjectCount)
      assert.ok((await picker.locator('[data-field]').evaluateAll(nodes =>
        nodes.map(node => node.dataset.field))).every(id => fields.get(id) === school))
    }
  }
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
  const selected = await find('#program-tiles a[aria-current=true]').getAttribute('data-field')
  const entries = courses.flatMap(course => [course, ...(course.also ?? [])])
    .filter(course => course.program.id === selected)
  const bachelorSemesters = entries[0]?.program.bachelorSemesters
  if (entries[0]?.program.school) {
    const stages = [...new Set(entries.map(course => course.semester).sort((a, b) => a - b).map(grade =>
      grade < 6 ? (lang === 'de' ? 'Grundschule' : 'Elementary school')
        : grade < 9 ? (lang === 'de' ? 'Mittelstufe' : 'Middle school')
          : (lang === 'de' ? 'Oberstufe' : 'High school')))]
    assert.deepEqual(await find('.program .stage').allTextContents(), stages)
    assert.equal(await find('.path-note').count(), 0)
  } else if (bachelorSemesters !== undefined) {
    assert.equal(await textOf(find('.path-note')), phrases[lang].path)
    const headings = find('.program .stage')
    const bachelor = entries.some(course => course.semester <= bachelorSemesters)
    const master = entries.some(course => course.semester > bachelorSemesters)
    assert.deepEqual(await headings.allTextContents(), [bachelor && 'Bachelor', master && 'Master'].filter(Boolean))
    assert.ok(await find('.program .guide').isVisible())
  } else {
    assert.equal(await textOf(find('.path-note')), phrases[lang].subject)
    assert.equal(await find('.program .stage').count(), 0)
    assert.equal(await textOf(find('#study-fields')), lang === 'de' ? 'Themenbereiche' : 'Subject areas')
    assert.equal((await find('.program .term > .eyebrow').textContent()).trim(), lang === 'de' ? 'Verfügbare Kurse' : 'Available courses')
    assert.equal(await find('.program .guide').count(), 0)
  }
  assert.ok(await find('#program-tiles [data-field]').evaluateAll(tiles =>
    tiles.length > 0 && tiles.every(tile => tile.scrollWidth <= tile.clientWidth + 1)))
  await find('#program-tiles a[aria-current=true]').click()
  await find('#program-tiles a[aria-current=true]').waitFor({ state: 'detached' })
}

async function checkPlacement(page, lang, checkPublicView, offered) {
  const name = lang === 'de' ? 'Einstufungstest' : 'Placement test'
  const link = page.locator('[data-placement-link][href$="#/placement"]')
    .and(page.getByRole('link', { name, exact: true }))
  await link.waitFor()
  await link.press('Enter')
  await page.waitForURL(url => url.hash === '#/placement')
  await page.getByRole('heading', { name, exact: true, level: 1 }).waitFor()
  await page.locator('[data-placement-unavailable], [data-placement-start]').waitFor()
  const start = page.locator('[data-placement-start]')
  const available = await start.isVisible()
  assert.equal(available, offered)
  if (available) {
    assert.ok(await start.isEnabled())
  } else {
    const message = await page.locator('[data-placement-unavailable]').innerText()
    assert.equal(message.trim(), lang === 'de'
      ? 'Für die aktuellen Inhalte noch nicht verfügbar'
      : 'Not yet available for the current content')
  }
  assert.equal(await page.locator('[data-placement-question], [data-placement-result]').count(), 0)
  await checkPublicView()
  await page.locator('.workspace-brand[href$="#/learn"]').press('Enter')
  await page.waitForURL(url => url.hash === '#/learn')
  await link.waitFor()
  await checkPublicView()
}

async function checkGallery(page) {
  const link = page.locator('#program-strip a').last()
  const hash = new URL(await link.getAttribute('href'), page.url()).hash
  await link.press('Enter')
  await page.waitForURL(url => url.hash === hash)
  const field = new URLSearchParams(hash.split('?')[1]).get('field')
  assert.ok(field && await page.locator('#program-tiles [aria-current=true]').getAttribute('data-field') === field)
  await page.locator('.workspace-brand[href$="#/learn"]').press('Enter')
  await page.locator('.hero h1').waitFor()
}

function selectedLesson(course, lesson) {
  assert.ok(idPattern.test(course.id) && idPattern.test(lesson.id))
  return {
    course, lesson,
    preview: rootPath + 'previews/' + course.id + '.json',
    plan: rootPath + 'plans/' + course.id + '.json',
    body: rootPath + 'lessons/' + course.id + '/' + lesson.id + '.json',
    play: '#/play/' + course.id + '/' + lesson.id,
  }
}

// A lesson that changes its height while the page scrolls slips away from the finger that taps it.
async function checkSteady(page, courses, network) {
  const course = courses.reduce((longest, item) => item.lessons.length > longest.lessons.length ? item : longest)
  const { plan, preview } = selectedLesson(course, course.lessons[0])
  network.allowed.add(plan)
  network.allowed.add(preview)
  await page.goto(new URL('#/courses/' + course.id, page.url()).href)
  const published = course.lessons.filter(row => !row.locked)
  await page.locator('[id="topic-' + published.at(-1).id + '"]').waitFor()

  const parents = new Map(courses.flatMap(item => item.lessons.map(row => [row.id, row.requires])))
  const depths = new Map()
  // Measure graph distance from the catalogue independently of the rendered order.
  for (const row of published) {
    const stack = [row.id]
    while (stack.length) {
      const id = stack.at(-1)
      const prerequisites = parents.get(id)
      const pending = prerequisites.find(parent => !depths.has(parent))
      if (pending) {
        stack.push(pending)
      } else {
        depths.set(id, Math.max(0, ...prerequisites.map(parent => depths.get(parent) + 1)))
        stack.pop()
      }
    }
  }
  const ordered = published.toSorted((a, b) => depths.get(a.id) - depths.get(b.id))
  const topics = await page.locator('.reader .topic').evaluateAll(rows => rows.map(row => row.id))
  assert.ok(topics.length === ordered.length && ordered.every((row, i) => topics[i] === 'topic-' + row.id),
    'The lesson list must follow the graph depth and preserve ties')
  const { before, after } = await page.evaluate(async () => {
    const rows = [...document.querySelectorAll('.reader .topic')]
    const heights = () => [document.documentElement.scrollHeight, ...rows.map(row => row.offsetHeight)]
    const before = heights()
    for (const row of rows) {
      row.scrollIntoView({ block: 'center', behavior: 'instant' })
      await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
    }
    return { before, after: heights() }
  })
  assert.ok(before[0] > page.viewportSize().height)
  assert.deepEqual(after, before)
}

async function checkStudy(page, lang, courses, network, checkPublicView, symbols) {
  const find = sel => page.locator(sel)
  const available = courses.flatMap(course => course.lessons
    .filter(lesson => !lesson.locked && !lesson.requires.length).map(lesson => selectedLesson(course, lesson)))
  const first = available.find(item => item.lesson.cards > 0) ?? available[0]
  assert.ok(first)
  const { course, lesson, plan, body, play } = first
  await find('.catalog input[type=search]').fill(course.title[lang])
  network.allowed.add(plan)
  network.allowed.add(first.preview)
  network.late.add(first.preview)
  const response = page.waitForResponse(item => new URL(item.url()).pathname === first.preview)
  await find('[data-course="' + course.id + '"]').press('Enter')
  await find('.reader .tabs').waitFor()
  // Goals that came after the titles would push a lesson away from the finger that taps it.
  const goals = await find('.reader .remote-aim').count()
  if (course.later || course.lessons.some(row => !row.title)) assert.ok(network.requested.has(plan))
  assert.ok(!network.requested.has(body))
  await checkPublicView()
  assert.equal(await textOf(find('.reader .ai-note')), phrases[lang].notice + ' ' + phrases[lang].more)

  const topic = find('[id="topic-' + lesson.id + '"]')
  await checkSymbol(topic, symbols, lesson.id)
  const previewResponse = await response
  assert.ok(previewResponse.ok() && network.requested.has(first.preview))
  const preview = await previewResponse.json()
  assert.ok(preview.course === course.id && preview.lessons.length)
  assert.equal(goals, preview.lessons.filter(item => (item[lang] ?? item.en).goal).length)
  const record = preview.lessons.find(item => item.id === lesson.id)
  const facts = record[lang] ?? record.en
  const badges = topic.locator('.lesson-facts li')
  await badges.first().waitFor()
  if (facts.goal) {
    await topic.locator('.remote-aim').waitFor()
    const field = find('.reader .filter input[type=search]')
    await field.fill(facts.goal)
    await topic.locator('.remote-aim').waitFor()
    assert.ok(await topic.count())
    await field.fill('')
    await topic.locator('.topic-title').waitFor()
  }
  if (facts.questions) {
    await topic.locator('.remote-actions a').nth(1).waitFor()
    const counts = await badges.allTextContents()
    assert.ok(counts[1]?.includes(String(facts.questions)))
  }
  assert.ok(!network.requested.has(body))
  network.allowed.add(body)
  const bodyResponse = page.waitForResponse(item => new URL(item.url()).pathname === body)
  await topic.locator('.topic-title').press('Enter')
  await topic.locator('.overview .materials a').first().waitFor()
  assert.ok(network.requested.has(body))
  const material = await (await bodyResponse).json()
  const place = '[id="topic-' + lesson.id + '"] .overview'
  await checkLabel(page, lang, place)
  const checkReader = async () => {
    const intact = await topic.evaluate(row =>
      document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1 &&
      [...row.querySelectorAll('.study-equation')].every(node => node.querySelector('math')) &&
      [...row.querySelectorAll('.study-table')].every(node =>
        node.tabIndex === 0 && node.querySelectorAll('[role="row"]').length >= 2),
    )
    assert.ok(intact)
  }
  await checkReader()
  for (const [mode, selector] of [
    ['flashcards', '.cards .card'],
    ['exercises', '.questions article'],
  ]) {
    if (mode === 'flashcards' && !lesson.cards) continue
    const tab = '.tabs a[href*="view=' + mode + '"]'
    await find(tab).click()
    await find(tab + '[aria-current=page]').waitFor()
    const toggle = topic.locator('.topic-title')
    if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.press('Enter')
    const entry = topic.locator(selector).first()
    const summary = entry.locator('details > summary').first()
    await summary.waitFor()
    const answer = entry.locator('.answer').first()
    assert.equal(await answer.isVisible(), false)
    await summary.press('Enter')
    await answer.waitFor()
    assert.ok(await answer.evaluate(node => Boolean(node.textContent.trim())))
    await checkReader()
    await checkLabel(page, lang, place)
    await summary.press('Enter')
    await answer.waitFor({ state: 'hidden' })
    if (mode === 'flashcards') {
      const tabs = topic.locator('.materials')
      const switchPanel = async name => {
        const link = tabs.locator('[data-material=' + name + ']')
        await link.press('Enter')
        await tabs.locator('[data-material=' + name + '][aria-current=page]').waitFor()
        const keptFocus = await link.evaluate(node => new Promise(resolve =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve(document.activeElement === node))),
        ))
        assert.ok(keptFocus)
      }
      await switchPanel('example')
      await topic.locator('.worked .answer, .worked .steps, .worked .walkthrough ol').first().waitFor()
      await checkReader()
      const prediction = topic.locator('.worked .steps li:has(.outcomes)').first()
      if (await prediction.count()) {
        await prediction.locator('.outcomes dd').waitFor()
        const toggle = prediction.locator('.rejected-option summary')
        const rejected = prediction.locator('.rejected-option .study-text').first()
        assert.ok(!await rejected.isVisible())
        await toggle.press('Enter')
        await rejected.waitFor()
        await toggle.press('Enter')
        await rejected.waitFor({ state: 'hidden' })
      }
      await switchPanel('lessons')
      await topic.locator('.reading-body .material section').first().waitFor()
      await switchPanel('exercises')
      await topic.locator('.overview > .questions article').first().waitFor()

      // A stale filter and closed disclosure must not hide an explicit destination.
      await toggle.press('Enter')
      await topic.locator('.topic-title[aria-expanded=false]').waitFor()
      const filter = find('.reader .filter input[type=search]')
      await filter.fill('_'.repeat(96))
      await topic.waitFor({ state: 'hidden' })
      await find('.tabs a[href*="view=lessons"]').press('Enter')
      await topic.locator('.reading-body .material section').first().waitFor()
      await switchPanel('exercises')
      await topic.locator('.overview > .questions article').first().waitFor()
      assert.equal(await filter.inputValue(), '')
    }
  }
  await checkPublicView()
  const start = topic.locator('.overview .actions a.primary')
  assert.ok(new URL(await start.getAttribute('href'), page.url()).hash === play)
  await start.click()
  await page.waitForURL(url => url.hash === play)
  await find('.play .title h1').waitFor()
  await checkStart(page, lang, material[lang] ?? material.en)

  // A direct visit must wait for the user before reading the saved profile or text.
  network.allowed.delete(plan)
  network.allowed.delete(body)
  await page.reload()
  await find('[data-open-progress]').waitFor()
  await checkPublicView()
  network.allowed.add(plan)
  network.allowed.add(body)
  await find('[data-open-progress]').click()
  await find('.play .title h1').waitFor()
  const other = available.find(item => item.course !== course) ?? available[1]
  if (other) {
    network.allowed.add(other.plan)
    network.allowed.add(other.preview)
    network.allowed.add(other.body)
    const previous = await find('.play .title h1').elementHandle()
    await Promise.all([
      page.waitForResponse(r => new URL(r.url()).pathname === other.body && r.ok()),
      page.goto(new URL(other.play, page.url()).href),
    ])
    await previous.waitForElementState('hidden')
    await page.waitForURL(url => url.hash === other.play)
    await find('.play .title h1').waitFor()
    assert.ok(network.requested.has(other.body))
    assert.equal(await find('.content-status[role=alert]').count(), 0)
    // A lost file leaves out the goals. The lessons stay in reach.
    if (other.course !== course) {
      network.lost.add(other.preview)
      await page.goto(new URL('#/courses/' + other.course.id, page.url()).href)
      await find('[id="topic-' + other.lesson.id + '"]').waitFor()
      assert.ok(network.requested.has(other.preview))
      assert.equal(await find('.reader .remote-aim').count(), 0)
      assert.equal(await find('.content-status').count(), 0)
      network.lost.clear()
    }
  }

  // The graph controls study credit. A deep link must keep reading and cards available.
  const dependent = courses.flatMap(c => c.lessons
    .filter(row => !row.locked && row.requires.length && row.cards)
    .map(row => selectedLesson(c, row)))[0]
  if (dependent) {
    network.allowed.add(dependent.plan)
    network.allowed.add(dependent.preview)
    assert.ok(!network.requested.has(dependent.body))
    await page.goto(new URL(dependent.play + '?known=1', page.url()).href)
    await page.waitForURL(url => url.hash.includes('prerequisite=1'))
    const row = find('[id="topic-' + dependent.lesson.id + '"]')
    await row.locator('.prerequisites li').first().waitFor()
    assert.ok(!network.requested.has(dependent.body))
    assert.equal(await row.locator('.prerequisite-preview a.primary[href*="/' + dependent.lesson.id + '"]').count(), 0)
    network.allowed.add(dependent.body)
    await row.locator('.prerequisite-preview nav a[href*="view=flashcards"]').click()
    await row.locator('.cards .card summary').first().waitFor()
    await row.locator('.topic-title:focus').waitFor()
    assert.equal(await row.locator('.overview .actions').count(), 0)
    assert.equal(await find('.play .title').count(), 0)
    assert.ok(network.requested.has(dependent.body))
  }
}

async function check(browser, base, lang, width, height, entry) {
  const ctx = await browser.newContext({ viewport: { width, height }, locale: lang, serviceWorkers: 'block', reducedMotion: 'reduce' })
  const errors = []
  const network = await monitor(ctx, base, errors)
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
    const link = $(`.menu .list a[href$="#/${name}"]`)
    if (name === 'graph') assert.equal((await link.innerText()).trim(),
      lang === 'de' ? 'Wissensgraph' : 'Knowledge graph')
    await link.click()
    await view(name, sel)
  }
  try {
    const [response] = await Promise.all([
      page.waitForResponse(r => new URL(r.url()).pathname === endpoint),
      page.goto(`${base}?language=${lang}`),
    ])
    const { courses, placement, art } = await response.json()
    assert.ok(response.ok() && courses.length)
    const size = courses.reduce((n, c) => n + c.lessons.length + (c.later ?? 0), 0)
    if (entry) assert.ok(await page.locator('script[type=module]').first().getAttribute('src') === entry)
    await view('learn', '.hero h1')
    await checkPublicView()
    const notice = $('.hero .ai-note')
    assert.equal(await textOf(notice), phrases[lang].lessons)
    assert.ok(await inSight(notice))
    const [above, below] = [await notice.boundingBox(), await $('.hero .actions').boundingBox()]
    assert.ok(above.y + above.height <= below.y + 1)
    await notice.press('Enter')
    await view('how', '#about-ai:focus')
    assert.ok(await inSight($('#about-ai')))
    assert.equal(await $('.made a[href="/OSBLP-Content/impressum.html#' + lang + '"]').count(), 2)
    await $('.methods a[href$="#/learn"]').click()
    await view('learn', '.hero h1')
    await checkPublicView()
    await checkGallery(page)
    await checkPublicView()
    const offered = placement?.schemaVersion === 1 && typeof placement.digest === 'string' &&
      /^[0-9a-f]{64}$/.test(placement.digest) && Object.keys(placement).length === 2
    await checkPlacement(page, lang, checkPublicView, offered)
    await view('learn', '.hero h1')
    assert.equal(await $('.opening').count(), 0)
    assert.equal(await $('html').getAttribute('lang'), lang)
    assert.equal((await $('#stats-heading').innerText()).trim(),
      lang === 'de' ? 'Lernstatistik' : 'Learning stats')
    const stats = $('#stats-values')
    assert.equal(await stats.locator('time').count(), 7)
    assert.equal(await stats.locator('time.active').count(), 0)
    assert.equal((await stats.locator('[data-learned]').innerText()).trim(), '—')
    assert.equal((await stats.locator('[data-days]').innerText()).trim(), '—')
    await checkPublicView()
    await $('.summary [data-show-progress]').click()
    await $('.summary [data-show-progress]').waitFor({ state: 'detached' })
    assert.ok(await page.evaluate(() => window.storageUses.includes('getItem')))
    for (const selector of ['[data-learned]', '[data-days]']) {
      assert.equal((await stats.locator(selector).innerText()).trim(), '0')
    }
    await page.reload()
    await view('learn', '.hero h1')
    await checkPublicView()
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
    assert.equal(await textOf($('.ai-note')), phrases[lang].lessons)
    await checkPublicView()
    await page.reload()
    await view('courses', 'input[type=search]')
    await checkPublicView()
    assert.equal(await $('html').getAttribute('lang'), lang)
    await checkCatalogue(page, lang, courses)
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
    network.allowed.add(graphIndex)
    await menu('graph', 'main h1')
    await checkGraph(page, size, art?.symbols, lang, courses)
    assert.equal(network.requested.has(graphIndex), courses.some(course => !!course.later))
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
    await page.goto(base + '?language=' + lang + '#/courses')
    await view('courses', 'input[type=search]')
    await checkPublicView()
    await checkStudy(page, lang, courses, network, checkPublicView, art?.symbols)
    await checkSteady(page, courses, network)
    assert.deepEqual(errors, [])
  } finally {
    await ctx.close()
  }
}

async function main() {
  const { chromium, webkit } = await import('playwright-core')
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
            await check(browser, server.base, lang, width, height)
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

// No relay, cached catalogue or profile is reused for the deployed site.
export async function checkPublished(entry) {
  const { chromium } = await import('playwright-core')
  const browser = await chromium.launch()
  try {
    await check(browser, site.href, 'de', 1418, 745, entry)
    await check(browser, site.href, 'en', 360, 640, entry)
  } finally {
    await browser.close()
  }
}

// Suppress both streams at the process boundary, including browser diagnostics,
// assertions and unexpected exceptions. Never persist traces or screenshots.
export async function runIsolated(file, task) {
  if (process.argv[2] === '--isolated') {
    try {
      await task()
    } catch {
      process.exitCode = 1
    }
    return
  }
  const child = spawnSync(process.execPath, [fileURLToPath(file), '--isolated'], {
    stdio: 'ignore',
    env: { ...process.env, DEBUG: '', NODE_DEBUG: '', PWDEBUG: '', NODE_OPTIONS: '' },
  })
  if (child.status === 0) console.log('Verification passed')
  else {
    console.error('Verification failed')
    process.exitCode = 1
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await runIsolated(import.meta.url, main)
