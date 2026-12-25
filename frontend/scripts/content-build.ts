import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import type { Plugin } from 'vite'
import type { CurriculumDocument } from '../src/content/model.ts'
import { splitCurriculum } from '../src/content/split.ts'
import { translated, type Translations } from '../src/content/translate.ts'
import { validateCurriculum } from '../src/content/validate.ts'

const source = new URL('../src/content/curriculum.json', import.meta.url)
const germanFolder = new URL('../../content/de/', import.meta.url)
const id = 'virtual:osblp-content'

function readGerman() {
  const texts: Translations = {}
  if (!existsSync(germanFolder)) return texts
  for (const file of readdirSync(germanFolder)) {
    if (file !== 'terms.json')
      Object.assign(texts, JSON.parse(readFileSync(new URL(file, germanFolder), 'utf8')))
  }
  return texts
}

// The entry script carries only the course index. Texts follow as separate files.
// The complete document is validated here, so the browser does not repeat it.
export function contentBuild(): Plugin {
  const files = new Map<string, string>()
  function build() {
    if (!existsSync(source)) throw new Error('Compile the courses first: npm run content:generate')
    const document = JSON.parse(readFileSync(source, 'utf8')) as CurriculumDocument
    validateCurriculum(document)
    // Component tests start with every text in place. Loading has its own tests.
    const { index, chunks } = process.env.VITEST
      ? { index: document, chunks: [] }
      : splitCurriculum(document)
    files.clear()
    const save = (value: unknown, owners: string[] = []) => {
      const text = JSON.stringify(value)
      const hash = createHash('sha256').update(text).digest('hex').slice(0, 12)
      const file = 'content-' + hash + '.json'
      files.set(file, text)
      return { file, owners, size: Buffer.byteLength(text) }
    }
    const list = chunks.map(({ owners, part }) => save(part, owners))
    let german = { index: save({}), chunks: list, english: [] as string[] }
    if (!process.env.VITEST) {
      const { document: other, share } = translated(document, readGerman())
      validateCurriculum(other)
      const parts = splitCurriculum(other)
      german = {
        index: save(parts.index),
        chunks: parts.chunks.map(({ owners, part }) => save(part, owners)),
        english: Object.keys(share).filter((owner) => share[owner]! < 0.75),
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
