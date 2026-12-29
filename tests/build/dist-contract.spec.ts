import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'

const ROOT = resolve(import.meta.dirname, '../..')
const DIST = resolve(ROOT, 'dist')
const SRC = resolve(ROOT, 'src')

function walkFiles(dir: string): string[] {
  const results: string[] = []
  if (!existsSync(dir)) return results
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    const st = statSync(full)
    if (st.isDirectory()) {
      results.push(...walkFiles(full))
    } else {
      results.push(full)
    }
  }
  return results
}

describe('dist contract & build hygiene', () => {
  it('resolves every package.json#exports entry (JS, DTS, CSS) to existing files', () => {
    const pkg = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8')) as {
      exports: Record<string, string | { types?: string; import?: string }>
    }

    for (const [subpath, target] of Object.entries(pkg.exports)) {
      if (subpath === './dist/*') continue
      if (typeof target === 'string') {
        expect(existsSync(resolve(ROOT, target)), `${subpath} -> ${target}`).toBe(true)
      } else {
        if (target.types) {
          expect(existsSync(resolve(ROOT, target.types)), `${subpath} types -> ${target.types}`).toBe(true)
        }
        if (target.import) {
          expect(existsSync(resolve(ROOT, target.import)), `${subpath} import -> ${target.import}`).toBe(true)
        }
      }
    }
  })

  it('imports every JS subpath entry cleanly in Node ESM', async () => {
    const pkg = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8')) as {
      exports: Record<string, string | { types?: string; import?: string }>
    }

    for (const [subpath, target] of Object.entries(pkg.exports)) {
      if (typeof target !== 'object' || !target.import) continue
      const abs = resolve(ROOT, target.import)
      await expect(import(pathToFileURL(abs).href), `Node ESM import ${subpath}`).resolves.toBeDefined()
    }
  })

  it('emits deterministic non-empty CSS files with no colliding assets/index*.css', () => {
    const cssSubpaths = [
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
    ]
    const granularSubpaths = [
      'primitives/base.css',
      'primitives/patterns.css',
      'primitives/energy.css',
      'primitives/energy-m3e.css',
      'primitives/doc-hint.css',
      'primitives/image-preview.css',
      'primitives/wavy-divider.css',
      'search/trigger.css',
      'search/dock.css',
      'search/dialog.css',
      'reading/hero.css',
      'reading/toc.css',
      'reading/fabs.css',
      'reading/pager.css',
      'prose/callout.css',
      'prose/link-card.css',
      'prose/chat.css',
      'prose/fold-box.css',
      'prose/back-box.css',
      'prose/text-focus.css',
      'prose/manual-anchor.css',
      'blog/post-card.css',
      'blog/article.css',
      'blog/cards.css',
    ]
    expect(existsSync(resolve(DIST, 'style.css'))).toBe(true)
    expect(readFileSync(resolve(DIST, 'style.css'), 'utf8').trim().length).toBeGreaterThan(0)

    for (const pkg of cssSubpaths) {
      const cssPath = resolve(DIST, pkg, 'style.css')
      expect(existsSync(cssPath), `dist/${pkg}/style.css`).toBe(true)
      expect(readFileSync(cssPath, 'utf8').trim().length, `non-empty dist/${pkg}/style.css`).toBeGreaterThan(0)
    }

    for (const rel of granularSubpaths) {
      const cssPath = resolve(DIST, rel)
      expect(existsSync(cssPath), `dist/${rel}`).toBe(true)
      const content = readFileSync(cssPath, 'utf8').trim()
      expect(content.length, `non-empty dist/${rel}`).toBeGreaterThan(0)
      expect(content, `standalone granular dist/${rel}`).not.toContain('@import "../primitives/style.css"')
    }

    expect(readFileSync(resolve(DIST, 'prose/style.css'), 'utf8')).toContain(
      '@import "../primitives/style.css"',
    )
    expect(readFileSync(resolve(DIST, 'reference/style.css'), 'utf8')).toContain(
      '@import "../primitives/style.css"',
    )
    expect(readFileSync(resolve(DIST, 'search/style.css'), 'utf8')).toContain(
      '@import "../motion/style.css"',
    )
    const readingCss = readFileSync(resolve(DIST, 'reading/style.css'), 'utf8')
    expect(readingCss).toContain('@import "../motion/style.css"')
    expect(readingCss).toContain('@import "../primitives/style.css"')
    const blogCss = readFileSync(resolve(DIST, 'blog/style.css'), 'utf8')
    expect(blogCss).toContain('@import "../motion/style.css"')
    expect(blogCss).toContain('@import "../primitives/style.css"')
    expect(blogCss).toContain('@import "../prose/style.css"')
    expect(blogCss).toContain('@import "../reading/style.css"')
    for (const file of [
      'base.css',
      'patterns.css',
      'energy.css',
      'energy-m3e.css',
      'doc-hint.css',
      'image-preview.css',
      'wavy-divider.css',
    ]) {
      expect(readFileSync(resolve(DIST, 'primitives/style.css'), 'utf8')).toContain(
        `@import "./${file}";`,
      )
    }

    for (const bad of ['index.css', 'index2.css', 'index3.css', 'index4.css']) {
      expect(existsSync(resolve(DIST, 'assets', bad)), `unexpected dist/assets/${bad}`).toBe(false)
    }
  })

  it('contains no raw .css imports in emitted JS/DTS and no miscompiled bare dark selectors in CSS', () => {
    const bareDarkRe = /(?:^|[}\s]):is\(\[scheme=['"]?dark['"]?\],\s*\[data-theme=['"]?dark['"]?\](?:,\s*\.dark)?\)\s*\{/

    for (const file of walkFiles(DIST)) {
      if (file.endsWith('.js')) {
        const code = readFileSync(file, 'utf8')
        expect(code, `raw CSS import in ${file}`).not.toMatch(/^\s*import\s+["'][^"']+\.css["']/m)
      }
      if (file.endsWith('.d.ts')) {
        const dts = readFileSync(file, 'utf8')
        expect(dts, `raw CSS import in ${file}`).not.toMatch(/^\s*import\s+["'][^"']+\.css["']/m)
      }
      if (file.endsWith('.css')) {
        const css = readFileSync(file, 'utf8')
        expect(css, `bare dark selector in ${file}`).not.toMatch(bareDarkRe)
      }
    }
  })

  it('emits valid comma-separated pattern tile selectors for all 5 patterns in dist/primitives/patterns.css', () => {
    const css = readFileSync(resolve(DIST, 'primitives/patterns.css'), 'utf8')
    expect(readFileSync(resolve(DIST, 'primitives/style.css'), 'utf8')).toContain(
      '@import "./patterns.css";',
    )
    // Pseudo-elements are invalid inside :is(), which would silently drop the whole rule.
    expect(css).not.toMatch(/:is\([^)]*::?(?:before|after)\b/)

    for (const name of ['dots', 'grid', 'plus', 'diagonal', 'waves']) {
      const layerRe = new RegExp(
        `\\[data-akari-pattern=['"]?${name}['"]?\\]\\s*\\[data-akari-pattern-layer\\]`,
      )
      const litBeforeRe = new RegExp(
        `\\[data-akari-pattern=['"]?${name}['"]?\\]\\s*\\[data-akari-lit\\]:not\\(\\[data-akari-lit=['"]?custom['"]?\\]\\)::?(?:before)\\b`,
      )
      expect(css, `${name} layer selector`).toMatch(layerRe)
      expect(css, `${name} lit ::before selector`).toMatch(litBeforeRe)
    }

    const tileMatches = css.match(/--akari-pattern-tile\s*:/g) ?? []
    expect(tileMatches.length).toBeGreaterThanOrEqual(5)
  })

  it('preserves granular tree-shaking and lazy dependency isolation in dist/', () => {
    const calloutJs = resolve(DIST, 'prose/CalloutBox.vue.js')
    const linkCardJs = resolve(DIST, 'prose/LinkCard.vue.js')
    expect(existsSync(calloutJs)).toBe(true)
    expect(existsSync(linkCardJs)).toBe(true)
    expect(readFileSync(calloutJs, 'utf8')).not.toContain('markdown-it')
    expect(readFileSync(linkCardJs, 'utf8')).not.toContain('markdown-it')

    const commandParserJs = resolve(DIST, 'reference/commandParser.js')
    expect(existsSync(commandParserJs)).toBe(true)
    const parserCode = readFileSync(commandParserJs, 'utf8')
    expect(parserCode).not.toContain('@m3e/')
    expect(parserCode).not.toMatch(/from\s+["']vue["']/)

    const coreIndexJs = resolve(DIST, 'core/index.js')
    expect(readFileSync(coreIndexJs, 'utf8')).not.toContain('gpu/detect')

    for (const pureRel of [
      'motion/tween.js',
      'motion/curves.js',
      'motion/reveal.js',
      'search/highlight.js',
      'search/dock.js',
      'primitives/loading.js',
      'primitives/patterns.js',
      'reading/toc.js',
      'reading/hero.js',
      'settings/constants.js',
      'settings/settings.js',
      'settings/scheme.js',
      'blog/pagination.js',
    ]) {
      const pureAbs = resolve(DIST, pureRel)
      expect(existsSync(pureAbs), `dist/${pureRel}`).toBe(true)
      const pureCode = readFileSync(pureAbs, 'utf8')
      expect(pureCode, `vue import in ${pureRel}`).not.toMatch(/from\s+["']vue["']/)
      expect(pureCode, `@m3e/ import in ${pureRel}`).not.toContain('@m3e/')
    }

    const gpuFiles = walkFiles(resolve(DIST, 'gpu'))
    for (const file of gpuFiles) {
      if (file.endsWith('.js')) {
        expect(readFileSync(file, 'utf8'), `vue import in ${file}`).not.toMatch(/from\s+["']vue["']/)
      }
    }

    const threeImporters: string[] = []
    for (const file of walkFiles(DIST)) {
      if (!file.endsWith('.js')) continue
      const code = readFileSync(file, 'utf8')
      if (/from\s+["']three["']/.test(code) || /import\(["']three["']\)/.test(code)) {
        threeImporters.push(file.slice(DIST.length + 1).replace(/\\/g, '/'))
      }
    }
    expect(threeImporters.sort()).toEqual(['fluid/vine3d.js', 'fluid/vinePlan.js'])

    // Verify vinePlan.js is only statically imported by vine3d.js, and vine3d.js is only dynamically imported.
    for (const file of walkFiles(DIST)) {
      if (!file.endsWith('.js')) continue
      const rel = file.slice(DIST.length + 1).replace(/\\/g, '/')
      const code = readFileSync(file, 'utf8')
      if (rel !== 'fluid/vine3d.js' && /vinePlan\.js/.test(code)) {
        throw new Error(`Unexpected vinePlan.js import in ${rel}`)
      }
      if (/from\s+["'][^"']*vine3d\.js["']/.test(code)) {
        throw new Error(`Unexpected static vine3d.js import in ${rel}`)
      }
    }
  })
})

describe('source zero-coupling hygiene', () => {
  const forbiddenOutsideVitePress: Array<[string, RegExp]> = [
    ['vitepress', /\bvitepress\b/],
    ['virtual:akari', /virtual:akari/],
    ['.akari-prose', /\.akari-prose/],
    ['html.dark', /html\.dark/],
    ['useAkariConfig', /\buseAkariConfig\b/],
    ['.akari-frame', /\.akari-frame/],
    ['.vp-doc', /\.vp-doc/],
    ['--akari-doc-', /--akari-doc-/],
    ['--akari-page-', /--akari-page-/],
    ['--vp-', /--vp-/],
    [':global(:is(', /:global\(:is\(/],
    ['<AkariFluidWall', /<AkariFluidWall/],
    ['akaribot', /akaribot/i],
    ['QQBot', /QQBot/i],
    ['Discord', /Discord/i],
    ['Telegram', /Telegram/i],
    ['KOOK', /KOOK/],
    ['superuser', /superuser/i],
    ['database/models.py', /database\/models\.py/],
    ['config/global', /config\/global/],
  ]

  it('has zero forbidden framework, CSS, or domain couplings across src/**', () => {
    const violations: string[] = []

    for (const file of walkFiles(SRC)) {
      const rel = file.slice(SRC.length + 1).replace(/\\/g, '/')
      const content = readFileSync(file, 'utf8')

      for (const [label, pattern] of forbiddenOutsideVitePress) {
        if (pattern.test(content)) {
          violations.push(`${rel}: matched ${label}`)
        }
      }
    }

    expect(violations).toEqual([])
  })

  it('has zero VitePress references in package.json or dist/', () => {
    const pkg = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8')) as {
      exports?: Record<string, unknown>
      dependencies?: Record<string, string>
      peerDependencies?: Record<string, string>
      peerDependenciesMeta?: Record<string, unknown>
      devDependencies?: Record<string, string>
    }

    expect(pkg.exports).not.toHaveProperty('./vitepress')
    expect(pkg.dependencies ?? {}).not.toHaveProperty('vitepress')
    expect(pkg.peerDependencies ?? {}).not.toHaveProperty('vitepress')
    expect(pkg.peerDependenciesMeta ?? {}).not.toHaveProperty('vitepress')
    expect(pkg.devDependencies ?? {}).not.toHaveProperty('vitepress')
    expect(existsSync(resolve(DIST, 'vitepress'))).toBe(false)
    expect(existsSync(resolve(SRC, 'vitepress'))).toBe(false)
    expect(pkg.exports).not.toHaveProperty('./pixel-preview')
    expect(pkg.exports).not.toHaveProperty('./pixel-preview/style.css')
    expect(existsSync(resolve(DIST, 'pixel-preview'))).toBe(false)
    expect(existsSync(resolve(SRC, 'pixel-preview'))).toBe(false)
  })
})
