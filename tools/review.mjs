import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, lstatSync, readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'

const lock = readFileSync('package-lock.json')
const digest = createHash('sha256').update(lock).digest('hex')
assert.equal(digest, '5f5e67b92703615ef1273752432a733791e9d7e89f7303f8c8259a9589e51574',
  'Dependency review required')
const allowed = new Set(['MIT', 'BSD-2-Clause', 'BSD-3-Clause', 'Apache-2.0', 'ISC', 'MPL-2.0'])
for (const [dir, item] of Object.entries(JSON.parse(lock).packages)) {
  if (!dir) continue
  assert.ok(allowed.has(item.license))
  assert.ok(item.resolved.startsWith('https://registry.npmjs.org/'))
  assert.match(item.integrity, /^sha512-[A-Za-z0-9+/]+=*$/)
  if (process.argv.includes('--installed')) {
    if (!existsSync(dir) && item.optional) continue
    const actual = JSON.parse(readFileSync(dir + '/package.json', 'utf8'))
    assert.equal(actual.version, item.version)
    assert.equal(actual.license, item.license, 'Verify declaration of ' + dir)
  }
}

const git = args => execFileSync('git', args, { encoding: 'utf8' })
const names = git(['ls-files', '-z', '--', '.']).split('\0').filter(Boolean)
const root = new Set(['.github/workflows/pages.yml', 'AGENTS.md', 'README.md', '.gitignore',
  'index.html', 'package.json', 'package-lock.json', 'tsconfig.json', 'vite.config.ts',
  'retire/privacy.html', 'retire/offline-worker.js', 'test/memory.test.ts',
  'tools/review.mjs', 'tools/inspect.mjs', 'tools/browsers.mjs', 'tools/live.mjs',
  'src/i18n/de.ts', 'src/assets/osblp.svg', 'src/assets/main.css', 'src/assets/base.css'])
for (const name of names) {
  const stat = lstatSync(name)
  assert.ok(stat.isFile() && stat.nlink === 1 && stat.size <= 120000, 'Review file type')
  assert.ok(root.has(name) ||
    /^src\/(?:[A-Za-z]+\/)?[a-zA-Z]+\.(?:ts|vue)$/.test(name), 'Unapproved path')
  const text = readFileSync(name, 'utf8')
  assert.ok(!text.includes('\0') && !text.includes('\uFFFD'))
  if (name.startsWith('src/')) {
    assert.doesNotMatch(text, /v-html|innerHTML\s*=|\beval\s*\(|\bnew Function\b|\bdata:[^;]+;base64,/i)
    assert.doesNotMatch(text, /(?:[\w.+-]+@[\w.-]+\.[a-z]{2,}|-----BEGIN [\w ]*PRIVATE KEY|github_pat_|ghp_[\da-z]{30,})/i)
    if (name !== 'src/lib/remote.ts') assert.doesNotMatch(text, /\bfetch\s*\(/)
  }
}
console.log('Reviewed workspace checks passed for', names.length, 'tracked files')
