import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { defineConfig, type Plugin } from 'vite'

const rootDir = fileURLToPath(new URL('.', import.meta.url))

const CSS_SUBPACKAGES = [
  'motion',
  'primitives',
  'prose',
  'reference',
  'fluid',
  'review',
  'search',
  'reading',
  'settings',
  'blog',
] as const

type CssSubpackage = (typeof CSS_SUBPACKAGES)[number]

const CSS_DEPENDENCIES: Partial<Record<CssSubpackage, readonly CssSubpackage[]>> = {
  prose: ['primitives'],
  reference: ['primitives'],
  search: ['motion'],
  reading: ['motion', 'primitives'],
  blog: ['motion', 'primitives', 'prose', 'reading'],
}

function detectSubpackage(id: string | null | undefined): CssSubpackage | null {
  if (!id) return null
  const normalized = id.replace(/\\/g, '/')
  for (const pkg of CSS_SUBPACKAGES) {
    if (
      normalized.includes(`/src/${pkg}/`) ||
      normalized.startsWith(`src/${pkg}/`) ||
      normalized.startsWith(`${pkg}/`)
    ) {
      return pkg
    }
  }
  return null
}

function akariDeterministicCssPlugin(): Plugin {
  return {
    name: 'akari-deterministic-css',
    apply: 'build',
    generateBundle(_options, bundle) {
      const cssByPackage = new Map<CssSubpackage, string[]>()
      const claimedAssets = new Set<string>()
      const seenPerPackage = new Map<CssSubpackage, Set<string>>()

      for (const pkg of CSS_SUBPACKAGES) {
        cssByPackage.set(pkg, [])
        seenPerPackage.set(pkg, new Set())
      }

      const assignCss = (pkg: CssSubpackage, assetFileName: string) => {
        const asset = bundle[assetFileName]
        if (!asset || asset.type !== 'asset' || !assetFileName.endsWith('.css')) return
        claimedAssets.add(assetFileName)
        const seen = seenPerPackage.get(pkg)!
        if (seen.has(assetFileName)) return
        seen.add(assetFileName)
        const source =
          typeof asset.source === 'string'
            ? asset.source
            : Buffer.from(asset.source).toString('utf8')
        if (source.trim()) {
          cssByPackage.get(pkg)!.push(source.trimEnd())
        }
      }

      for (const item of Object.values(bundle)) {
        if (item.type !== 'chunk') continue
        // Ensure emitted ESM JS files contain no raw .css import statements.
        if (item.code.includes('.css')) {
          item.code = item.code.replace(/^\s*import\s+["'][^"']+\.css["'];?\s*\n?/gm, '')
        }
        const chunkPkg =
          detectSubpackage(item.facadeModuleId) ?? detectSubpackage(item.fileName)
        const importedCss = item.viteMetadata?.importedCss
        if (chunkPkg && importedCss && importedCss.size > 0) {
          for (const cssFile of importedCss) {
            assignCss(chunkPkg, cssFile)
          }
        }
      }

      // Catch any remaining CSS assets not attributed through chunk metadata.
      for (const [fileName, item] of Object.entries(bundle)) {
        if (item.type !== 'asset' || !fileName.endsWith('.css') || claimedAssets.has(fileName)) {
          continue
        }
        let pkg: CssSubpackage | null = null
        for (const orig of item.originalFileNames ?? []) {
          pkg = detectSubpackage(orig)
          if (pkg) break
        }
        if (!pkg) {
          pkg = detectSubpackage(fileName)
        }
        if (pkg) {
          assignCss(pkg, fileName)
        } else {
          claimedAssets.add(fileName)
        }
      }

      // Remove colliding/intermediate emitted CSS assets (e.g. dist/assets/index*.css).
      for (const assetFileName of claimedAssets) {
        delete bundle[assetFileName]
      }

      // Emit deterministic per-subpackage stylesheets.
      for (const pkg of CSS_SUBPACKAGES) {
        const deps = CSS_DEPENDENCIES[pkg] ?? []
        const parts: string[] = []
        for (const dep of deps) {
          parts.push(`@import "../${dep}/style.css";`)
        }
        const ownCss = cssByPackage.get(pkg) ?? []
        parts.push(...ownCss)
        this.emitFile({
          type: 'asset',
          fileName: `${pkg}/style.css`,
          source: parts.length > 0 ? `${parts.join('\n')}\n` : '',
        })
      }

      // Emit aggregate stylesheet.
      const aggregateSource = CSS_SUBPACKAGES.map((pkg) => `@import "./${pkg}/style.css";`).join(
        '\n',
      )
      this.emitFile({
        type: 'asset',
        fileName: 'style.css',
        source: `${aggregateSource}\n`,
      })
    },
  }
}

export default defineConfig({
  plugins: [
    vue({
      template: {
        compilerOptions: {
          isCustomElement: (tag) => tag.startsWith('m3e-'),
        },
      },
    }),
    akariDeterministicCssPlugin(),
  ],
  build: {
    cssCodeSplit: true,
    lib: {
      entry: {
        index: resolve(rootDir, 'src/index.ts'),
        'core/index': resolve(rootDir, 'src/core/index.ts'),
        'gpu/index': resolve(rootDir, 'src/gpu/index.ts'),
        'motion/index': resolve(rootDir, 'src/motion/index.ts'),
        'primitives/index': resolve(rootDir, 'src/primitives/index.ts'),
        'prose/index': resolve(rootDir, 'src/prose/index.ts'),
        'reference/index': resolve(rootDir, 'src/reference/index.ts'),
        'fluid/index': resolve(rootDir, 'src/fluid/index.ts'),
        'review/index': resolve(rootDir, 'src/review/index.ts'),
        'search/index': resolve(rootDir, 'src/search/index.ts'),
        'reading/index': resolve(rootDir, 'src/reading/index.ts'),
        'settings/index': resolve(rootDir, 'src/settings/index.ts'),
        'blog/index': resolve(rootDir, 'src/blog/index.ts'),
      },
      formats: ['es'],
    },
    rolldownOptions: {
      external: ['vue', 'vue/server-renderer', 'three', 'markdown-it', /^@m3e\//],
      output: {
        preserveModules: true,
        preserveModulesRoot: 'src',
        entryFileNames: '[name].js',
        assetFileNames: 'assets/[name][extname]',
      },
    },
  },
})
