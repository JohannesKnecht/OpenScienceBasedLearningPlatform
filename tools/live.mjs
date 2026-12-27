import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'

const base = 'https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/'
async function get(path, mime) {
  const url = new URL(path, base)
  assert.ok(url.href.startsWith(base))
  url.searchParams.set('check', process.env.GITHUB_SHA ?? 'manual')
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(12000) })
  assert.equal(response.status, 200)
  assert.match(response.headers.get('content-type') ?? '', mime)
  return response.text()
}
for (let i = 0; i < 16; i++) {
  try {
    for (const language of ['de', 'en']) {
      const page = await get('?language=' + language, /^text\/html/)
      assert.ok(page.includes('name="osblp-repository-id" content="1514140640"'))
      const script = page.match(/src="(\/OpenScienceBasedLearningPlatform\/assets\/index-[\w-]+\.js)"/)?.[1]
      assert.ok(script)
      const code = await get(script, /javascript/)
      assert.ok(code.length > 1000 && code.includes('/how'))
    }
    assert.ok((await get('privacy.html', /html/)).includes('Datenschutz'))
    assert.ok((await get('licenses.md', /text|markdown|octet-stream/)).includes('vue-router'))
    const notice = '/OSBLP-Content/impressum.html'
    assert.ok((await get('impressum.html', /html/)).includes(notice))
    const response = await fetch(new URL(notice, base), { redirect: 'error', signal: AbortSignal.timeout(12000) })
    assert.equal(response.status, 200)
    const page = await response.text()
    for (const tag of ['<address>', 'mailto:', 'id="privacy-de"', 'id="privacy-en"']) {
      assert.ok(page.includes(tag), 'Missing operator information')
    }
    console.log('Both language links, scripts, legal notice, privacy and software notices are available')
    break
  } catch (error) {
    if (i === 15) throw error
    await wait(8000)
  }
}
