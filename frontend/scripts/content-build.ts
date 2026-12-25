import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import type { Plugin } from 'vite'
import type { CurriculumDocument } from '../src/content/model.ts'
import { splitCurriculum } from '../src/content/split.ts'
import { addSteps, type GermanSteps, type StepBank } from '../src/content/steps.ts'
import { translated, type Translations } from '../src/content/translate.ts'
import { validateCurriculum } from '../src/content/validate.ts'

const source = new URL('../src/content/curriculum.json', import.meta.url)
const germanFolder = new URL('../../content/de/', import.meta.url)
const stepFolder = new URL('../../content/steps/', import.meta.url)
const id = 'virtual:osblp-content'

function readGerman() {
  const texts: Translations = {}
  if (!existsSync(germanFolder)) return texts
  for (const file of readdirSync(germanFolder)) {
    if (file.endsWith('.json') && file !== 'terms.json')
      Object.assign(texts, JSON.parse(readFileSync(new URL(file, germanFolder), 'utf8')))
  }
  return texts
}

/** The texts of the small lessons, which would make the compiled curriculum too long for one file. */
function readSteps<T>(folder: URL) {
  const banks: Record<string, T> = {}
  if (!existsSync(folder)) return banks
  for (const file of readdirSync(folder)) {
    if (file.endsWith('.json'))
      banks[file.slice(0, -5)] = JSON.parse(readFileSync(new URL(file, folder), 'utf8'))
  }
  return banks
}

// The entry script carries only the course index. Texts follow as separate files.
// The complete document is validated here, so the browser does not repeat it.
export function contentBuild(): Plugin {
  const files = new Map<string, string>()
  function build() {
    if (!existsSync(source)) throw new Error('Compile the courses first: npm run content:generate')
    const document = JSON.parse(readFileSync(source, 'utf8')) as CurriculumDocument
    validateCurriculum(document)
    const banks = process.env.VITEST ? {} : readSteps<StepBank>(stepFolder)
    const other = process.env.VITEST ? undefined : translated(document, readGerman())
    addSteps(document, banks)
    // Component tests start with every text in place. Loading has its own tests.
    const { index, chunks }: ReturnType<typeof splitCurriculum> = process.env.VITEST
      ? { index: document, chunks: [] }
      : splitCurriculum(document)
    files.clear()
    const save = (value: unknown, owners: string[] = [], rows?: number) => {
      const text = JSON.stringify(value)
      const hash = createHash('sha256').update(text).digest('hex').slice(0, 12)
      const file = 'content-' + hash + '.json'
      files.set(file, text)
      return { file, owners, rows, size: Buffer.byteLength(text) }
    }
    const list = chunks.map(({ owners, rows, part }) => save(part, owners, rows))
    let german = { index: save({}), chunks: list, english: [] as string[] }
    if (other) {
      validateCurriculum(other.document)
      const small = addSteps(
        other.document,
        banks,
        readSteps<GermanSteps>(new URL('steps/', germanFolder)),
      )
      const parts = splitCurriculum(other.document)
      german = {
        index: save(parts.index),
        chunks: parts.chunks.map(({ owners, rows, part }) => save(part, owners, rows)),
        english: Object.keys(other.share).filter(
          (owner) => Math.min(other.share[owner]!, small[owner] ?? 1) < 0.75,
        ),
      }
    }
    const json = (value: unknown) => 'JSON.parse(' + JSON.stringify(JSON.stringify(value)) + ')'
    return (
      'export const index=' +
      json(index) +
      ';export const chunks=' +
      json(list) +
      ';export const german=' +
      json(german)
    )
  }
  return {
    name: 'osblp-content',
    resolveId: (name) => (name === id ? '\0' + id : undefined),
    load(name) {
      if (name !== '\0' + id) return
      const code = build()
      if (this.environment.mode === 'build') {
        for (const [file, text] of files)
          this.emitFile({ type: 'asset', fileName: 'assets/' + file, source: text })
      }
      return code
    },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const text = files.get(request.url?.split('/assets/')[1] ?? '')
        if (!text) return next()
        response.setHeader('Content-Type', 'application/json')
        response.end(text)
      })
    },
  }
}
