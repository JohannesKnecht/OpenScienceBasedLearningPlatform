import { fileURLToPath } from 'node:url'
import { mergeConfig, defineConfig, configDefaults } from 'vitest/config'
import viteConfig from './vite.config.ts'

const sample = (file: string) =>
  fileURLToPath(new URL('./src/__tests__/sample/' + file, import.meta.url))

export default mergeConfig(
  viteConfig,
  defineConfig({
    resolve: {
      // The unit tests run on their own sample of courses, so a new lesson never breaks them.
      alias: [
        { find: /^\.\/curriculum\.json$/, replacement: sample('curriculum.json') },
        { find: 'virtual:osblp-content', replacement: sample('content.ts') },
      ],
    },
    test: {
      environment: 'jsdom',
      exclude: [...configDefaults.exclude, 'e2e/**'],
      // Some tests play through three months. A busy machine takes longer for them than the usual five seconds.
      testTimeout: 20_000,
      root: fileURLToPath(new URL('./', import.meta.url)),
    },
  }),
)
