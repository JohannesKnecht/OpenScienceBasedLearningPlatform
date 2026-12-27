import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  base: '/OpenScienceBasedLearningPlatform/',
  publicDir: false,
  plugins: [vue()],
  build: {
    target: 'es2022',
    sourcemap: false,
    assetsInlineLimit: 0,
    license: { fileName: 'licenses.md' },
  },
})
