import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

const rootDir = fileURLToPath(new URL('.', import.meta.url))

export default defineConfig({
  plugins: [
    vue({
      template: {
        compilerOptions: {
          isCustomElement: (tag) => tag.startsWith('m3e-'),
        },
      },
    }),
  ],
  build: {
    cssCodeSplit: true,
    lib: {
      entry: {
        index: resolve(rootDir, 'src/index.ts'),
        'core/index': resolve(rootDir, 'src/core/index.ts'),
        'gpu/index': resolve(rootDir, 'src/gpu/index.ts'),
        'primitives/index': resolve(rootDir, 'src/primitives/index.ts'),
        'prose/index': resolve(rootDir, 'src/prose/index.ts'),
        'reference/index': resolve(rootDir, 'src/reference/index.ts'),
        'fluid/index': resolve(rootDir, 'src/fluid/index.ts'),
        'review/index': resolve(rootDir, 'src/review/index.ts'),
        'pixel-preview/index': resolve(rootDir, 'src/pixel-preview/index.ts'),
        'vitepress/index': resolve(rootDir, 'src/vitepress/index.ts'),
      },
      formats: ['es'],
    },
    rolldownOptions: {
      external: ['vue', 'vue/server-renderer', 'three', 'vitepress', 'markdown-it', /^@m3e\//],
      output: {
        entryFileNames: '[name].js',
        chunkFileNames: 'chunks/[name]-[hash].js',
        assetFileNames: 'assets/[name][extname]',
      },
    },
  },
})
