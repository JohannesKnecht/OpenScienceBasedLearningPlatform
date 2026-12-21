// Include only files named by the public manifest. Never copy a working directory.
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { dirname, resolve, sep } from 'node:path'

const root = resolve('../content')
const manifest = JSON.parse(await readFile(resolve(root, 'workspace.json'), 'utf8'))
const files = [
  'workspace.json',
  manifest.flashcards,
  manifest.applications,
  manifest.warmup.file,
  ...manifest.courses.flatMap((course) => course.modules.map((unit) => unit.file)),
]
for (const name of new Set(files)) {
  const path = resolve(root, name)
  if (!path.startsWith(root + sep) || !name.endsWith('.json')) throw Error('Invalid public bank')
  const target = resolve('dist-framework/content', name)
  await mkdir(dirname(target), { recursive: true })
  await writeFile(target, await readFile(path))
}
