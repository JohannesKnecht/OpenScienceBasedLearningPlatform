import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const consumer = mkdtempSync(join(tmpdir(), 'osblp-consumer-'))
const modules = join(consumer, 'node_modules')
const installed = join(modules, '@osblp/workspace')
try {
  mkdirSync(installed, { recursive: true })
  const [{ filename }] = JSON.parse(
    execFileSync(
      'npm',
      [
        'pack',
        '--cache',
        join(consumer, '.npm'),
        '--silent',
        '--json',
        '--pack-destination',
        consumer,
      ],
      { encoding: 'utf8' },
    ),
  )
  execFileSync('tar', [
    '-xzf',
    join(consumer, filename),
    '-C',
    installed,
    '--strip-components',
    '1',
  ])
  for (const dep of ['vue', 'vue-router', 'jsdom']) {
    symlinkSync(resolve('node_modules', dep), join(modules, dep), 'dir')
  }
  execFileSync(
    'python3',
    [
      '-m',
      'osblp.curriculum',
      resolve('../examples/school/content/workspace.json'),
      '--out',
      join(consumer, 'curriculum.json'),
    ],
    {
      env: { ...process.env, PYTHONPATH: resolve('../python') },
      stdio: 'inherit',
    },
  )
  writeFileSync(
    join(consumer, 'consumer.mjs'),
    `
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { JSDOM } from 'jsdom'

const { window } = new JSDOM('<!doctype html><div id="one"></div><div id="two"></div>', { url: 'https://school.example' })
for (const name of ['window', 'document', 'location', 'history', 'Element', 'SVGElement', 'HTMLElement']) {
  Object.defineProperty(globalThis, name, { value: name === 'window' ? window : window[name], configurable: true })
}
window.scrollTo = () => {}
const { SensorLab, ThresholdLab } = await import('@osblp/workspace/subjects')
assert.ok(SensorLab && ThresholdLab)
const manifest = JSON.parse(readFileSync(new URL(import.meta.resolve('@osblp/workspace/content/workspace.json')), 'utf8'))
for(const course of manifest.courses)for(const unit of course.modules) assert.ok(JSON.parse(readFileSync(new URL(import.meta.resolve('@osblp/workspace/content/'+unit.file)), 'utf8')).length)
const { createLearningApp, createLearningWorkspace } = await import('@osblp/workspace')
const { createMemoryHistory } = await import('vue-router')
const css = readFileSync(new URL(import.meta.resolve('@osblp/workspace/workspace.css')), 'utf8')
assert.ok(css.includes('.workspace'))
const base = JSON.parse(readFileSync(new URL('./curriculum.json', import.meta.url), 'utf8'))
const headless = createLearningWorkspace({ curriculum: base, learning: { load: () => null, save: () => {} } })
assert.equal(headless.catalog.allLessons[0].id, 'rain-gauge')
const recorded = {}
const mounted = []
try {
  for (const learner of ['one', 'two']) {
    const b = structuredClone(base)
    const { app, router, workspace } = createLearningApp({
      curriculum: b,
      learning: { load: () => null, save: (snapshot) => { recorded[learner] = snapshot } },
    }, createMemoryHistory())
    await router.push(learner === 'one' ? '/graph' : '/learn')
    await router.isReady()
    app.mount('#' + learner)
    mounted.push(app)
    if (learner === 'one') workspace.progress.setLearningGoal(['rain-gauge'])
    else assert.deepEqual(workspace.progress.targetLessonIds.value, [])
  }
  assert.deepEqual(recorded.one.targetLessonIds, ['rain-gauge'])
  assert.equal(recorded.two, undefined)
  assert.match(document.querySelector('#one').textContent, /Start page.*Read a rain gauge/s)
  assert.match(document.querySelector('#two').textContent, /North School.*Start.*Choose another subject/s)
  assert.doesNotMatch(document.body.textContent, /Variables and assignment|Programming Basics/)
} finally {
  for (const app of mounted) app.unmount()
  window.close()
}
console.log('Packed framework: external curriculum, injected persistence and isolated learners work.')
`,
  )
  execFileSync(process.execPath, [join(consumer, 'consumer.mjs')], {
    stdio: 'inherit',
    timeout: 45000,
  })
} finally {
  rmSync(consumer, { recursive: true, force: true })
}
