import { fileURLToPath } from 'node:url'
import { mergeConfig, defineConfig, configDefaults } from 'vitest/config'
import viteConfig from './vite.config.ts'

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: 'jsdom',
      exclude: [...configDefaults.exclude, 'e2e/**'],
      // Some tests play through three months. A busy machine takes longer for them than the usual five seconds.
      testTimeout: 20_000,
      root: fileURLToPath(new URL('./', import.meta.url)),
    },
  }),
)
