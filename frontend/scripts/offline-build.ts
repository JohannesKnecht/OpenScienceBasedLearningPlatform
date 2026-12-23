import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Plugin } from 'vite'

// Use the same portable file for the download and the offline navigation fallback.
// Select only this build's entry and fonts. Historical Pages chunks are unrelated.
export function offlineBuild(): Plugin {
  return {
    name: 'osblp-offline',
    apply: 'build',
    enforce: 'post',
    writeBundle({ dir }, bundle) {
      if (!dir) throw Error('Expected a Pages output directory')
      const read = (file: string) => readFileSync(join(dir, file), 'utf8')
      const html = read('index.html')
      const entry = html.match(
        /<script type="module"[^>]* src="\.\/(assets\/[\w-]+\.js)"><\/script>/,
      )
      const style = html.match(/<link rel="stylesheet"[^>]* href="\.\/(assets\/[\w-]+\.css)">/)
      if (!entry?.[1] || !style?.[1])
        throw Error('Expected one script and stylesheet for offline use')
      const used = new Set([entry[1], style[1]])
      const js = read(entry[1])
      const css = read(style[1]).replace(
        /url\(\.\/([\w-]+\.(woff2?|ttf))\)/g,
        (_, file: string, type: string) => {
          const path = 'assets/' + file
          used.add(path)
          const font = readFileSync(join(dir, path)).toString('base64')
          return 'url(data:font/' + type + ';base64,' + font + ')'
        },
      )
      let texts = ''
      for (const file of Object.keys(bundle)) {
        const text = file.match(/^assets\/(content-[a-f0-9]+\.json)$/)?.[1]
        if (text) {
          const json = read(file).replaceAll('<', '\\u003c')
          texts += '<script type="application/json" id="' + text + '">' + json + '</script>'
        } else if (file.startsWith('assets/') && !used.has(file)) {
          throw Error('Unbundled offline asset: ' + file)
        }
      }
      const notices = ['licenses.md', 'THIRD-PARTY-NOTICES.txt', 'Plus-Jakarta-Sans-LICENSE.txt']
        .map(read)
        .join('\n\n')
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
      const portable = html
        .replace('</body>', () => texts + '<pre hidden id="licenses">' + notices + '</pre></body>')
        .replace(style[0], () => '<style>' + css + '</style>')
        .replace(
          entry[0],
          () => '<script type="module">' + js.replace(/<\/script/gi, '<\\/script') + '</script>',
        )
      const integrity = 'sha256-' + createHash('sha256').update(portable).digest('base64')
      const worker = readFileSync(new URL('./offline-worker.js', import.meta.url), 'utf8')
      writeFileSync(join(dir, 'offline.html'), portable)
      writeFileSync(join(dir, 'offline-worker.js'), worker.replace('BUILD_INTEGRITY', integrity))
    },
  }
}
