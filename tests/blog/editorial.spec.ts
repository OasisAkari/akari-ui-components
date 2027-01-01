// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createApp, createSSRApp, defineComponent, h, nextTick } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import type { Component } from 'vue'
import {
  provideHeroBackdrops,
  provideUiContext,
  provideUiVariants,
  type AkariUiContext,
  type AkariVariantMap,
} from '../../src/core'
import { createSharedAnchorRegistry, provideSharedAnchors } from '../../src/motion'
import {
  BLOG_ARTICLE_HEADER_LOCALES,
  BLOG_DOWNLOAD_LOCALES,
  BLOG_LICENSE_LOCALES,
  BLOG_NOTICE_LOCALES,
  BLOG_PAGINATION_LOCALES,
  BLOG_POST_CARD_LOCALES,
} from '../../src/blog/i18n'
import { clampPage, parsePageCommit, sanitizePageInput } from '../../src/blog/pagination'
import ArticleHeader from '../../src/blog/ArticleHeader.vue'
import ArticleSurface from '../../src/blog/ArticleSurface.vue'
import LicenseCard from '../../src/blog/LicenseCard.vue'
import LinkCardGrid from '../../src/blog/LinkCardGrid.vue'
import PaginationBar from '../../src/blog/PaginationBar.vue'

const cleanups: Array<() => void> = []

beforeAll(() => {
  if (typeof HTMLElement.prototype.attachInternals !== 'function') {
    Object.defineProperty(HTMLElement.prototype, 'attachInternals', {
      configurable: true,
      value() {
        return {
          states: new Set<string>(),
          setFormValue() {},
          setValidity() {},
          checkValidity: () => true,
          reportValidity: () => true,
          role: null,
          ariaDisabled: null,
        }
      },
    })
  }
})

afterEach(() => {
  while (cleanups.length) {
    cleanups.pop()?.()
  }
  document.body.innerHTML = ''
  vi.restoreAllMocks()
})

function mountWith<P extends Record<string, unknown>>(
  component: object,
  props: P,
  options?: {
    context?: AkariUiContext
    variants?: AkariVariantMap
    registry?: ReturnType<typeof createSharedAnchorRegistry>
    backdrops?: Record<string, Component>
  },
) {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const app = createApp(
    defineComponent({
      setup() {
        if (options?.context) provideUiContext(options.context)
        if (options?.variants) provideUiVariants(options.variants)
        if (options?.registry) provideSharedAnchors(options.registry)
        if (options?.backdrops) provideHeroBackdrops(options.backdrops)
        return () => h(component, props)
      },
    }),
  )
  app.mount(container)
  cleanups.push(() => app.unmount())
  return container
}

function renderWith<P extends Record<string, unknown>>(
  component: object,
  props: P,
  options?: { context?: AkariUiContext; variants?: AkariVariantMap },
): Promise<string> {
  const app = createSSRApp(
    defineComponent({
      setup() {
        if (options?.context) provideUiContext(options.context)
        if (options?.variants) provideUiVariants(options.variants)
        return () => h(component, props)
      },
    }),
  )
  return renderToString(app)
}

describe('blog/i18n', () => {
  it('ships all 6 locales for every blog namespace', () => {
    const bundles = [
      BLOG_POST_CARD_LOCALES,
      BLOG_PAGINATION_LOCALES,
      BLOG_ARTICLE_HEADER_LOCALES,
      BLOG_LICENSE_LOCALES,
      BLOG_NOTICE_LOCALES,
      BLOG_DOWNLOAD_LOCALES,
    ]
    for (const bundle of bundles) {
      expect(Object.keys(bundle)).toEqual(['en', 'zh', 'ja', 'ko', 'fr', 'ar'])
    }
  })
})

