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
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
}
const cards = (page) => page.evaluate(() => localStorage.getItem('osblp.flashcards.schedule.v1'))
try {
  const phone = await device(390)
  await phone.goto(url)
  await phone.getByText('Start Learning Session').click()
  await phone.getByText('Reveal answer').click()
  await phone.getByText('Good', { exact: true }).click()
  await phone.getByText('Run ON').first().waitFor()
  await phone.getByText('Local · Backup').click()
  await checkWidth(phone)
  const downloading = phone.waitForEvent('download')
  await phone.getByText('Download backup file').click()
  const file = await readFile(await (await downloading).path())
  await phone.getByText('Create link & QR code').click()
  await phone.locator('dialog img').waitFor()
  const link = await phone.getByLabel('Transfer link').inputValue()
  assert(link.startsWith(url + '#transfer='))
  assert(await cards(phone))
  for (const method of ['file', 'link']) {
    const receiver = await device(method === 'file' ? 320 : 1280)
    await receiver.goto(method === 'link' ? link : url)
    if (method === 'file') {
      await receiver.getByText('Local · Backup').click()
      const upload = (buffer) =>
        receiver
          .locator('input[type=file]')
          .setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer })
      await upload(Buffer.from('{}'))
      await receiver.getByText(/Invalid or oversized/).waitFor()
      await upload(file)
    }
    await receiver.getByText('Restore progress?').waitFor()
    assert(!receiver.url().includes('transfer='))
    assert.equal(await cards(receiver), null)
    await checkWidth(receiver)
    await Promise.all([
      receiver.waitForEvent('load'),
      receiver.getByText('Replace local progress').click(),
    ])
    assert.deepEqual(JSON.parse(await cards(receiver)), JSON.parse(await cards(phone)))
    await receiver.getByText('Start Learning Session').click()
    await receiver.getByText('Run ON').first().waitFor()
  }
  assert.deepEqual(errors, [])
  console.log(
    'Mobile backup, invalid file, private link, restore confirmation and daily card limits passed.',
  )
} finally {
  await browser.close()
  await server.close()
}
