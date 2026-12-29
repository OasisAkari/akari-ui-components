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

const GRANULAR_CSS_FILES: Partial<Record<CssSubpackage, readonly string[]>> = {
  primitives: [
    'base.css',
    'patterns.css',
    'energy.css',
    'energy-m3e.css',
    'doc-hint.css',
    'image-preview.css',
    'wavy-divider.css',
  ],
  search: ['trigger.css', 'dock.css', 'dialog.css'],
  reading: ['hero.css', 'toc.css', 'fabs.css', 'pager.css'],
  prose: [
    'callout.css',
    'link-card.css',
    'chat.css',
    'fold-box.css',
    'back-box.css',
    'text-focus.css',
    'manual-anchor.css',
  ],
  blog: ['post-card.css', 'article.css', 'cards.css'],
}

const GRANULAR_MATCHERS: ReadonlyArray<{ target: string; test: (id: string) => boolean }> = [
  // primitives
  { target: 'primitives/patterns.css', test: (id) => /primitives\/patterns\.css$/.test(id) },
  { target: 'primitives/energy-m3e.css', test: (id) => /primitives\/energy-m3e\.css$/.test(id) },
  { target: 'primitives/energy.css', test: (id) => /primitives\/energy\.css$/.test(id) },
  { target: 'primitives/doc-hint.css', test: (id) => /primitives\/DocHint(?:\.vue|\?|$|\.)/.test(id) },
  { target: 'primitives/image-preview.css', test: (id) => /primitives\/ImagePreview(?:\.vue|\?|$|\.)/.test(id) },
  { target: 'primitives/wavy-divider.css', test: (id) => /primitives\/WavyDivider(?:\.vue|\?|$|\.)/.test(id) },
  {
    target: 'primitives/base.css',
    test: (id) => /primitives\/(?:lazy-media\.css|LoadingBar|SocialIcon|AkariLogo)/.test(id),
  },
  // search
  { target: 'search/trigger.css', test: (id) => /search\/SearchTrigger(?:\.vue|\?|$|\.)/.test(id) },
  { target: 'search/dock.css', test: (id) => /search\/SearchDock(?:Field|Layer)?(?:\.vue|\?|$|\.)/.test(id) },
  { target: 'search/dialog.css', test: (id) => /search\/SearchDialog(?:\.vue|\?|$|\.)/.test(id) },
  // reading
  { target: 'reading/hero.css', test: (id) => /reading\/PageHero(?:\.vue|\?|$|\.)/.test(id) },
  { target: 'reading/toc.css', test: (id) => /reading\/TocRail(?:\.vue|\?|$|\.)/.test(id) },
  { target: 'reading/fabs.css', test: (id) => /reading\/ReadingFabs(?:\.vue|\?|$|\.)/.test(id) },
  { target: 'reading/pager.css', test: (id) => /reading\/PagePager(?:\.vue|\?|$|\.)/.test(id) },
  // prose
  { target: 'prose/callout.css', test: (id) => /prose\/(?:CalloutBox|NoticeBox)(?:\.vue|\?|$|\.)/.test(id) },
  { target: 'prose/link-card.css', test: (id) => /prose\/LinkCard(?:\.vue|\?|$|\.)/.test(id) },
  { target: 'prose/chat.css', test: (id) => /prose\/ChatTranscript(?:\.vue|\?|$|\.)/.test(id) },
  { target: 'prose/fold-box.css', test: (id) => /prose\/FoldBox(?:\.vue|\?|$|\.)/.test(id) },
  { target: 'prose/back-box.css', test: (id) => /prose\/BackBox(?:\.vue|\?|$|\.)/.test(id) },
  { target: 'prose/text-focus.css', test: (id) => /prose\/TextFocus(?:\.vue|\?|$|\.)/.test(id) },
  { target: 'prose/manual-anchor.css', test: (id) => /prose\/ManualAnchor(?:\.vue|\?|$|\.)/.test(id) },
  // blog
  {
    target: 'blog/post-card.css',
    test: (id) => /blog\/(?:blog\.css|PostCard|PostCardGrid|PaginationBar)(?:\.vue|\?|$|\.)?/.test(id),
  },
  {
    target: 'blog/article.css',
    test: (id) => /blog\/(?:ArticleHeader|ArticleSurface)(?:\.vue|\?|$|\.)/.test(id),
  },
  {
    target: 'blog/cards.css',
    test: (id) => /blog\/(?:DownloadCard|LicenseCard|SiteNotice|LinkCardGrid)(?:\.vue|\?|$|\.)/.test(id),
  },
]

function normalizeId(id: string | null | undefined): string {
  return (id ?? '').replace(/\\/g, '/')
}