describe('blog/pagination (pure helpers)', () => {
  it('stays free of vue and @m3e imports', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/blog/pagination.ts'), 'utf8')
    expect(source).not.toMatch(/from\s+['"]vue['"]/)
    expect(source).not.toMatch(/@m3e\//)
  })

  it('sanitizes input to ASCII digits only', () => {
    expect(sanitizePageInput('p-12a3!')).toBe('123')
    expect(sanitizePageInput('')).toBe('')
    expect(sanitizePageInput('abc')).toBe('')
  })

  it('clamps page values and handles non-finite inputs safely', () => {
    expect(clampPage(0, 5)).toBe(1)
    expect(clampPage(-3, 5)).toBe(1)
    expect(clampPage(9, 5)).toBe(5)
    expect(clampPage(3.9, 5)).toBe(3)
    expect(clampPage(Number.NaN, 5)).toBe(1)
    expect(clampPage(Number.POSITIVE_INFINITY, 5)).toBe(1)
    expect(clampPage(2, 0)).toBe(1)
    expect(clampPage(2, Number.NaN)).toBe(1)
  })

  it('validates committed page strings against bounds', () => {
    expect(parsePageCommit('0', 5)).toEqual({ valid: false })
    expect(parsePageCommit('6', 5)).toEqual({ valid: false })
    expect(parsePageCommit('', 5)).toEqual({ valid: false })
    expect(parsePageCommit('   ', 5)).toEqual({ valid: false })
    expect(parsePageCommit('2a', 5)).toEqual({ valid: false })
    expect(parsePageCommit('3', 5)).toEqual({ valid: true, page: 3 })
    expect(parsePageCommit(' 5 ', 5)).toEqual({ valid: true, page: 5 })
    expect(parsePageCommit('1', Number.NaN)).toEqual({ valid: true, page: 1 })
    expect(parsePageCommit('2', Number.NaN)).toEqual({ valid: false })
  })
})

describe('PaginationBar', () => {
  it('disables prev on page 1 and next on last page, and emits updates on valid clicks', async () => {
    const onUpdate = vi.fn()
    const elFirst = mountWith(PaginationBar, {
      currentPage: 1,
      totalPages: 4,
      'onUpdate:currentPage': onUpdate,
    })
    const buttons = elFirst.querySelectorAll<HTMLElement & { disabled?: boolean }>('m3e-icon-button')
    expect(Boolean(buttons[0]?.disabled) || buttons[0]?.hasAttribute('disabled')).toBe(true)
    expect(buttons[0]?.getAttribute('aria-disabled')).toBe('true')
    expect(Boolean(buttons[1]?.disabled) || buttons[1]?.hasAttribute('disabled')).toBe(false)

    buttons[0]?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(onUpdate).not.toHaveBeenCalled()

    buttons[1]?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(onUpdate).toHaveBeenCalledWith(2)

    const onLastUpdate = vi.fn()
    const elLast = mountWith(PaginationBar, {
      currentPage: 4,
      totalPages: 4,
      'onUpdate:currentPage': onLastUpdate,
    })
    const lastButtons = elLast.querySelectorAll<HTMLElement & { disabled?: boolean }>('m3e-icon-button')
    expect(Boolean(lastButtons[0]?.disabled) || lastButtons[0]?.hasAttribute('disabled')).toBe(false)
    expect(Boolean(lastButtons[1]?.disabled) || lastButtons[1]?.hasAttribute('disabled')).toBe(true)
    expect(lastButtons[1]?.getAttribute('aria-disabled')).toBe('true')
  })

  it('commits valid Enter/blur input and reverts + announces invalid input', async () => {
    const onUpdate = vi.fn()
    const onInvalid = vi.fn()
    const el = mountWith(
      PaginationBar,
      {
        currentPage: 2,
        totalPages: 5,
        'onUpdate:currentPage': onUpdate,
        onInvalidInput: onInvalid,
      },
      { variants: { PaginationBar: { type: 'minimal' } } },
    )
    expect(el.querySelector('[data-type="minimal"]')).not.toBeNull()

    const input = el.querySelector<HTMLInputElement>('input.akari-pagination__input')!
    expect(input.style.getPropertyValue('--akari-pager-chars')).toBe('1')

    // Valid commit via Enter
    input.value = '4'
    input.dispatchEvent(new Event('input'))
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    await nextTick()
    expect(onUpdate).toHaveBeenCalledWith(4)
    expect(onInvalid).not.toHaveBeenCalled()

    // Invalid commit via blur (> totalPages)
    input.value = '99'
    input.dispatchEvent(new Event('input'))
    input.dispatchEvent(new FocusEvent('blur'))
    await nextTick()
    expect(onInvalid).toHaveBeenCalledWith('99')
    expect(input.value).toBe('2')
    expect(el.querySelector('[role="status"]')?.textContent?.trim()).toBe(
      'Enter a page number between 1 and 5.',
    )

    // Empty commit via Enter
    input.value = ''
    input.dispatchEvent(new Event('input'))
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    await nextTick()
    expect(onInvalid).toHaveBeenCalledWith('')
    expect(input.value).toBe('2')
  })
})

describe('ArticleHeader', () => {
  it('renders focusable h1, resolves safe day/night covers, shows last-updated banner, and emits selectCategory', async () => {
    const onSelectCategory = vi.fn()
    const el = mountWith(
      ArticleHeader,
      {
        title: 'Hello World',
        subtitle: 'Launch notes',
        date: '2026-12-01',
        formattedDate: 'Dec 1, 2026',
        lastUpdated: '2026-12-10',
        formattedLastUpdated: 'Dec 10, 2026',
        categories: ['Release', 'Design'],
        cover: '/img/day.png',
        coverDark: '/img/night.png',
        views: 42,
        readingTime: 5,
        author: 'Alex',
        onSelectCategory,
      },
      { context: { resolveUrl: (href) => `/site${href}` } },
    )

    const heading = el.querySelector('h1.akari-article-header__title')
    expect(heading?.getAttribute('tabindex')).toBe('-1')
    expect(heading?.textContent?.trim()).toBe('Hello World')

    const imgs = el.querySelectorAll('img.akari-article-header__cover')
    expect(imgs).toHaveLength(2)
    expect(imgs[0]?.getAttribute('src')).toBe('/site/img/day.png')
    expect(imgs[1]?.getAttribute('src')).toBe('/site/img/night.png')
    expect(el.querySelector('.akari-article-header__updated')?.textContent).toContain(
      'Last updated Dec 10, 2026',
    )
    expect(el.textContent).toContain('42 views')
    expect(el.textContent).toContain('5 min read')
    expect(el.textContent).toContain('By Alex')

    const chips = el.querySelectorAll<HTMLButtonElement>('button.akari-article-header__chip')
    expect(chips).toHaveLength(2)
    chips[1]?.click()
    expect(onSelectCategory).toHaveBeenCalledWith('Design')
  })

  it('strips unsafe cover URLs and registers shared anchors when sharedTransition is true', async () => {
    const registry = createSharedAnchorRegistry()
    const el = mountWith(
      ArticleHeader,
      {
        title: 'Shared Post',
        date: '2026-12-01',
        cover: 'javascript:alert(1)',
        coverDark: 'data:text/html,<script>',
        sharedTransition: true,
      },
      {
        context: { pagePath: '/posts/shared' },
        registry,
      },
    )
    await nextTick()

    expect(el.querySelectorAll('img')).toHaveLength(0)
    const slots = registry.getById('/posts/shared').map((entry) => entry.slot).sort()
    expect(slots).toEqual(['meta', 'surface', 'title'])

    const withCoverRegistry = createSharedAnchorRegistry()
    mountWith(
      ArticleHeader,
      {
        title: 'Shared Cover Post',
        date: '2026-12-01',
        cover: '/cover.png',
        sharedId: 'post-42',
        sharedTransition: true,
      },
      { registry: withCoverRegistry },
    )
    await nextTick()
    expect(withCoverRegistry.getById('post-42').map((entry) => entry.slot).sort()).toEqual([
      'cover',
      'meta',
      'surface',
      'title',
    ])
    expect(el.querySelector('.akari-article-header__surface')).not.toBeNull()
  })

  it('deduplicates surface anchor when ArticleHeader is embedded in ArticleSurface', async () => {
    const registry = createSharedAnchorRegistry()
    const container = document.createElement('div')
    document.body.appendChild(container)
    const app = createApp(
      defineComponent({
        setup() {
          provideSharedAnchors(registry)
          return () =>
            h(
              ArticleSurface,
              {
                sharedId: 'post-unified',
                sharedTransition: true,
                type: 'filled',
                accentColor: '#6750A4',
              },
              {
                header: () =>
                  h(ArticleHeader, {
                    title: 'Unified Article',
                    date: '2026-12-01',
                    cover: '/cover.png',
                    sharedTransition: true,
                  }),
                default: () => h('p', 'Article body copy.'),
              },
            )
        },
      }),
    )
    app.mount(container)
    cleanups.push(() => app.unmount())
    await nextTick()

    const header = container.querySelector('header.akari-article-header')
    expect(header?.getAttribute('data-embedded')).toBe('true')
    expect(container.querySelector('.akari-article-header__surface')).toBeNull()
    expect(container.querySelector('.akari-article-surface__plate')).not.toBeNull()

    const entries = registry.getById('post-unified')
    const surfaceEntries = entries.filter((e) => e.slot === 'surface')
    expect(surfaceEntries).toHaveLength(1)
    expect(surfaceEntries[0]?.element.classList.contains('akari-article-surface__plate')).toBe(true)
    expect(entries.some((e) => e.slot === 'content' && e.kind === 'content')).toBe(true)
  })

  it('registers categories, subtitle, and updated anchors when present on ArticleHeader', async () => {
    const registry = createSharedAnchorRegistry()
    mountWith(
      ArticleHeader,
      {
        title: 'Full Header',
        subtitle: 'Detailed subtitle',
        date: '2026-12-01',
        lastUpdated: '2026-12-05',
        categories: ['Motion', 'Design'],
        sharedId: 'full-header',
        sharedTransition: true,
      },
      { registry },
    )
    await nextTick()

    const entries = registry.getById('full-header')
    expect(entries.map((e) => e.slot).sort()).toEqual([
      'categories',
      'meta',
      'subtitle',
      'surface',
      'title',
      'updated',
    ])
    expect(entries.find((e) => e.slot === 'categories')?.kind).toBe('text')
    expect(entries.find((e) => e.slot === 'subtitle')?.kind).toBe('content')
    expect(entries.find((e) => e.slot === 'updated')?.kind).toBe('content')
  })

  it('composes PageHero for split, banner, and minimal (with cover) with disjoint shared anchors inside ArticleSurface', async () => {
    for (const heroType of ['split', 'banner', 'minimal'] as const) {
      const registry = createSharedAnchorRegistry()
      const onSelectCategory = vi.fn()
      const container = document.createElement('div')
      document.body.appendChild(container)
      const app = createApp(
        defineComponent({
          setup() {
            provideSharedAnchors(registry)
            return () =>
              h(
                ArticleSurface,
                {
                  sharedId: `post-${heroType}`,
                  sharedTransition: true,
                },
                {
                  header: () =>
                    h(ArticleHeader, {
                      title: `Hero ${heroType}`,
                      subtitle: 'Supporting subtitle',
                      date: '2026-12-01',
                      lastUpdated: '2026-12-05',
                      categories: ['Motion', 'Design'],
                      cover: '/cover.png',
                      pattern: 'grid',
                      type: heroType,
                      sharedTransition: true,
                      onSelectCategory,
                    }),
                  default: () => h('p', 'Article body.'),
                },
              )
          },
        }),
      )
      app.mount(container)
      cleanups.push(() => app.unmount())
      await nextTick()

      const heroEl = container.querySelector('.akari-page-hero')
      expect(heroEl).not.toBeNull()
      expect(heroEl?.tagName).toBe('DIV')
      expect(heroEl?.getAttribute('data-type')).toBe(heroType)
      expect(heroEl?.getAttribute('data-embedded')).toBe('true')
      expect(heroEl?.getAttribute('data-akari-pattern')).toBe('grid')

      const chip = container.querySelector<HTMLButtonElement>('button.akari-article-header__chip')!
      chip.click()
      expect(onSelectCategory).toHaveBeenCalledWith('Motion')
      expect(container.querySelector('.akari-article-header__meta')?.textContent).toContain('2026-12-01')
      expect(container.querySelector('.akari-article-header__updated')?.textContent).toContain('2026-12-05')

      const entries = registry.getById(`post-${heroType}`)
      const slots = entries.map((e) => e.slot).sort()
      const expectedSlots =
        heroType === 'minimal'
          ? ['categories', 'content', 'cover', 'meta', 'subtitle', 'surface', 'title', 'updated']
          : [
              'categories',
              'content',
              'cover',
              'hero-plate',
              'meta',
              'subtitle',
              'surface',
              'title',
              'updated',
            ]
      expect(slots).toEqual(expectedSlots)
      expect(new Set(slots).size).toBe(slots.length)
      app.unmount()
      container.remove()
    }
  })

  it('registers disjoint standalone ArticleHeader + PageHero anchors including surface', async () => {
    const registry = createSharedAnchorRegistry()
    mountWith(
      ArticleHeader,
      {
        title: 'Standalone Split',
        subtitle: 'Sub',
        date: '2026-12-01',
        lastUpdated: '2026-12-05',
        categories: ['UI'],
        cover: '/cover.png',
        type: 'split',
        sharedId: 'standalone-split',
        sharedTransition: true,
      },
      { registry },
    )
    await nextTick()

    const slots = registry.getById('standalone-split').map((e) => e.slot).sort()
    expect(slots).toEqual([
      'categories',
      'cover',
      'hero-plate',
      'meta',
      'subtitle',
      'surface',
      'title',
      'updated',
    ])
  })

  it('supports ArticleSurface luminous and ArticleHeader aurora with PageHero composition', async () => {
    const registry = createSharedAnchorRegistry()
    const container = document.createElement('div')
    document.body.appendChild(container)
    const app = createApp(
      defineComponent({
        setup() {
          provideSharedAnchors(registry)
          return () =>
            h(
              ArticleSurface,
              {
                sharedId: 'post-aurora',
                sharedTransition: true,
                type: 'luminous',
                accentColor: '#6750A4',
              },
              {
                header: () =>
                  h(ArticleHeader, {
                    title: 'Aurora Article',
                    subtitle: 'Hue-shifted expressive reading chrome',
                    date: '2026-12-24',
                    categories: ['Design'],
                    cover: '/cover.png',
                    type: 'aurora',
                    sharedTransition: true,
                  }),
                default: () => h('p', 'Article body.'),
              },
            )
        },
      }),
    )
    app.mount(container)
    cleanups.push(() => app.unmount())
    await nextTick()

    const surfaceEl = container.querySelector('.akari-article-surface')!
    expect(surfaceEl.getAttribute('data-type')).toBe('luminous')
    expect(surfaceEl.hasAttribute('data-akari-energy')).toBe(true)

    const headerEl = container.querySelector('.akari-article-header')!
    expect(headerEl.getAttribute('data-type')).toBe('aurora')
    expect(headerEl.hasAttribute('data-akari-energy')).toBe(true)

    const heroEl = container.querySelector('.akari-page-hero')!
    expect(heroEl.getAttribute('data-type')).toBe('aurora')
    expect(heroEl.hasAttribute('data-akari-energy')).toBe(true)

    const slots = registry.getById('post-aurora').map((e) => e.slot).sort()
    expect(slots).toEqual([
      'categories',
      'content',
      'cover',
      'hero-plate',
      'meta',
      'subtitle',
      'surface',
      'title',
    ])
  })

  it('stacks ArticleHeader categories above patterns with opaque oklab chips, GPU hover sheen, and motion/forced-colors guards', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/blog/ArticleHeader.vue'), 'utf8')
    expect(css).toMatch(/\.akari-article-header__categories\s*\{[^}]*position:\s*relative;[^}]*z-index:\s*2;/s)
    expect(css).toMatch(
      /\.akari-article-header__chip\s*\{[^}]*background-color:\s*color-mix\(\s*in oklab,[^;]*--md-sys-color-surface-container-/s,
    )
    expect(css).not.toMatch(/\.akari-article-header__chip(?!::before)[^{]*\{[^}]*background:\s*linear-gradient/s)
    expect(css).toMatch(
      /\.akari-article-header--type-aurora \.akari-article-header__chip::before\s*\{[^}]*opacity:\s*0;/s,
    )
    expect(css).toMatch(
      /\.akari-article-header--type-aurora \.akari-article-header__chip:hover::before\s*\{[^}]*opacity:\s*1;/s,
    )
    expect(css).toContain('transform: translate3d(0, -1.5px, 0);')
    expect(css).toContain('box-shadow')
    expect(css).toContain('@media (prefers-reduced-motion: reduce)')
    expect(css).toContain('@media (forced-colors: active)')
  })

  it('renders registered hero backdrops on cover/editorial text plates and forwards to PageHero on split/aurora, respecting presets and backdrop=false', () => {
    const TestBackdrop = defineComponent({
      name: 'TestBackdrop',
      props: {
        surface: { type: String, default: '' },
        variant: { type: String, default: '' },
        texture: { type: String, default: '' },
      },
      setup(p) {
        return () =>
          h('div', {
            class: 'test-fluid-backdrop',
            'data-surface': p.surface,
            'data-variant': p.variant,
            'data-texture': p.texture,
          })
      },
    })

    const backdrops = { fluid: TestBackdrop }

    // 1. cover & editorial render body text-plate backdrop with surface: 'backdrop' + backdropProps
    for (const type of ['cover', 'editorial'] as const) {
      const el = mountWith(
        ArticleHeader,
        {
          title: `Backdrop ${type}`,
          type,
          backdrop: 'fluid',
          backdropProps: { variant: 'aurora', texture: 'stars' },
        },
        { backdrops },
      )
      const body = el.querySelector('.akari-article-header__body')
      expect(body?.getAttribute('data-has-backdrop')).toBe('true')
      expect(body?.hasAttribute('data-akari-backdrop-host')).toBe(true)
      const plate = body?.querySelector('.akari-article-header__text-plate')
      expect(plate).not.toBeNull()
      const rendered = plate?.querySelector('.test-fluid-backdrop')
      expect(rendered).not.toBeNull()
      expect(rendered?.getAttribute('data-surface')).toBe('backdrop')
      expect(rendered?.getAttribute('data-variant')).toBe('aurora')
      expect(rendered?.getAttribute('data-texture')).toBe('stars')
    }

    // 2. split & aurora forward backdrop + backdropProps to PageHero
    for (const type of ['split', 'aurora'] as const) {
      const el = mountWith(
        ArticleHeader,
        {
          title: `Hero Backdrop ${type}`,
          type,
          cover: '/cover.png',
          backdrop: 'fluid',
          backdropProps: { variant: 'mesh', texture: 'dots' },
        },
        { backdrops },
      )
      expect(el.querySelector('.akari-article-header__text-plate')).toBeNull()
      const hero = el.querySelector('.akari-page-hero')
      expect(hero).not.toBeNull()
      const rendered = hero?.querySelector('.test-fluid-backdrop')
      expect(rendered).not.toBeNull()
      expect(rendered?.getAttribute('data-surface')).toBe('backdrop')
      expect(rendered?.getAttribute('data-variant')).toBe('mesh')
      expect(rendered?.getAttribute('data-texture')).toBe('dots')
    }

    // 3. Preset override via provideUiVariants({ ArticleHeader: { backdrop: 'fluid' } })
    const presetEl = mountWith(
      ArticleHeader,
      { title: 'Preset Backdrop', type: 'cover' },
      { backdrops, variants: { ArticleHeader: { backdrop: 'fluid' } } },
    )
    expect(presetEl.querySelector('.akari-article-header__body')?.getAttribute('data-has-backdrop')).toBe('true')
    expect(presetEl.querySelector('.test-fluid-backdrop')?.getAttribute('data-surface')).toBe('backdrop')

    // 4. Explicit backdrop={false} disables even when default backdrop or preset is registered
    const disabledEl = mountWith(
      ArticleHeader,
      { title: 'Disabled Backdrop', type: 'cover', backdrop: false },
      {
        backdrops: { fluid: TestBackdrop, default: TestBackdrop },
        variants: { ArticleHeader: { backdrop: 'fluid' } },
      },
    )
    expect(disabledEl.querySelector('.akari-article-header__text-plate')).toBeNull()
    expect(disabledEl.querySelector('.test-fluid-backdrop')).toBeNull()
  })

  it('forwards accentColor and cover-derived auto color into backdrops and keeps pattern layer alongside backdrop on split/aurora', () => {
    const ColorBackdrop = defineComponent({
      name: 'ColorBackdrop',
      props: {
        surface: { type: String, default: '' },
        color: { type: String, default: '' },
      },
      setup(p) {
        return () =>
          h('div', {
            class: 'test-color-backdrop',
            'data-surface': p.surface,
            'data-color': p.color,
          })
      },
    })
    const backdrops = { fluid: ColorBackdrop }

    // 1. Explicit accentColor flows into cover/editorial body plate AND split/aurora PageHero plate
    for (const type of ['cover', 'editorial', 'split', 'aurora'] as const) {
      const el = mountWith(
        ArticleHeader,
        {
          title: `Accent ${type}`,
          type,
          cover: '/cover.png',
          accentColor: '#386A20',
          pattern: 'dots',
          backdrop: 'fluid',
        },
        { backdrops },
      )
      const rendered = el.querySelector('.test-color-backdrop')
      expect(rendered).not.toBeNull()
      expect(rendered?.getAttribute('data-surface')).toBe('backdrop')
      expect(rendered?.getAttribute('data-color')).toBe('#386A20')
      if (type === 'split' || type === 'aurora') {
        expect(el.querySelector('[data-akari-pattern-layer]')).not.toBeNull()
      }
    }

    // 2. Without explicit accentColor, cover color resolves via color: 'auto' + resolveMediaMeta
    for (const type of ['cover', 'editorial', 'split', 'aurora'] as const) {
      const el = mountWith(
        ArticleHeader,
        {
          title: `Auto Color ${type}`,
          type,
          cover: '/emerald.svg',
          pattern: 'dots',
          backdrop: 'fluid',
        },
        {
          backdrops,
          context: {
            resolveMediaMeta: (src) => (src === '/emerald.svg' ? { color: '#006874' } : null),
          },
        },
      )
      const rendered = el.querySelector('.test-color-backdrop')
      expect(rendered).not.toBeNull()
      expect(rendered?.getAttribute('data-color')).toBe('#006874')
      if (type === 'split' || type === 'aurora') {
        expect(el.querySelector('[data-akari-pattern-layer]')).not.toBeNull()
      }
    }
  })
})

describe('LicenseCard', () => {
  it('renders structured license fields, localizes in zh-CN, and strips javascript: URLs', async () => {
    const zhHtml = await renderWith(
      LicenseCard,
      {
        title: 'Post Title',
        author: 'Author Name',
        licenseName: 'CC BY 4.0',
        licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
        permalink: '/posts/demo',
      },
      {
        context: {
          lang: 'zh-CN',
          resolveUrl: (href) => `/docs${href}`,
        },
        variants: { LicenseCard: { type: 'outlined' } },
      },
    )
    expect(zhHtml).toContain('data-type="outlined"')
    expect(zhHtml).toContain('许可协议')
    expect(zhHtml).toContain('采用许可')
    expect(zhHtml).toContain('作者')
    expect(zhHtml).toContain('永久链接')
    expect(zhHtml).toContain('href="https://creativecommons.org/licenses/by/4.0/"')
    expect(zhHtml).toContain('href="/docs/posts/demo"')

    const unsafeHtml = await renderWith(LicenseCard, {
      licenseName: 'Custom',
      licenseUrl: 'javascript:alert(1)',
      permalink: 'javascript:alert(2)',
    })
    expect(unsafeHtml).not.toContain('javascript:')
    expect(unsafeHtml).not.toContain('<a ')
    expect(unsafeHtml).toContain('Custom')

    const luminousHtml = await renderWith(
      LicenseCard,
      { licenseName: 'CC BY-SA 4.0', author: 'Akari' },
      { variants: { LicenseCard: { type: 'luminous' } } },
    )
    expect(luminousHtml).toContain('data-type="luminous"')
    expect(luminousHtml).toContain('data-akari-energy')
  })

  it('supports PaginationBar luminous variant via preset', async () => {
    const html = await renderWith(
      PaginationBar,
      { currentPage: 2, totalPages: 6 },
      { variants: { PaginationBar: { type: 'luminous' } } },
    )
    expect(html).toContain('data-type="luminous"')
    expect(html).toContain('data-akari-energy')
  })
})

describe('LinkCardGrid', () => {
  it('renders heading, --akari-link-grid-cols, and passes items through to LinkCard', async () => {
    const html = await renderWith(LinkCardGrid, {
      heading: 'Friends',
      columns: 3,
      type: 'cover',
      imageFit: 'cover',
      items: [
        {
          title: 'Example Site',
          url: 'https://example.com',
          description: 'Useful resource',
          avatar: 'https://example.com/avatar.png',
          domain: 'example.com',
          tags: ['docs'],
        },
      ],
    })
    expect(html).toContain('Friends')
    expect(html).toContain('--akari-link-grid-cols:3')
    expect(html).toContain('data-type="cover"')
    expect(html).toContain('Example Site')
    expect(html).toContain('Useful resource')
    expect(html).toContain('src="https://example.com/avatar.png"')
    expect(html).toContain('example.com')
    expect(html).toContain('link-card__img--fit-cover')

    const postGridHtml = await renderWith(LinkCardGrid, {
      heading: 'Articles',
      columns: 2,
      type: 'post',
      items: [
        {
          title: 'Accent Resource',
          url: 'https://example.com/post',
          avatar: 'https://example.com/pic.png',
          accentColor: '#6750A4',
          accentColorDark: '#D0BCFF',
          tags: ['ui'],
        },
      ],
    })
    expect(postGridHtml).toContain('data-type="post"')
    expect(postGridHtml).toContain('--akari-link-accent:#6750A4')
    expect(postGridHtml).toContain('--akari-link-accent-dark:#D0BCFF')
    expect(postGridHtml).toContain('link-card__img--fit-cover')

    const luminousGridHtml = await renderWith(
      LinkCardGrid,
      {
        heading: 'AI Resources',
        type: 'cover',
        surface: 'luminous',
        items: [
          {
            title: 'Luminous Guide',
            url: 'https://example.com/luminous',
          },
        ],
      },
    )
    expect(luminousGridHtml).toContain('data-surface="luminous"')
    expect(luminousGridHtml).toContain('data-akari-energy')
    expect(luminousGridHtml).toContain('link-card--surface-luminous')
  })

  it('uses composited direct-drive light rigs on luminous PostCard and LinkCard without per-frame mask-composite or box-shadow transitions', () => {
    const postCardCss = readFileSync(resolve(process.cwd(), 'src/blog/PostCard.vue'), 'utf8')
    expect(postCardCss).toMatch(
      /\.akari-post-card--type-luminous\[data-akari-lit-hover\]\s*>\s*\.akari-post-card__sheen\s*\{/,
    )
    expect(postCardCss).toMatch(
      /\.akari-post-card--type-luminous:not\(\.akari-post-card--cover-overlay\)\s*\.akari-post-card__media::after\s*\{\s*content:\s*none;\s*display:\s*none;\s*\}/,
    )
    expect(postCardCss).not.toContain('mask-composite: exclude')
    expect(postCardCss).not.toMatch(/\.akari-post-card__(?:cover|media):hover[^{]*\{[^}]*transform:/s)
    expect(postCardCss).toMatch(
      /\[data-akari-vt-capturing\]\s*\.akari-post-card--type-luminous\s*>\s*\.akari-post-card__sheen/,
    )
    expect(postCardCss).toMatch(
      /\[data-akari-vt-capturing\]\s*\.akari-post-card--type-luminous\s*>\s*\.akari-post-card__halo/,
    )
    expect(postCardCss).toMatch(
      /\[data-akari-vt-capturing\]\s*\.akari-post-card--type-luminous\s*>\s*\.akari-post-card__rim/,
    )
    expect(postCardCss).toMatch(
      /:root\[data-akari-light-settling='hold'\]\s*\.akari-post-card--type-luminous\s*>\s*\.akari-post-card__rim\s*\{\s*visibility:\s*visible;\s*opacity:\s*1;\s*\}/,
    )
    expect(postCardCss).toMatch(
      /@media\s*\(forced-colors:\s*active\)[\s\S]*?:root\[data-akari-light-settling='hold'\]\s*\.akari-post-card--type-luminous\s*>\s*\.akari-post-card__rim/,
    )

    const linkCardCss = readFileSync(resolve(process.cwd(), 'src/prose/LinkCard.vue'), 'utf8')
    expect(linkCardCss).toContain('data-akari-energy-composited')
    expect(linkCardCss).toContain('data-akari-light-rig')
    expect(linkCardCss).toContain('.link-card__halo')
    expect(linkCardCss).toContain('.link-card__rim')
    expect(linkCardCss).toContain('.link-card__sheen')
    expect(linkCardCss).not.toContain('mask-composite: exclude')
    expect(linkCardCss).not.toContain('transition: box-shadow')
    expect(linkCardCss).toContain('[data-akari-vt-capturing] .link-card__halo')
    expect(linkCardCss).toContain('[data-akari-vt-capturing] .link-card__rim')
    expect(linkCardCss).toContain('[data-akari-vt-capturing] .link-card__sheen')
    expect(linkCardCss).toMatch(
      /@media\s*\(forced-colors:\s*active\)[\s\S]*?\.link-card__halo/,
    )
  })

  it('supports light-settle flight/hold suppression and fade transitions in PostCard, ArticleSurface, and LinkCard', () => {
    const postCardCss = readFileSync(resolve(process.cwd(), 'src/blog/PostCard.vue'), 'utf8')
    expect(postCardCss).toMatch(
      /\.akari-post-card--type-luminous \.akari-post-card__surface::after\s*\{[^}]*transition:\s*box-shadow var\(--md-sys-motion-duration-medium-1,\s*250ms\)/s,
    )
    expect(postCardCss).toMatch(
      /:root\[data-akari-vt-capturing\]\s+\.akari-post-card--type-luminous\s+\.akari-post-card__surface::after,\s*:root\[data-akari-light-settling='flight'\]\s+\.akari-post-card--type-luminous\s+\.akari-post-card__surface::after,\s*:root\[data-akari-light-settling='hold'\]\s+\.akari-post-card--type-luminous\s+\.akari-post-card__surface::after\s*\{\s*transition:\s*none;\s*\}/,
    )
    expect(postCardCss).toMatch(
      /html\[data-akari-gpu-tier='bad'\]\s+\.akari-post-card--type-luminous\s+\.akari-post-card__surface::after\s*\{[^}]*transition:\s*none;/s,
    )
    expect(postCardCss).not.toContain('--akari-light-settle-gain')
    expect(postCardCss).toMatch(
      /:root\[data-akari-light-settling='flight'\][\s\S]*?:root\[data-akari-light-settling='hold'\][\s\S]*?opacity:\s*0;[\s\S]*?transition:\s*none;/,
    )
    expect(postCardCss).toMatch(
      /:root\[data-akari-vt-capturing\]\s*\.akari-post-card--type-luminous\s*\.akari-post-card__surface\[data-akari-energy-surface\]\[data-akari-energy-composited\]::after/,
    )
    expect(postCardCss).toMatch(
      /:root\[data-akari-light-settling='flight'\]\s*\.akari-post-card--type-luminous\s*>\s*\.akari-post-card__rim\s*>\s*\.akari-post-card__rim-spot/,
    )
    expect(postCardCss).toMatch(
      /\.akari-post-card--type-luminous\[data-akari-lit-active\]\s*>\s*\.akari-post-card__halo\s*>\s*\.akari-post-card__halo-spot\s*\{\s*will-change:\s*transform,\s*opacity;/,
    )
    expect(postCardCss).toMatch(
      /\.akari-post-card--type-luminous\[data-akari-lit-hover\]\s*>\s*\.akari-post-card__sheen\s*\{[^}]*will-change:\s*opacity;/,
    )
    expect(postCardCss).toMatch(
      /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*?\.akari-post-card--type-luminous\s*\.akari-post-card__surface::after/,
    )

    const surfaceCss = readFileSync(resolve(process.cwd(), 'src/blog/ArticleSurface.vue'), 'utf8')
    expect(surfaceCss).toMatch(
      /:root\[data-akari-vt-clamp\]\s*\.akari-article-surface__plate\s*\{[^}]*block-size:\s*min\(100%,\s*115dvh\);/,
    )
    expect(surfaceCss).toMatch(
      /:root\[data-akari-vt-clamp\]\s*\.akari-article-surface__content\s*\{[^}]*max-block-size:\s*100dvh;[^}]*overflow:\s*clip;/,
    )
    expect(surfaceCss).toMatch(
      /:root\[data-akari-vt-capturing\]\s*\.akari-article-surface__ambient,\s*:root\[data-akari-light-settling='flight'\]\s*\.akari-article-surface__ambient,\s*:root\[data-akari-light-settling='hold'\]\s*\.akari-article-surface__ambient\s*\{\s*opacity:\s*0;\s*transition:\s*none;\s*\}/,
    )
    expect(surfaceCss).toMatch(
      /:root\[data-akari-light-settling='fade'\]\s*\.akari-article-surface__ambient\s*\{\s*transition:\s*opacity var\(--akari-light-settle-fade-ms, 380ms\)/,
    )
    expect(surfaceCss).toMatch(
      /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*?\.akari-article-surface__ambient/,
    )

    const linkCardCss = readFileSync(resolve(process.cwd(), 'src/prose/LinkCard.vue'), 'utf8')
    expect(linkCardCss).toMatch(
      /:root\[data-akari-light-settling='flight'\]\s*\.link-card__halo/,
    )
    expect(linkCardCss).toMatch(
      /:root\[data-akari-light-settling='hold'\]\s*\.link-card__rim/,
    )
    expect(linkCardCss).toMatch(
      /:root\[data-akari-light-settling='fade'\]\s*\.link-card__rim\s*\{\s*transition:\s*opacity var\(--akari-light-settle-fade-ms, 380ms\)/,
    )
    expect(linkCardCss).toMatch(
      /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*?\.link-card__rim/,
    )
  })

  it('transitions opacity smoothly with oklab gradients on SiteNotice glow', () => {
    const noticeSrc = readFileSync(resolve(process.cwd(), 'src/blog/SiteNotice.vue'), 'utf8')
    const glowBlock = noticeSrc.match(/\n\.akari-site-notice__glow\s*\{[^}]*\}/)?.[0] ?? ''
    expect(glowBlock).toContain('color-mix(in oklab,')
    expect(glowBlock).not.toContain('in srgb')
    expect(glowBlock).toContain('background var(--md-sys-motion-spring-slow-effects')
    expect(glowBlock).toContain('opacity var(--md-sys-motion-spring-default-effects')

    const rtlGlowBlock =
      noticeSrc.match(/:dir\(rtl\)\s*\.akari-site-notice__glow[\s\S]*?\{[^}]*\}/)?.[0] ?? ''
    expect(rtlGlowBlock).toContain('color-mix(in oklab,')
    expect(rtlGlowBlock).not.toContain('in srgb')
    expect(noticeSrc).toMatch(
      /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*?\.akari-site-notice__glow/,
    )
  })

  it('forwards heroLayout, heroAlign, heroScrim, heroHeight, and hideText from ArticleHeader to PageHero', () => {
    const el = mountWith(ArticleHeader, {
      title: 'Forwarded Hero Props',
      type: 'aurora',
      cover: '/cover.png',
      heroLayout: 'full-bleed',
      heroAlign: 'center',
      heroScrim: 'dark',
      heroHeight: '420px',
      hideText: true,
    })
    const hero = el.querySelector('.akari-page-hero')
    expect(hero).not.toBeNull()
    expect(hero?.getAttribute('data-type')).toBe('aurora')
    expect(hero?.getAttribute('data-hero-layout')).toBe('full-bleed')
    expect(hero?.getAttribute('data-hero-align')).toBe('center')
    expect(hero?.getAttribute('data-hero-scrim')).toBe('dark')
    expect(hero?.hasAttribute('data-hero-textless')).toBe(true)
    expect((hero as HTMLElement | null)?.style.getPropertyValue('--akari-hero-height')).toBe('420px')
  })

  it('omits hero-plate on full-bleed and omits text/meta/chip anchors when ArticleHeader is textless', async () => {
    const fullBleedRegistry = createSharedAnchorRegistry()
    const fullBleedHost = document.createElement('div')
    document.body.appendChild(fullBleedHost)
    const fullBleedApp = createApp(
      defineComponent({
        setup() {
          provideSharedAnchors(fullBleedRegistry)
          return () =>
            h(ArticleHeader, {
              title: 'Full Bleed Article',
              subtitle: 'Subtitle text',
              date: '2026-12-28',
              lastUpdated: '2026-12-28',
              categories: ['Design'],
              type: 'aurora',
              cover: '/cover.png',
              heroLayout: 'full-bleed',
              sharedId: 'art-full-bleed',
              sharedTransition: true,
            })
        },
      }),
    )
    fullBleedApp.mount(fullBleedHost)
    await nextTick()
    expect(fullBleedRegistry.getById('art-full-bleed').map((e) => e.slot).sort()).toEqual([
      'categories',
      'cover',
      'meta',
      'subtitle',
      'surface',
      'title',
      'updated',
    ])
    expect(
      fullBleedHost.querySelector('.akari-page-hero__media > .akari-page-hero__scrim'),
    ).not.toBeNull()
    fullBleedApp.unmount()
    fullBleedHost.remove()

    const textlessRegistry = createSharedAnchorRegistry()
    const textlessHost = document.createElement('div')
    document.body.appendChild(textlessHost)
    const textlessApp = createApp(
      defineComponent({
        setup() {
          provideSharedAnchors(textlessRegistry)
          return () =>
            h(ArticleHeader, {
              title: 'Image Only Article',
              subtitle: 'Subtitle text',
              date: '2026-12-28',
              lastUpdated: '2026-12-28',
              categories: ['Design'],
              type: 'aurora',
              cover: '/cover.png',
              heroLayout: 'image-only',
              sharedId: 'art-image-only',
              sharedTransition: true,
            })
        },
      }),
    )
    textlessApp.mount(textlessHost)
    await nextTick()
    expect(textlessRegistry.getById('art-image-only').map((e) => e.slot).sort()).toEqual([
      'cover',
      'surface',
    ])
    textlessApp.unmount()
    textlessHost.remove()
  })
})
