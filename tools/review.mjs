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
const root = new Set(['.github/workflows/pages.yml', 'AGENTS.md', 'README.md', 'docs/technical-details.md',
  'docs/learning-progression.md', '.gitignore',
  'index.html', 'package.json', 'package-lock.json', 'tsconfig.json', 'vite.config.ts',
  'retire/privacy.html', 'retire/offline-worker.js', 'test/memory.test.ts', 'test/answers.test.ts',
  'test/coursePlacement.test.ts',
  'test/language.test.ts', 'test/lessonData.test.ts', 'test/math.test.ts', 'test/screens.test.ts',
  'test/circuitScene.test.ts',
  'tools/review.mjs', 'tools/inspect.mjs', 'tools/browsers.mjs', 'tools/live.mjs',
  'src/i18n/de.ts', 'src/i18n/one.ts', 'src/assets/osblp.svg', 'src/assets/main.css', 'src/assets/base.css'])
// A changed drawing or renderer requires a fresh review before its first public commit.
const graphics = new Map(Object.entries({
  "src/App.vue": "bedc9fa0bf0356f9cdfead2a1bb022e82be7063d",
  "src/assets/osblp.svg": "cfe42b14777f06ed00468bd45ecce9b6146e9221",
  "src/components/AppMenu.vue": "775fec2588a0695f22f43d9a612c85c261455523",
  "src/components/CircuitPart.vue": "fa47de713fefc3881fb1d5291688ed333196e6c2",
  "src/components/CircuitStage.vue": "16cddbef9d466e33b5a53e65b2bf960466b3c7e8",
  "src/components/CircuitTrace.vue": "d0c68f822b1509817e38f16ac94931b913efa6a5",
  "src/components/CourseChallenges.vue": "184b0d07a0766d9ba9651c46f4f37471f4d5f483",
  "src/components/CourseGallery.vue": "b33ab918fcd450fc3d1a9f49ff1ffb8d3636df61",
  "src/components/CourseHeader.vue": "614e196730b15192e9c9204e5b6fa9fb45824038",
  "src/components/CourseList.vue": "e65d5822e71f482c37902ed0f32a79f490a3aa86",
  "src/components/FieldPicker.vue": "5de370841b5b969b30260c05b8ac434e5a0fcbfd",
  "src/components/FocusBar.vue": "7b99554e54d118dad0a48a315e089e090e1ac54f",
  "src/components/GraphNavigator.vue": "5a6db3e0466179138ad5370bb898417c9dcb6fd8",
  "src/components/JourneyArt.vue": "58e963fc30d74606dd4c0d0b6471984c5e2decc5",
  "src/components/LearningCalendar.vue": "52b48e511ae4acfc1373bba8ad17d5f29f5dc9ea",
  "src/components/LearningSummary.vue": "a7f24f835c20768c2600ec7880360ab279d8fbaa",
  "src/components/LessonCircuit.vue": "ec02de73e3b74e76be0011dc18306cb9624e62a2",
  "src/components/LessonFigure.vue": "903ad83f77e44a84ed32e53fd091d442ef2e8680",
  "src/components/LessonGraphCanvas.vue": "4fc169312f81f6d30cb264286f1a9c908b8ed313",
  "src/components/LessonScreen.vue": "0f065d6dfd37a2654a531e3b91157d90b1515f9f",
  "src/components/LessonTopic.vue": "598284adbab5b3b85455841dd4eb4e99520e91c1",
  "src/components/MaterialFlashcards.vue": "f2e3f03767c78a511de4d427e3b23ae66cae43c1",
  "src/components/MaterialQuestions.vue": "2097904ae11ee48bc65e649247848a6f08c2632e",
  "src/components/MaterialReader.vue": "b24d576c17eaa0ae86f13171970550c6ea3da901",
  "src/components/ProgramCourses.vue": "f3bb53943fb0c48e525bb04bb1505501a64f308f",
  "src/components/ProgramGraph.vue": "889a48b8f39587acd55a117ecf2dfd635c1dbe5c",
  "src/components/SkillSymbol.vue": "f2c8572009be7f44cb3f1f3bbd83a16ae94c33d8",
  "src/components/SubjectArt.vue": "d32d57dfa5824fc31acd53d281393d33d5536e24",
  "src/views/CanView.vue": "fc951d8b3132f8949e2845213328afce389f7a8c",
  "src/views/GraphView.vue": "4458e40294297891e6831639eb7cabf3526be29f",
  "src/views/LearnOverviewView.vue": "fd62cd3b4a16568cf7ee6254c86f362f2a0bdef7",
  "src/views/ModuleView.vue": "bf93ae540dde021886a273b3a5d2303a782c50af",
  "src/views/PlayView.vue": "471dbf4a344d2b36f526a135e829ffa2a0ca87f3"
}))
const reviewed = new Set()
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
    assert.ok(!/<(?:image|foreignObject|iframe|embed|object|picture|audio|video)(?=[\s/>])|@font-face|@import\s+url\(/i.test(text), 'Review external or embedded media')
    if (/<(?:svg|path|circle|canvas|img|picture|image|use|polygon|foreignObject)\b|\.svg\b|\.drawImage|new Image\(|\burl\(/i.test(text)) {
      assert.equal(git(['hash-object', '--no-filters', '--', name]).trim(), graphics.get(name), 'Review graphic in ' + name)
      reviewed.add(name)
    }
    if (name !== 'src/lib/remote.ts') assert.doesNotMatch(text, /\bfetch\s*\(/)
  }
}
assert.deepEqual(reviewed, new Set(graphics.keys()), 'Review removed graphics')
console.log('Reviewed workspace checks passed for', names.length, 'tracked files')