function detectSubpackage(id: string | null | undefined): CssSubpackage | null {
  const normalized = normalizeId(id)
  if (!normalized) return null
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

function detectGranularTarget(ids: readonly string[]): string | null {
  for (const raw of ids) {
    const normalized = normalizeId(raw)
    for (const matcher of GRANULAR_MATCHERS) {
      if (matcher.test(normalized)) {
        return matcher.target
      }
    }
  }
  return null
}

function akariDeterministicCssPlugin(): Plugin {
  return {
    name: 'akari-deterministic-css',
    apply: 'build',
    generateBundle(_options, bundle) {
      const cssByTarget = new Map<string, string[]>()
      const seenPerTarget = new Map<string, Set<string>>()
      const claimedAssets = new Set<string>()

      const ensureTarget = (target: string) => {
        if (!cssByTarget.has(target)) cssByTarget.set(target, [])
        if (!seenPerTarget.has(target)) seenPerTarget.set(target, new Set())
      }

      for (const pkg of CSS_SUBPACKAGES) {
        const granular = GRANULAR_CSS_FILES[pkg]
        if (granular) {
          for (const file of granular) ensureTarget(`${pkg}/${file}`)
        } else {
          ensureTarget(`${pkg}/style.css`)
        }
      }

      const assignCss = (target: string, assetFileName: string) => {
        const asset = bundle[assetFileName]
        if (!asset || asset.type !== 'asset' || !assetFileName.endsWith('.css')) return
        claimedAssets.add(assetFileName)
        ensureTarget(target)
        const seen = seenPerTarget.get(target)!
        if (seen.has(assetFileName)) return
        seen.add(assetFileName)
        const source =
          typeof asset.source === 'string'
            ? asset.source
            : Buffer.from(asset.source).toString('utf8')
        if (source.trim()) {
          cssByTarget.get(target)!.push(source.trimEnd())
        }
      }

      // First pass: map via originalFileNames (most accurate for standalone .css imports like energy.css, patterns.css).
      const assetToChunkIds = new Map<string, string[]>()
      for (const item of Object.values(bundle)) {
        if (item.type !== 'chunk') continue
        // Ensure emitted ESM JS files contain no raw .css import statements.
        if (item.code.includes('.css')) {
          item.code = item.code.replace(/^\s*import\s+["'][^"']+\.css["'];?\s*\n?/gm, '')
        }
        const importedCss = item.viteMetadata?.importedCss
        if (importedCss && importedCss.size > 0) {
          const hintIds = [item.facadeModuleId, item.fileName].filter((x): x is string => Boolean(x))
          for (const cssFile of importedCss) {
            const list = assetToChunkIds.get(cssFile) ?? []
            list.push(...hintIds)
            assetToChunkIds.set(cssFile, list)
          }
        }
      }

      for (const [fileName, item] of Object.entries(bundle)) {
        if (item.type !== 'asset' || !fileName.endsWith('.css')) continue
        const origIds = [...(item.originalFileNames ?? [])]
        const chunkIds = assetToChunkIds.get(fileName) ?? []
        const candidateIds = [...origIds, fileName, ...chunkIds]

        const granular = detectGranularTarget(candidateIds)
        if (granular) {
          assignCss(granular, fileName)
          continue
        }

        let pkg: CssSubpackage | null = null
        for (const id of candidateIds) {
          pkg = detectSubpackage(id)
          if (pkg) break
        }
        if (pkg) {
          const fallback = GRANULAR_CSS_FILES[pkg]?.[0]
          assignCss(fallback ? `${pkg}/${fallback}` : `${pkg}/style.css`, fileName)
        } else {
          claimedAssets.add(fileName)
        }
      }

      // Remove colliding/intermediate emitted CSS assets (e.g. dist/assets/*.css).
      for (const assetFileName of claimedAssets) {
        delete bundle[assetFileName]
      }

      // Emit granular standalone CSS files (zero forced @import of primitives/style.css).
      for (const [target, parts] of cssByTarget) {
        if (target.endsWith('/style.css')) continue
        this.emitFile({
          type: 'asset',
          fileName: target,
          source: parts.length > 0 ? `${parts.join('\n')}\n` : '',
        })
      }

      // Emit deterministic per-subpackage aggregate stylesheets.
      for (const pkg of CSS_SUBPACKAGES) {
        const deps = CSS_DEPENDENCIES[pkg] ?? []
        const parts: string[] = []
        for (const dep of deps) {
          parts.push(`@import "../${dep}/style.css";`)
        }
        const granular = GRANULAR_CSS_FILES[pkg]
        if (granular) {
          for (const file of granular) {
            parts.push(`@import "./${file}";`)
          }
        } else {
          parts.push(...(cssByTarget.get(`${pkg}/style.css`) ?? []))
        }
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
  css: {
    lightningcss: {
      targets: {
        chrome: 120 << 16,
        edge: 120 << 16,
        firefox: 120 << 16,
        safari: (15 << 16) | (4 << 8),
      },
    },
  },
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
