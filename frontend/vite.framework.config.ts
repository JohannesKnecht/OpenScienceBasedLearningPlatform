import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  build: {
    copyPublicDir: false,
    outDir: 'dist-framework',
    lib: {
      entry: fileURLToPath(new URL('./src/framework.ts', import.meta.url)),
      formats: ['es'],
      fileName: 'framework',
      cssFileName: 'workspace',
    },
    rolldownOptions: {
      external: ['vue', 'vue-router'],
    },
  },
})
