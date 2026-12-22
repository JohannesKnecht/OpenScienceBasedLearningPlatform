import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { offlineBuild } from './scripts/offline-build.ts'

export default defineConfig({
  base: './',
  build: {
    license: { fileName: 'licenses.md' },
    // Pages replaces the entire site on deploy. A tab that is already open must
    // have every route, including the course reader, without fetching old chunks.
    rolldownOptions: { output: { codeSplitting: false } },
    cssCodeSplit: false,
  },
  plugins: [vue(), offlineBuild()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})
