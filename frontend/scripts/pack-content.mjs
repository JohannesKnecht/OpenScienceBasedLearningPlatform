// Include only files named by the public manifest. Never copy a working directory.
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { dirname, resolve, sep } from 'node:path'

const root = resolve('../content')
function bankPath(name) {
  const path = resolve(root, name)
  if (!path.startsWith(root + sep) || !name.endsWith('.json')) throw Error('Invalid public bank')
  return path
}
const manifest = JSON.parse(await readFile(bankPath('workspace.json'), 'utf8'))
const files = [
  'workspace.json',
  manifest.flashcards,
  manifest.applications,
  manifest.reviewProblems,
  manifest.terminology,
  manifest.challenges,
  manifest.warmup?.file,
  ...Object.values(manifest.programs ?? {}),
  ...Object.values(manifest.bachelor ?? {}),
  ...(manifest.programExams ?? []),
  ...manifest.courses.flatMap((course) => course.modules.map((unit) => unit.file)),
]
if (manifest.challenges) {
  const plans = JSON.parse(await readFile(bankPath(manifest.challenges), 'utf8'))
  for (const plan of Object.values(plans)) files.push(plan.glossary)
}
for (const name of new Set(files.filter(Boolean))) {
  const path = bankPath(name)
  const target = resolve('dist-framework/content', name)
  await mkdir(dirname(target), { recursive: true })
  await writeFile(target, await readFile(path))
}
