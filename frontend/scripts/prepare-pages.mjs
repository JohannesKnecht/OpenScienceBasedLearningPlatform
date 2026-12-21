// Temporary bridge for already open tabs from the last three split builds.
// Build only these known public revisions while they are in recent history.
// Keep their immutable assets, never their HTML, out of the default entry path.
import { execFileSync } from 'node:child_process'
import {
  copyFileSync,
  readFileSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  symlinkSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const previous = [
  ['fe3aaea4c4e496c1d0576205b051f7f7220037aa', 'index-Ji3UqdNR.js'],
  ['0b60856dcaea12d9bf7d618dfdc6e27ca614b968', 'index-CRqrwVBg.js'],
  ['0d5f706a506fe76ba340dfb53b5c95794f7f82fe', 'index-CbnmRHrE.js'],
]
const recent = execFileSync('git', ['rev-list', '--max-count=8', 'HEAD'], {
  encoding: 'utf8',
}).split('\n')
export function retainPreviousBuilds() {
  const documents = []
  for (const [revision, entry] of previous.filter(([id]) => recent.includes(id))) {
    const temp = mkdtempSync(join(tmpdir(), 'osblp-pages-'))
    try {
      const archive = execFileSync('git', ['archive', revision, 'frontend'], {
        cwd: '..',
        maxBuffer: 16 * 1024 * 1024,
      })
      execFileSync('tar', ['-xf', '-', '-C', temp], { input: archive })
      const cwd = join(temp, 'frontend')
      symlinkSync(resolve('node_modules'), join(cwd, 'node_modules'), 'dir')
      execFileSync(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'build'], { cwd })
      const html = readFileSync(join(cwd, 'dist/index.html'), 'utf8')
      if (!html.includes(entry)) throw new Error('Legacy Pages entry changed for ' + revision)
      documents.push(html)
      const assets = join(cwd, 'dist/assets')
      for (const file of readdirSync(assets)) {
        const target = resolve('dist/assets', file)
        if (!existsSync(target)) copyFileSync(join(assets, file), target)
      }
      console.log('Retained assets for open tabs from', revision)
    } finally {
      rmSync(temp, { recursive: true, force: true })
    }
  }
  return documents
}
