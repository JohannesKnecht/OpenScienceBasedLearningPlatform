import { createHash } from 'node:crypto'
import { copyFileSync, lstatSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const read = file => readFileSync(file, 'utf8')
const sum = file => createHash('sha256').update(readFileSync(file)).digest('hex')
const vendors = new Map([
  [
    "@vitejs/plugin-vue",
    [
      "6.1.2",
      "LICENSE",
      "29b68325fe026047d13e187b44c33b2acacf7dc647dec4583702e59f235e13b5"
    ]
  ],
  [
    "@vue/reactivity",
    [
      "3.5.48",
      "LICENSE",
      "1bb85cc9b13b81ef41c81c51866172fc345e0503c86726a6755b796590b70175"
    ]
  ],
  [
    "@vue/runtime-core",
    [
      "3.5.48",
      "LICENSE",
      "1bb85cc9b13b81ef41c81c51866172fc345e0503c86726a6755b796590b70175"
    ]
  ],
  [
    "@vue/runtime-dom",
    [
      "3.5.48",
      "LICENSE",
      "1bb85cc9b13b81ef41c81c51866172fc345e0503c86726a6755b796590b70175"
    ]
  ],
  [
    "@vue/shared",
    [
      "3.5.48",
      "LICENSE",
      "1bb85cc9b13b81ef41c81c51866172fc345e0503c86726a6755b796590b70175"
    ]
  ],
  [
    "rolldown",
    [
      "1.5.1",
      "LICENSE",
      "23ecfff35a5a2e80d92142f75228912c3b1abc4b5a8337a821ff4397e2f9f734"
    ]
  ],
  [
    "vite",
    [
      "8.4.5",
      "LICENSE.md",
      "32176de26c02f99a2f1b3e0a7f4c2bdc48b267ca54d08c3c4f95ab8a1376d56d"
    ]
  ],
  [
    "vue",
    [
      "3.5.48",
      "LICENSE",
      "1bb85cc9b13b81ef41c81c51866172fc345e0503c86726a6755b796590b70175"
    ]
  ],
  [
    "vue-router",
    [
      "5.7.6",
      "LICENSE",
      "91a2845c4db44e7497b514b98634a674c737986ad0db81599307cf733bf850b2"
    ]
  ],
  [
    "zod",
    [
      "4.6.7",
      "LICENSE",
      "3f1189b28e3866e0d979968d466b78f813f76827cfdca1fbb124cc0a5c8841f8"
    ]
  ]
])
const included = [...read('dist/licenses.md').matchAll(/^## (\S+) - (\S+) \((.+)\)$/gm)]
// The bundler does not list virtual modules such as the component export helper.
const expected = [...vendors.keys()].filter(name => !['@vitejs/plugin-vue', 'vue', 'vite', 'rolldown'].includes(name))
assert.deepEqual(included.map(m => m[1]).sort(), expected.sort(), 'Review changed bundle')
for (const [, name, version, license] of included) {
  assert.equal(license, 'MIT')
  assert.equal(version, vendors.get(name)[0])
}

const notes = ['# Third-party software notices']
for (const [name, [version, file, digest]] of vendors) {
  const path = 'node_modules/' + name + '/'
  assert.equal(JSON.parse(read(path + 'package.json')).version, version)
  assert.equal(sum(path + file), digest, 'Unreviewed notice for ' + name)
  const notice = read(path + file)
  assert.match(notice, /permission is hereby granted/i)
  notes.push('## ' + name + ' ' + version, notice.trim())
}
writeFileSync('dist/licenses.md', notes.join('\n\n') + '\n')
for (const name of ['privacy.html', 'offline-worker.js']) {
  copyFileSync('retire/' + name, 'dist/' + name)
}
const destination = '/OSBLP-Content/impressum.html'
writeFileSync('dist/impressum.html', `<!doctype html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><meta name="referrer" content="no-referrer">
<meta http-equiv="refresh" content="0;url=${destination}">
<title>Impressum · OSBLP</title></head>
<body><a href="${destination}">Impressum und Datenschutz · <span lang="en">Legal notice and privacy</span></a></body></html>\n`)
const html = read('dist/index.html')
assert.ok(html.includes('Content-Security-Policy') && html.includes('name="osblp-repository-id"'))
assert.match(html, /src="\/OpenScienceBasedLearningPlatform\/assets\/index-[\w-]+\.js"/)
for (const path of readdirSync('dist', { recursive: true })) {
  const info = lstatSync('dist/' + path)
  if (path === 'assets' && info.isDirectory()) continue
  assert.ok(info.isFile() && info.nlink === 1 && info.size > 0)
  assert.match(path, /^(?:assets\/[\w.-]+\.(?:js|css|svg)|(?:index|privacy|impressum)\.html|licenses\.md|offline-worker\.js)$/)
}
console.log('Verified paths and license texts for', vendors.size, 'software packages')
