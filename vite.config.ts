import { createHash } from 'node:crypto'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  base: '/OpenScienceBasedLearningPlatform/',
  publicDir: false,
  // Keep the router's scroll history in this document, including on first import.
  // Only transform the reviewed MIT module. Its notice ships with the app.
  optimizeDeps: { exclude: ['vue-router'] },
  plugins: [vue(), {
    name: 'document-scroll-memory',
    enforce: 'pre',
    transform(code, id) {
      if (!id.replaceAll('\\', '/').endsWith('/vue-router/dist/devtools-e9b65c50.js')) return
      if (createHash('sha256').update(code).digest('hex') !==
          '14c16dac134c6177969c5f1059d99ef5ab4bbe2d4b0b0d4ae2a3f713ea320569')
        throw Error('Review router storage before building')
      return { code: 'const sessionStorage = Object.create(null)\n' + code, map: null }
    },
  }],
  build: {
    target: 'es2022',
    sourcemap: false,
    assetsInlineLimit: 0,
    license: { fileName: 'licenses.md' },
  },
})
