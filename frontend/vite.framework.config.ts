import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  build: {
    copyPublicDir: false,
    outDir: 'dist-framework',
    lib: {
      entry: {
        framework: fileURLToPath(new URL('./src/framework.ts', import.meta.url)),
        subjects: fileURLToPath(new URL('./src/subjects.ts', import.meta.url)),
      },
      formats: ['es'],
      fileName: (_, name) => name + '.js',
      cssFileName: 'workspace',
    },
    rolldownOptions: {
      external: ['vue', 'vue-router'],
    },
  },
})
