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
const root = new Set(['.github/workflows/pages.yml', 'AGENTS.md', 'README.md', 'docs/technical-details.md', '.gitignore',
  'index.html', 'package.json', 'package-lock.json', 'tsconfig.json', 'vite.config.ts',
  'retire/privacy.html', 'retire/offline-worker.js', 'test/memory.test.ts',
  'tools/review.mjs', 'tools/inspect.mjs', 'tools/browsers.mjs', 'tools/live.mjs',
  'src/i18n/de.ts', 'src/assets/osblp.svg', 'src/assets/main.css', 'src/assets/base.css'])
// A changed drawing or renderer requires a fresh review before its first public commit.
const graphics = new Map(Object.entries({
  "src/App.vue": "106a8bf2025c7bcb4ec5486c857c432bf21cbb0d",
  "src/assets/osblp.svg": "cfe42b14777f06ed00468bd45ecce9b6146e9221",
  "src/components/AppMenu.vue": "1d6aee88ae5e9d3db8537750acb1e859959efbfd",
  "src/components/CircuitPart.vue": "fa47de713fefc3881fb1d5291688ed333196e6c2",
  "src/components/CircuitStage.vue": "bfccce5c2111609c2ad2b3e5762929e3f9c54357",
  "src/components/CircuitTrace.vue": "d0c68f822b1509817e38f16ac94931b913efa6a5",
  "src/components/CourseChallenges.vue": "184b0d07a0766d9ba9651c46f4f37471f4d5f483",
  "src/components/CourseGallery.vue": "5584bc7bc3e9f4f2c44a32ac05af71435e529adc",
  "src/components/CourseHeader.vue": "c7e990a5b74445f2ab99a4cfbedf4996056c8ed7",
  "src/components/CourseList.vue": "8e3f241bd14f2ca6b231196ff83eb070b6f72129",
  "src/components/FieldPicker.vue": "007f6d1654206f8ed694b95ff6aef1152c2648b2",
  "src/components/FocusBar.vue": "5966b6c875f10174f6eeb739948b6b44a4d3883a",
  "src/components/GraphNavigator.vue": "5a6db3e0466179138ad5370bb898417c9dcb6fd8",
  "src/components/JourneyArt.vue": "58e963fc30d74606dd4c0d0b6471984c5e2decc5",
  "src/components/LearningCalendar.vue": "52b48e511ae4acfc1373bba8ad17d5f29f5dc9ea",
  "src/components/LearningSummary.vue": "dee59be0b3804a4ebd490c3892adc6d8b2235618",
  "src/components/LessonCircuit.vue": "e3823e48f0889f6f0149d58af162c9b66134b8dd",
  "src/components/LessonFigure.vue": "903ad83f77e44a84ed32e53fd091d442ef2e8680",
  "src/components/LessonGraphCanvas.vue": "9346d41de24de24cda91b7a2eec037457987f3a3",
  "src/components/LessonScreen.vue": "6626fc994cc152bde55c1a44f9a6aa2be6c7dbed",
  "src/components/LessonTopic.vue": "ad0f1ef6e4521c3e9edae8e0c244ca4690eb4af1",
  "src/components/MaterialFlashcards.vue": "64f5a5da9d0c11be45b505c20f7318b53b06bf9b",
  "src/components/MaterialQuestions.vue": "60b96ce18c3a8a38d5b8698f318f31b81fb11ed8",
  "src/components/MaterialReader.vue": "8297151afe390fed7cd947d7dca96b8e571f679c",
  "src/components/ProgramCourses.vue": "055b33905aebaf18e733ca00dded201f0d355c27",
  "src/components/ProgramGraph.vue": "3ee9c8e83821d4ca60e28ae8e706e9661c750805",
  "src/components/SkillSymbol.vue": "d7a1102bc0646505fe7a59d92713cb2592918270",
  "src/components/SubjectArt.vue": "a35f877ecb9353c9fe7f3717b2df08f7f2ef2aad",
  "src/views/CanView.vue": "1d265c5083c04dbd7d5032550e76b3a7d9c10e8d",
  "src/views/GraphView.vue": "cd4fb3abbc6eff7f163b76616c8be5fdf5a5f5d1",
  "src/views/LearnOverviewView.vue": "466542037961cb5ed4b4cba0890bbfbbe3d12ab6",
  "src/views/ModuleView.vue": "bf93ae540dde021886a273b3a5d2303a782c50af",
  "src/views/PlayView.vue": "cd70d0c763883ffbe2f3490273150ed134468bfd"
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
