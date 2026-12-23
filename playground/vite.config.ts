import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

const playgroundDir = fileURLToPath(new URL('.', import.meta.url))

export default defineConfig({
  root: playgroundDir,
  plugins: [
    vue({
      template: {
        compilerOptions: {
          isCustomElement: (tag) => tag.startsWith('m3e-'),
        },
      },
    }),
  ],
  server: {
    port: 5173,
  },
  build: {
    outDir: resolve(playgroundDir, 'dist'),
    emptyOutDir: true,
  },
})
