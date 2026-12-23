import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { contentBuild } from './scripts/content-build.ts'
import { offlineBuild } from './scripts/offline-build.ts'

export default defineConfig({
  base: './',
  build: {
    license: { fileName: 'licenses.md' },
    // Pages replaces the entire site on deploy. A tab that is already open must
    // have every route, including the course reader, without fetching old chunks.
    // The app loads all course texts soon after it opens for the same reason.
    rolldownOptions: { output: { codeSplitting: false } },
    cssCodeSplit: false,
  },
  plugins: [vue(), contentBuild(), offlineBuild()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})
