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
  let response, graph
  if (status) {
    const source = new URL(status)
    assert.equal(source.origin, 'https://johannesknecht.github.io')
    assert.equal(source.pathname, endpoint)
    const result = await fetch(source, { redirect: 'error', signal: AbortSignal.timeout(15000) })
    assert.equal(result.status, 200)
    assert.match(result.headers.get('content-type') ?? '', /^application\/json\b/i)
    response = await result.text()
    if (JSON.parse(response).courses.some(course => course.later)) {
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
    base: `http://127.0.0.1:${server.address().port}${prefix}`,
    close: () => new Promise(resolve => {
      server.close(resolve)
      server.closeAllConnections()
    }),
  }
}

async function check(browser, base, lang, width, height) {
  const ctx = await browser.newContext({ viewport: { width, height }, locale: lang })
  const page = await ctx.newPage()
  page.setDefaultTimeout(10000)
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('response', r => {
    const path = new URL(r.url()).pathname
    if (r.status() >= 400 && !(path === endpoint && !process.env.OSBLP_STATUS)) {
      errors.push(`${r.status()} ${path}`)
    }
  })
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
    let resume
    const hold = new Promise(resolve => { resume = resolve })
    const delay = async route => { await hold; await route.continue() }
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
    await page.reload()
    await view('how', '.methods .evidence')
    await $('.methods a[href$="#/learn"]').click()
    await view('learn', '.hero')
    await menu('how', '#how-heading')
    await $('.methods a[href$="#/learn"]').click()
    await view('learn', '.hero')
    await $(choice).click()
    await view('courses', 'input[type=search]')
    await page.reload()
    await view('courses', 'input[type=search]')
    assert.equal(await $('html').getAttribute('lang'), lang)
    await menu('can', '.calendar')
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
    if (process.env.OSBLP_STATUS) {
      await $('.map-overview').waitFor()
      assert.ok(await $('.map-overview').evaluate(el => el.clientHeight > 120))
      assert.ok(await $('.zoom-row').evaluate(el => el.clientHeight < 120))
      await $('.graph-node[aria-pressed=true]').waitFor()
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
    }
    await menu('courses', 'input[type=search]')
    const other = lang === 'de' ? 'en' : 'de'
    await $(`.language-toggle [lang="${other}"]`).click()
    await $(`html[lang="${other}"] input[type=search]`).waitFor()
    await view('courses', 'input[type=search]')
    assert.equal(new URL(page.url()).searchParams.get('language'), other)
    console.log('OK', browser.browserType().name(), lang, width, height)
  } finally {
    await ctx.close()
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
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
