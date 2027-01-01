// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createApp, createSSRApp, defineComponent, h, nextTick, ref } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { provideHeroBackdrops, provideUiContext, provideUiVariants } from '../../src/core'
import { createSharedAnchorRegistry, provideSharedAnchors } from '../../src/motion'
import {
  HERO_PATTERNS,
  PageHero,
  PagePager,
  READING_LOCALES,
  ReadingFabs,
  TocRail,
  extractDominantHex,
  findActiveHeading,
  focusHeading,
  formatHeroDate,
  heroImageHref,
  onScrollSettled,
  randomHeroPattern,
  readTocHeadings,
  resolveHero,
  resolveTocDepth,
} from '../../src/reading'

beforeAll(() => {
  if (typeof HTMLElement !== 'undefined' && !('attachInternals' in HTMLElement.prototype)) {
    Object.defineProperty(HTMLElement.prototype, 'attachInternals', {
      configurable: true,
      value() {
        return {
          states: new Set<string>(),
          setFormValue() {},
          setValidity() {},
        }
      },
    })
  }
})

const cleanups: Array<() => void> = []

afterEach(() => {
  while (cleanups.length) cleanups.pop()?.()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

function mockMatchMedia(matches: boolean) {
  const listeners = new Set<(event: MediaQueryListEvent) => void>()
  const mql = {
    matches,
    media: '',
    onchange: null,
    addEventListener: (_: string, cb: (event: MediaQueryListEvent) => void) => listeners.add(cb),
    removeEventListener: (_: string, cb: (event: MediaQueryListEvent) => void) => listeners.delete(cb),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(() => false),
  }
  vi.spyOn(window, 'matchMedia').mockReturnValue(mql as unknown as MediaQueryList)
  return {
    set(next: boolean) {
      mql.matches = next
      for (const cb of listeners) cb({ matches: next } as MediaQueryListEvent)
    },
  }
}

describe('reading/toc utilities', () => {
  it('reads h2..hN headings with ids, ignores m3e-toc-ignore, and strips zero-width spaces', () => {
    const root = document.createElement('main')
    root.innerHTML = `
      <h1 id="title">Title</h1>
      <h2 id="intro">Intro\u200b </h2>
      <h2 id="skip" m3e-toc-ignore>Skip me</h2>
      <h3>No id</h3>
      <h3 id="sub">Sub</h3>
      <h4 id="deep">Deep</h4>
    `
    const res = readTocHeadings(root, 3)
    expect(res.headings).toEqual([
      { id: 'intro', text: 'Intro', level: 2 },
      { id: 'sub', text: 'Sub', level: 3 },
    ])
    expect(res.elements).toHaveLength(2)
    expect(readTocHeadings(null, 3).headings).toEqual([])
    expect(readTocHeadings(root, 1).headings).toEqual([])
  })

  it('resolves outline depth and finds active heading including bottom-of-page fallback', () => {
    expect(resolveTocDepth({ outline: 'deep' }, 3)).toBe(6)
    expect(resolveTocDepth({ outline: [2, 4] }, 3)).toBe(4)
    expect(resolveTocDepth({ outline: [2, 99] }, 3)).toBe(6)
    expect(resolveTocDepth({ outline: [2, 0] }, 3)).toBe(1)
    expect(resolveTocDepth({}, 3)).toBe(3)

    const h1 = document.createElement('h2')
    const h2 = document.createElement('h2')
    const h3 = document.createElement('h2')
    h1.getBoundingClientRect = () => ({ top: -100 }) as DOMRect
    h2.getBoundingClientRect = () => ({ top: 100 }) as DOMRect
    h3.getBoundingClientRect = () => ({ top: 400 }) as DOMRect

    expect(findActiveHeading([h1, h2, h3], 150)).toBe(1)

    // Simulate scrolled to bottom -> picks lowest heading visible in viewport
    Object.defineProperty(window, 'scrollY', { value: 500, configurable: true })
    Object.defineProperty(window, 'innerHeight', { value: 600, configurable: true })
    Object.defineProperty(document.documentElement, 'scrollHeight', { value: 1100, configurable: true })
    expect(findActiveHeading([h1, h2, h3], 150)).toBe(2)
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true })
  })

  it('focusHeading temporarily adds tabindex=-1 and removes it on blur', () => {
    const h2 = document.createElement('h2')
    document.body.appendChild(h2)
    cleanups.push(() => h2.remove())
    const focusSpy = vi.spyOn(h2, 'focus')
    focusHeading(h2)
    expect(h2.getAttribute('tabindex')).toBe('-1')
    expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true })
    h2.dispatchEvent(new Event('blur'))
    expect(h2.hasAttribute('tabindex')).toBe(false)
  })

  it('onScrollSettled fires on scrollend or after idle timeout and cancels cleanly', () => {
    vi.useFakeTimers()
    const spy = vi.fn()
    const cancel = onScrollSettled(spy)
    window.dispatchEvent(new Event('scroll'))
    vi.advanceTimersByTime(150)
    expect(spy).not.toHaveBeenCalled()
    vi.advanceTimersByTime(100)
    expect(spy).toHaveBeenCalledTimes(1)
    cancel()

    const spy2 = vi.fn()
    onScrollSettled(spy2)
    window.dispatchEvent(new Event('scrollend'))
    expect(spy2).toHaveBeenCalledTimes(1)

    const spy3 = vi.fn()
    const cancel3 = onScrollSettled(spy3)
    cancel3()
    vi.advanceTimersByTime(500)
    expect(spy3).not.toHaveBeenCalled()
  })
})

describe('reading/hero utilities', () => {
  it('resolves hero configs, patterns, colors, dates, and URLs', () => {
    expect(HERO_PATTERNS).toEqual(['dots', 'grid', 'plus', 'diagonal', 'waves'])
    expect(randomHeroPattern(() => 0)).toBe('dots')
    expect(randomHeroPattern(() => 0.99)).toBe('waves')

    expect(resolveHero({}, 'en')).toBeNull()
    expect(resolveHero({ hero: { alt: 'Missing src' } }, 'en')).toBeNull()

    const backdropOnly = resolveHero(
      {
        hero: {
          backdrop: 'fluid',
          backdropProps: { variant: 'silk', texture: 'dots' },
          tagline: 'Backdrop hero',
        },
      },
      'en',
    )!
    expect(backdropOnly.src).toBe('')
    expect(backdropOnly.backdrop).toBe('fluid')
    expect(backdropOnly.backdropProps).toEqual({ variant: 'silk', texture: 'dots' })
    expect(backdropOnly.tagline).toBe('Backdrop hero')

    const simple = resolveHero({ hero: '/cover.png', description: 'Fallback desc' }, 'en')!
    expect(simple.src).toBe('/cover.png')
    expect(simple.tagline).toBe('Fallback desc')
    expect(simple.fit).toBe('cover')
    expect(simple.color).toBe('auto')
    expect(simple.pattern).toBe('auto')

    const full = resolveHero(
      {
        hero: {
          image: { light: '/light.png', dark: '/dark.png', alt: 'Banner' },
          date: '2026-10-28',
          tagline: 'Custom tagline',
          background: '#111111',
          fit: 'contain',
          color: '#AABBCC',
          pattern: 'grid',
          backdrop: false,
        },
      },
      'en-US',
    )!
    expect(full.src).toBe('/light.png')
    expect(full.darkSrc).toBe('/dark.png')
    expect(full.alt).toBe('Banner')
    expect(full.date?.datetime).toBe('2026-10-28')
    expect(full.date?.text).toContain('2026')
    expect(full.fit).toBe('contain')
    expect(full.color).toBe('#aabbcc')
    expect(full.pattern).toBe('grid')
    expect(full.backdrop).toBe(false)

    expect(formatHeroDate('Release Note', 'en')).toEqual({ text: 'Release Note' })
    expect(formatHeroDate(new Date('2026-01-05T00:00:00Z'), 'en')?.datetime).toBe('2026-01-05')
    expect(formatHeroDate('invalid', 'en')).toEqual({ text: 'invalid' })
    expect(formatHeroDate(new Date('invalid'), 'en')).toBeUndefined()

    const resolveUrl = (p: string) => `/docs${p}`
    expect(heroImageHref('/img.png', resolveUrl)).toBe('/docs/img.png')
    expect(heroImageHref('https://cdn.example.com/a.png', resolveUrl)).toBe(
      'https://cdn.example.com/a.png',
    )
    expect(heroImageHref('//cdn.example.com/a.png', resolveUrl)).toBe('//cdn.example.com/a.png')
  })
})

describe('PageHero', () => {
  const hero = resolveHero(
    {
      hero: {
        image: { light: '/l.png', dark: '/d.png', alt: 'Hero art' },
        date: '2026-05-01',
        tagline: 'Subheading',
        pattern: 'dots',
      },
    },
    'en-US',
  )!

  it('renders split/banner/minimal, light/dark scheme, slots, and backdrop registry', async () => {
    const html = await renderToString(
      createSSRApp(
        defineComponent({
          setup() {
            provideUiContext({ resolveUrl: (p) => `/base${p}` })
            provideUiVariants({ PageHero: { type: 'banner' } })
            return () =>
              h(
                defineComponent({
                  render: () =>
                    h(
                      PageHero,
                      { hero, title: 'Welcome', scheme: 'dark' },
                      {
                        actions: () => h('a', { href: '/start' }, 'Start'),
                      },
                    ),
                }),
              )
          },
        }),
      ),
    )
    expect(html).toContain('data-type="banner"')
    expect(html).toContain('data-scheme="dark"')
    expect(html).toContain('data-akari-pattern="dots"')
    expect(html).toMatch(/class="akari-page-hero__text"[^>]*data-akari-lit="custom"/)
    expect(html).not.toMatch(/class="akari-page-hero__media"[^>]*data-akari-lit=/)
    expect(html).toContain('data-akari-pattern-layer')
    expect(html).toContain('src="/base/l.png"')
    expect(html).toContain('src="/base/d.png"')
    expect(html).toContain('Welcome')
    expect(html).toContain('Subheading')
    expect(html).toContain('Start')

    const CustomBackdrop = defineComponent({
      render: () => h('div', { class: 'custom-backdrop' }, 'BG'),
    })
    const withBackdrop = await renderToString(
      createSSRApp(
        defineComponent({
          setup() {
            provideHeroBackdrops({ default: CustomBackdrop })
            return () =>
              h(
                defineComponent({
                  render: () =>
                    h(PageHero, { hero, title: 'With BG', type: 'minimal', pattern: null }),
                }),
              )
          },
        }),
      ),
    )
    expect(withBackdrop).toContain('data-type="minimal"')
    expect(withBackdrop).toContain('custom-backdrop')
    expect(withBackdrop).not.toContain('data-akari-pattern=')
  })

  it('supports embedded div mode and disjoint shared-transition anchors with hero-plate omitted in minimal', async () => {
    const registry = createSharedAnchorRegistry()
    const host = document.createElement('div')
    document.body.appendChild(host)
    const app = createApp(
      defineComponent({
        setup() {
          provideSharedAnchors(registry)
          return () =>
            h(PageHero, {
              hero,
              title: 'Embedded Split',
              type: 'split',
              embedded: true,
              sharedId: 'hero-embed',
              sharedTransition: true,
            })
        },
      }),
    )
    app.mount(host)
    await nextTick()

    const root = host.querySelector('.akari-page-hero')!
    expect(root.tagName).toBe('DIV')
    expect(root.getAttribute('data-embedded')).toBe('true')
    expect(host.querySelector('.akari-page-hero__title')?.getAttribute('tabindex')).toBe('-1')
    expect(host.querySelector('.akari-page-hero__text-plate')).not.toBeNull()
    expect(host.querySelector('img')?.getAttribute('loading')).toBe('eager')

    const splitEntries = registry.getById('hero-embed')
    expect(splitEntries.map((e) => e.slot).sort()).toEqual([
      'cover',
      'eyebrow',
      'hero-plate',
      'subtitle',
      'title',
    ])
    expect(splitEntries.find((e) => e.slot === 'hero-plate')?.kind).toBe('box')
    expect(splitEntries.find((e) => e.slot === 'cover')?.kind).toBe('media')
    expect(splitEntries.find((e) => e.slot === 'subtitle')?.kind).toBe('content')

    app.unmount()
    host.remove()

    const minRegistry = createSharedAnchorRegistry()
    const minHost = document.createElement('div')
    document.body.appendChild(minHost)
    const minApp = createApp(
      defineComponent({
        setup() {
          provideSharedAnchors(minRegistry)
          return () =>
            h(PageHero, {
              hero,
              title: 'Embedded Minimal',
              type: 'minimal',
              embedded: true,
              sharedId: 'hero-min',
              sharedTransition: true,
            })
        },
      }),
    )
    minApp.mount(minHost)
    await nextTick()
    expect(minRegistry.getById('hero-min').map((e) => e.slot).sort()).toEqual([
      'cover',
      'eyebrow',
      'subtitle',
      'title',
    ])
    minApp.unmount()
    minHost.remove()
  })

  it('sets data-akari-lit only when effectivePattern is present or type is aurora', async () => {
    const plainHero = resolveHero(
      { hero: { image: { light: '/l.png', alt: 'Plain' }, pattern: 'none' } },
      'en-US',
    )!
    const mode = ref<'split' | 'minimal' | 'aurora'>('minimal')
    const host = document.createElement('div')
    document.body.appendChild(host)
    cleanups.push(() => host.remove())

    const app = createApp(
      defineComponent({
        render: () =>
          h(PageHero, {
            hero: plainHero,
            title: 'Dynamic Hero',
            type: mode.value,
            pattern: null,
          }),
      }),
    )
    app.mount(host)
    await nextTick()

    expect(host.querySelector('.akari-page-hero__text')?.hasAttribute('data-akari-lit')).toBe(false)
    expect(host.querySelector('.akari-page-hero__media')?.hasAttribute('data-akari-lit')).toBe(false)

    mode.value = 'split'
    await nextTick()
    expect(host.querySelector('.akari-page-hero__text')?.hasAttribute('data-akari-lit')).toBe(false)
    expect(host.querySelector('.akari-page-hero__media')?.hasAttribute('data-akari-lit')).toBe(false)

    mode.value = 'aurora'
    await nextTick()
    expect(host.querySelector('.akari-page-hero__text')?.getAttribute('data-akari-lit')).toBe('custom')
    expect(host.querySelector('.akari-page-hero__media')?.getAttribute('data-akari-lit')).toBe('custom')

    mode.value = 'minimal'
    await nextTick()
    expect(host.querySelector('.akari-page-hero__text')?.hasAttribute('data-akari-lit')).toBe(false)
    expect(host.querySelector('.akari-page-hero__media')?.hasAttribute('data-akari-lit')).toBe(false)

    app.unmount()
  })

  it('supports aurora variant with data-akari-energy and hero-plate anchor', async () => {
    const html = await renderToString(
      createSSRApp(
        defineComponent({
          setup() {
            provideUiVariants({ PageHero: { type: 'aurora' } })
            return () =>
              h(PageHero, {
                hero,
                title: 'Aurora Hero',
                scheme: 'dark',
              })
          },
        }),
      ),
    )
    expect(html).toContain('data-type="aurora"')
    expect(html).toContain('data-akari-energy')

    const registry = createSharedAnchorRegistry()
    const host = document.createElement('div')
    document.body.appendChild(host)
    const app = createApp(
      defineComponent({
        setup() {
          provideSharedAnchors(registry)
          return () =>
            h(PageHero, {
              hero,
              title: 'Aurora Embedded',
              type: 'aurora',
              embedded: true,
              sharedId: 'hero-aurora',
              sharedTransition: true,
            })
        },
      }),
    )
    app.mount(host)
    await nextTick()
    expect(registry.getById('hero-aurora').map((e) => e.slot).sort()).toEqual([
      'cover',
      'eyebrow',
      'hero-plate',
      'subtitle',
      'title',
    ])
    app.unmount()
    host.remove()
  })

  it('resolves backdrop via prop, hero metadata, and preset, disables with false, and merges backdropProps', async () => {
    const captured: Array<Record<string, unknown>> = []
    const MockFluidBackdrop = defineComponent({
      inheritAttrs: false,
      props: {
        surface: { type: String, default: undefined },
        variant: { type: String, default: undefined },
        texture: { type: String, default: undefined },
        scheme: { type: String, default: undefined },
      },
      setup(props, { attrs }) {
        captured.push({ ...props, attrsClass: attrs.class, hasHeroAttr: 'hero' in attrs })
        return () => h('div', { class: ['mock-fluid-backdrop', attrs.class], 'data-surface': props.surface })
      },
    })

    const imageLessHero = resolveHero(
      { hero: { backdrop: 'fluid', backdropProps: { variant: 'aurora', texture: 'none' } } },
      'en',
    )!

    // 1. hero.backdrop + merged backdropProps (prop overrides hero.backdropProps)
    const fromHero = await renderToString(
      createSSRApp(
        defineComponent({
          setup() {
            provideHeroBackdrops({ fluid: MockFluidBackdrop })
            return () =>
              h(PageHero, {
                hero: imageLessHero,
                title: 'Fluid Hero',
                scheme: 'dark',
                backdropProps: { variant: 'silk' },
              })
          },
        }),
      ),
    )
    expect(fromHero).toContain('data-has-backdrop="true"')
    expect(fromHero).toContain('data-akari-backdrop-host')
    expect(fromHero).toContain('mock-fluid-backdrop')
    expect(fromHero).toContain('data-surface="backdrop"')
    expect(captured.at(-1)).toMatchObject({
      surface: 'backdrop',
      variant: 'silk',
      texture: 'none',
      scheme: 'dark',
      hasHeroAttr: true,
    })

    // 2. Preset backdrop via provideUiVariants
    const fromPreset = await renderToString(
      createSSRApp(
        defineComponent({
          setup() {
            provideHeroBackdrops({ fluid: MockFluidBackdrop })
            provideUiVariants({ PageHero: { backdrop: 'fluid' } })
            return () =>
              h(
                defineComponent({
                  render: () => h(PageHero, { hero, title: 'Preset Backdrop' }),
                }),
              )
          },
        }),
      ),
    )
    expect(fromPreset).toContain('data-has-backdrop="true"')
    expect(fromPreset).toContain('mock-fluid-backdrop')

    // 3. Explicit :backdrop="false" overrides both preset and hero.backdrop
    const disabled = await renderToString(
      createSSRApp(
        defineComponent({
          setup() {
            provideHeroBackdrops({ fluid: MockFluidBackdrop })
            provideUiVariants({ PageHero: { backdrop: 'fluid' } })
            return () =>
              h(
                defineComponent({
                  render: () => h(PageHero, { hero: imageLessHero, title: 'Disabled', backdrop: false }),
                }),
              )
          },
        }),
      ),
    )
    expect(disabled).not.toContain('data-has-backdrop="true"')
    expect(disabled).not.toContain('mock-fluid-backdrop')

    // 4. Explicit prop backdrop overrides hero.backdrop
    const fromProp = await renderToString(
      createSSRApp(
        defineComponent({
          setup() {
            provideHeroBackdrops({ alt: MockFluidBackdrop })
            return () =>
              h(PageHero, {
                hero,
                title: 'Prop Backdrop',
                type: 'minimal',
                backdrop: 'alt',
              })
          },
        }),
      ),
    )
    expect(fromProp).toContain('data-type="minimal"')
    expect(fromProp).toContain('data-has-backdrop="true"')
    expect(fromProp).toContain('mock-fluid-backdrop')
  })

  it('extracts chromatic dominant colors and falls back gracefully on greyscale/empty buffers', () => {
    const makeRgba = (pixels: Array<[number, number, number, number]>) =>
      new Uint8ClampedArray(pixels.flat())

    // Teal dominant with transparent and pure-white edges ignored
    const tealBuf = makeRgba([
      [0, 128, 128, 0],
      [255, 255, 255, 255],
      [252, 252, 252, 255],
      [0, 140, 150, 255],
      [10, 130, 140, 255],
      [0, 150, 160, 255],
    ])
    expect(extractDominantHex(tealBuf)).toMatch(/^#0[0-9a-f][89a][0-9a-f][9a][0-9a-f]$/)

    // Crimson dominant
    const crimsonBuf = makeRgba([
      [210, 30, 60, 255],
      [200, 25, 55, 255],
      [220, 35, 65, 255],
    ])
    const crimsonHex = extractDominantHex(crimsonBuf)!
    expect(Number.parseInt(crimsonHex.slice(1, 3), 16)).toBeGreaterThan(180)
    expect(Number.parseInt(crimsonHex.slice(3, 5), 16)).toBeLessThan(60)

    // Green dominant
    const greenBuf = makeRgba([
      [34, 150, 68, 255],
      [38, 160, 72, 255],
      [30, 145, 64, 255],
    ])
    const greenHex = extractDominantHex(greenBuf)!
    expect(Number.parseInt(greenHex.slice(3, 5), 16)).toBeGreaterThan(130)
    expect(Number.parseInt(greenHex.slice(1, 3), 16)).toBeLessThan(60)

    // Greyscale fallback
    const greyBuf = makeRgba([
      [120, 120, 120, 255],
      [140, 140, 140, 255],
    ])
    expect(extractDominantHex(greyBuf)).toBe('#828282')

    // All transparent / empty -> null
    expect(extractDominantHex(new Uint8ClampedArray([]))).toBeNull()
    expect(extractDominantHex(makeRgba([[255, 0, 0, 0]]))).toBeNull()
  })

  it('keeps pattern layers alongside backdrop and passes seed color and grid: 0', async () => {
    const captured: Array<Record<string, unknown>> = []
    const MockFluidBackdrop = defineComponent({
      inheritAttrs: false,
      props: {
        surface: { type: String, default: undefined },
        color: { type: String, default: undefined },
        grid: { type: Number, default: undefined },
      },
      setup(props, { attrs }) {
        captured.push({ surface: props.surface, color: props.color, grid: props.grid, class: attrs.class })
        return () => h('div', { class: ['mock-fluid-backdrop', attrs.class] })
      },
    })

    // 1. Explicit hero.color + pattern='dots' + backdrop='fluid'
    const coloredHero = resolveHero(
      { hero: { image: '/c.png', color: '#006874', pattern: 'dots', backdrop: 'fluid' } },
      'en',
    )!
    const withColor = await renderToString(
      createSSRApp(
        defineComponent({
          setup() {
            provideHeroBackdrops({ fluid: MockFluidBackdrop })
            return () => h(PageHero, { hero: coloredHero, title: 'Colored Fluid' })
          },
        }),
      ),
    )
    expect(withColor).toContain('mock-fluid-backdrop')
    expect(withColor).toContain('--akari-media-color:#006874')
    expect(withColor).toMatch(/akari-page-hero__text-plate[\s\S]*akari-page-hero__pattern[\s\S]*data-akari-pattern-layer/)
    const mediaSection = withColor.slice(withColor.indexOf('akari-page-hero__media'))
    expect(mediaSection).not.toContain('akari-page-hero__pattern')
    expect(mediaSection).not.toContain('akari-page-hero__focus')
    expect(withColor).toContain('akari-page-hero__light')
    expect(captured.at(-1)).toMatchObject({ surface: 'backdrop', color: '#006874', grid: 0 })

    // 2. Color from resolveMediaMeta when hero.color is 'auto'
    const fromMeta = await renderToString(
      createSSRApp(
        defineComponent({
          setup() {
            provideHeroBackdrops({ fluid: MockFluidBackdrop })
            provideUiContext({
              resolveMediaMeta: (s) => (s === '/l.png' ? { color: '#2b7a78' } : null),
            })
            return () =>
              h(
                defineComponent({
                  render: () => h(PageHero, { hero, title: 'Meta Color', backdrop: 'fluid' }),
                }),
              )
          },
        }),
      ),
    )
    expect(fromMeta).toContain('--akari-media-color:#2b7a78')
    expect(captured.at(-1)).toMatchObject({ surface: 'backdrop', color: '#2b7a78', grid: 0 })

    // 3. hero.color === false omits color and root --akari-media-color
    const noColorHero = resolveHero(
      { hero: { image: '/c.png', color: false, pattern: 'none', backdrop: 'fluid' } },
      'en',
    )!
    const withoutColor = await renderToString(
      createSSRApp(
        defineComponent({
          setup() {
            provideHeroBackdrops({ fluid: MockFluidBackdrop })
            return () => h(PageHero, { hero: noColorHero, title: 'No Color' })
          },
        }),
      ),
    )
    expect(withoutColor).not.toContain('--akari-media-color')
    expect(captured.at(-1)?.color).toBeUndefined()
    expect(captured.at(-1)?.grid).toBeUndefined()
  })

  it('wires post-morph light-settle gain, vt/flight/hold suppression, and fade transitions in PageHero CSS', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/reading/PageHero.vue'), 'utf-8')
    expect(source).toContain('calc(26% * var(--akari-light-settle-gain, 1))')
    expect(source).toContain('calc(34% * var(--akari-light-settle-gain, 1))')
    expect(source).toContain('calc(40% * var(--akari-light-settle-gain, 1))')
    expect(source).toContain('calc(50% * var(--akari-light-settle-gain, 1))')
    expect(source).toContain('calc(22% * var(--akari-light-settle-gain, 1))')
    expect(source).toContain('calc(30% * var(--akari-light-settle-gain, 1))')
    expect(source).toContain('calc(9% * var(--akari-light-settle-gain, 1))')
    expect(source).toContain('calc(10% * var(--akari-light-settle-gain, 1))')
    expect(source).toContain('calc(12% * var(--akari-light-settle-gain, 1))')
    expect(source).toContain('calc(13% * var(--akari-light-settle-gain, 1))')
    expect(source).toContain(
      "[data-akari-vt-capturing] .akari-page-hero[data-type='aurora'] .akari-page-hero__halo",
    )
    expect(source).toContain(
      "[data-akari-vt-capturing] .akari-page-hero[data-type='aurora'] .akari-page-hero__rim",
    )
    expect(source).toContain(
      "[data-akari-vt-capturing] .akari-page-hero[data-type='aurora'] .akari-page-hero__light",
    )
    expect(source).toContain('akari-page-hero__focus')
    expect(source).not.toContain('akari-page-hero__focus-tile')
    expect(source).toContain('mask-size: 400px 400px')
    expect(source).toContain('var(--akari-pattern-bg, var(--akari-pattern-tile))')
    expect(source).not.toContain('filter: blur(')
    expect(source).toContain(":root[data-akari-vt-capturing] .akari-page-hero[data-type='aurora'] .akari-page-hero__media")
    expect(source).toContain(":root[data-akari-light-settling='flight']")
    expect(source).toContain(":root[data-akari-light-settling='hold']")
    expect(source).toContain(":root[data-akari-light-settling='fade']")
    expect(source).toContain('var(--akari-light-settle-fade-ms, 380ms)')
    expect(source).toContain(':root[data-akari-hover][data-akari-light-settling=')
    expect(source).not.toContain('in srgb')
    expect(source).not.toMatch(/:is\([^)]*::/)
  })
})

describe('PagePager', () => {
  it('supports luminous variant via prop and preset', async () => {
    const html = await renderToString(
      createSSRApp(
        defineComponent({
          setup() {
            provideUiVariants({ PagePager: { type: 'luminous' } })
            return () =>
              h(PagePager, {
                prev: { text: 'Prev', link: '/prev' },
                next: { text: 'Next', link: '/next' },
              })
          },
        }),
      ),
    )
    expect(html).toContain('data-type="luminous"')
    expect(html).toContain('data-akari-energy')
    expect(html).toContain('data-akari-energy-composited')
    expect(html).toContain('data-akari-lit="custom"')
    expect(html).toContain('data-akari-light-rig')
    expect(html).toContain('data-akari-light-halo')
    expect(html).toContain('data-akari-light-rim')
    expect(html).toContain('data-akari-light-sheen')

    const source = readFileSync(resolve(process.cwd(), 'src/reading/PagePager.vue'), 'utf-8')
    const rimBlock = source.match(/\.akari-page-pager__rim\s*\{[^}]*\}/)?.[0] ?? ''
    expect(rimBlock).toContain('border-radius: var(--akari-energy-radius, 20px)')
    expect(rimBlock).not.toContain('border-radius: inherit')

    const luminousCardBlock =
      source.match(/\.akari-page-pager\[data-type='luminous'\]\s+\.akari-page-pager__card\s*\{[^}]*\}/)?.[0] ?? ''
    expect(luminousCardBlock).toContain('box-shadow: none;')
    expect(source).not.toMatch(
      /:is\(\[scheme='dark'\],\s*\[data-theme='dark'\],\s*\.dark\)\s*\.akari-page-pager\[data-type='luminous'\]\s*\.akari-page-pager__card\s*\{[^}]*inset/,
    )

    const luminousCss = source.slice(source.indexOf(".akari-page-pager[data-type='luminous']"))
    expect(luminousCss).toContain('in oklab')
    expect(luminousCss).not.toContain('in srgb')
    expect(luminousCss).not.toContain('!important')
    expect(luminousCss).not.toMatch(/:is\([^)]*::(?:before|after)/)
  })
  it('supports SSR, minimal variant, safe URL filtering, custom labels, and 6-locale fallback', async () => {
    expect(Object.keys(READING_LOCALES)).toEqual(['en', 'zh', 'ja', 'ko', 'fr', 'ar'])

    const html = await renderToString(
      createSSRApp(
        defineComponent({
          setup() {
            provideUiContext({ lang: 'zh', resolveUrl: (p) => `/docs${p}` })
            provideUiVariants({ PagePager: { type: 'minimal' } })
            return () =>
              h(
                defineComponent({
                  render: () =>
                    h(PagePager, {
                      prev: { text: 'Intro', link: '/intro' },
                      next: { text: 'Unsafe', link: 'javascript:alert(1)' },
                    }),
                }),
              )
          },
        }),
      ),
    )
    expect(html).toContain('data-type="minimal"')
    expect(html).toContain('aria-label="文档翻页"')
    expect(html).toContain('上一页')
    expect(html).toContain('href="/docs/intro"')
    expect(html).not.toContain('javascript:')
    expect(html).not.toContain('Unsafe')
  })

  it('delegates plain left clicks to navigate and ignores modified or external clicks', async () => {
    const navigateSpy = vi.fn()
    const host = document.createElement('div')
    document.body.appendChild(host)
    const app = createApp(
      defineComponent({
        render: () =>
          h(PagePager, {
            prev: { text: 'Prev', link: '/prev' },
            next: { text: 'Ext', link: 'https://example.com' },
            navigate: navigateSpy,
          }),
      }),
    )
    app.mount(host)

    const prevCard = host.querySelector('.akari-page-pager__card--prev')!
    const nextCard = host.querySelector('.akari-page-pager__card--next')!

    // Modified click ignored
    const modEv = new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true, button: 0 })
    prevCard.dispatchEvent(modEv)
    expect(navigateSpy).not.toHaveBeenCalled()
    expect(modEv.defaultPrevented).toBe(false)

    // Plain left click delegated
    const plainEv = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 })
    prevCard.dispatchEvent(plainEv)
    expect(navigateSpy).toHaveBeenCalledWith('/prev', plainEv)
    expect(plainEv.defaultPrevented).toBe(true)

    // External click ignored
    navigateSpy.mockClear()
    const extEv = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 })
    nextCard.dispatchEvent(extEv)
    expect(navigateSpy).not.toHaveBeenCalled()

    app.unmount()
    host.remove()
  })
})

describe('TocRail', () => {
  it('renders SSR headings, supports indicator/minimal variants, and scans DOM headings on refresh', async () => {
    const ssr = await renderToString(
      createSSRApp(
        defineComponent({
          setup() {
            provideUiVariants({ TocRail: { type: 'minimal' } })
            return () =>
              h(
                defineComponent({
                  render: () =>
                    h(TocRail, {
                      overline: 'Outline',
                      headings: [
                        { id: 'a', text: 'Alpha', level: 2 },
                        { id: 'b', text: 'Beta', level: 3 },
                      ],
                    }),
                }),
              )
          },
        }),
      ),
    )
    expect(ssr).toContain('data-type="minimal"')
    expect(ssr).toContain('Outline')
    expect(ssr).toContain('Alpha')
    expect(ssr).toContain('Beta')
    expect(ssr).not.toContain('akari-toc__indicator')

    const luminousSsr = await renderToString(
      createSSRApp(
        defineComponent({
          setup() {
            provideUiVariants({ TocRail: { type: 'luminous' } })
            return () =>
              h(TocRail, {
                overline: 'Outline',
                headings: [{ id: 'a', text: 'Alpha', level: 2 }],
              })
          },
        }),
      ),
    )
    expect(luminousSsr).toContain('data-type="luminous"')
    expect(luminousSsr).toContain('data-akari-energy')
    expect(luminousSsr).toContain('akari-toc__indicator')

    // Live DOM scan + exposed refresh/activeId
    const article = document.createElement('article')
    article.id = 'toc-scan-target'
    article.innerHTML = `<h2 id="s1">First</h2><h3 id="s2">Second</h3>`
    article.querySelector<HTMLElement>('#s1')!.getBoundingClientRect = () => ({ top: 50 }) as DOMRect
    article.querySelector<HTMLElement>('#s2')!.getBoundingClientRect = () => ({ top: 400 }) as DOMRect
    document.body.appendChild(article)
    cleanups.push(() => article.remove())

    const railRef = ref<{ refresh: () => Promise<void>; headings: Array<{ id: string }>; activeId: string } | null>(null)
    const host = document.createElement('div')
    document.body.appendChild(host)
    const app = createApp(
      defineComponent({
        render: () =>
          h(TocRail, {
            ref: railRef,
            contentSelector: '#toc-scan-target',
            maxDepth: 3,
          }),
      }),
    )
    app.mount(host)
    await railRef.value!.refresh()
    await nextTick()

    expect(railRef.value!.headings.map((x) => x.id)).toEqual(['s1', 's2'])
    expect(railRef.value!.activeId).toBe('s1')
    expect(host.querySelector('.akari-toc__indicator')).not.toBeNull()

    app.unmount()
    host.remove()
  })

  it('re-measures indicator when switching TocRail type from minimal to luminous/indicator', async () => {
    const mode = ref<'minimal' | 'luminous' | 'indicator'>('minimal')
    const host = document.createElement('div')
    document.body.appendChild(host)
    cleanups.push(() => host.remove())

    const app = createApp(
      defineComponent({
        render: () =>
          h(TocRail, {
            type: mode.value,
            overline: 'Outline',
            headings: [
              { id: 't1', text: 'One', level: 2 },
              { id: 't2', text: 'Two', level: 3 },
            ],
          }),
      }),
    )
    app.mount(host)
    await nextTick()
    expect(host.querySelector('.akari-toc__indicator')).toBeNull()

    const links = host.querySelectorAll<HTMLAnchorElement>('.akari-toc__item')
    Object.defineProperty(links[0]!, 'offsetTop', { value: 12, configurable: true })
    Object.defineProperty(links[0]!, 'offsetHeight', { value: 36, configurable: true })

    mode.value = 'luminous'
    await nextTick()
    await nextTick()
    const indicatorLuminous = host.querySelector<HTMLElement>('.akari-toc__indicator')
    expect(indicatorLuminous).not.toBeNull()
    expect(indicatorLuminous?.style.top).toBe('12px')
    expect(indicatorLuminous?.style.height).toBe('36px')

    // Accumulates offsetTop through offsetParent (.akari-toc__list inside .akari-toc__track).
    const track = host.querySelector<HTMLElement>('.akari-toc__track')!
    const list = host.querySelector<HTMLElement>('.akari-toc__list')!
    Object.defineProperty(list, 'offsetTop', { value: 16, configurable: true })
    Object.defineProperty(list, 'offsetParent', { value: track, configurable: true })
    Object.defineProperty(links[0]!, 'offsetTop', { value: 0, configurable: true })
    Object.defineProperty(links[0]!, 'offsetParent', { value: list, configurable: true })
    Object.defineProperty(links[0]!, 'offsetHeight', { value: 44, configurable: true })

    mode.value = 'indicator'
    await nextTick()
    await nextTick()
    const indicatorStd = host.querySelector<HTMLElement>('.akari-toc__indicator')
    expect(indicatorStd?.style.top).toBe('16px')
    expect(indicatorStd?.style.height).toBe('44px')

    app.unmount()
  })

  it('isolates indicator inside .akari-toc__track, gates data-scrollable, and coalesces ResizeObserver via rAF', async () => {
    const observers: Array<{ callback: ResizeObserverCallback; targets: Element[] }> = []
    class FakeResizeObserver {
      callback: ResizeObserverCallback
      targets: Element[] = []
      constructor(cb: ResizeObserverCallback) {
        this.callback = cb
        observers.push(this)
      }
      observe(el: Element) {
        this.targets.push(el)
      }
      unobserve() {}
      disconnect() {}
    }
    vi.stubGlobal('ResizeObserver', FakeResizeObserver)
    cleanups.push(() => vi.unstubAllGlobals())

    const rafQueue: FrameRequestCallback[] = []
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafQueue.push(cb)
      return rafQueue.length
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {})

    const host = document.createElement('div')
    document.body.appendChild(host)
    cleanups.push(() => host.remove())

    const shortHeadings = [
      { id: 'h1', text: 'One', level: 2 },
      { id: 'h2', text: 'Two', level: 2 },
    ]
    const app = createApp(
      defineComponent({
        render: () =>
          h(TocRail, {
            overline: 'Outline',
            headings: shortHeadings,
          }),
      }),
    )
    app.mount(host)
    await nextTick()
    await nextTick()

    const scroller = host.querySelector<HTMLElement>('.akari-toc__scroller')!
    const track = scroller.querySelector<HTMLElement>(':scope > .akari-toc__track')!
    const list = track.querySelector<HTMLElement>(':scope > .akari-toc__list')!
    const indicator = track.querySelector<HTMLElement>(':scope > .akari-toc__indicator')!
    expect(track).not.toBeNull()
    expect(list).not.toBeNull()
    expect(indicator).not.toBeNull()
    expect(scroller.hasAttribute('data-scrollable')).toBe(false)

    // Verify ResizeObserver is coalesced in rAF rather than writing indicator synchronously.
    const links = track.querySelectorAll<HTMLAnchorElement>('.akari-toc__item')
    Object.defineProperty(links[0]!, 'offsetTop', { value: 24, configurable: true })
    Object.defineProperty(links[0]!, 'offsetHeight', { value: 40, configurable: true })
    Object.defineProperty(scroller, 'clientHeight', { value: 120, configurable: true })
    Object.defineProperty(track, 'offsetHeight', { value: 240, configurable: true })

    const tocObserver = observers.find((obs) => obs.targets.includes(track))!
    expect(tocObserver).toBeDefined()
    const queuedBefore = rafQueue.length
    tocObserver.callback([], tocObserver as unknown as ResizeObserver)
    tocObserver.callback([], tocObserver as unknown as ResizeObserver)
    expect(rafQueue.length).toBe(queuedBefore + 1)
    expect(indicator.style.top).not.toBe('24px')

    // Flushing rAF updates indicator and marks scroller as scrollable.
    const nextCb = rafQueue.pop()!
    nextCb(16)
    await nextTick()
    expect(indicator.style.top).toBe('24px')
    expect(indicator.style.height).toBe('40px')
    expect(scroller.hasAttribute('data-scrollable')).toBe(true)

    app.unmount()

    // Lists longer than MAX_VISIBLE_ITEMS (15) set data-scrollable immediately.
    const longHost = document.createElement('div')
    document.body.appendChild(longHost)
    cleanups.push(() => longHost.remove())
    const manyHeadings = Array.from({ length: 16 }, (_, i) => ({
      id: `m-${i}`,
      text: `Item ${i}`,
      level: 2,
    }))
    const longApp = createApp(
      defineComponent({
        render: () => h(TocRail, { overline: 'Outline', headings: manyHeadings }),
      }),
    )
    longApp.mount(longHost)
    await nextTick()
    await nextTick()
    expect(
      longHost.querySelector<HTMLElement>('.akari-toc__scroller')!.hasAttribute('data-scrollable'),
    ).toBe(true)
    longApp.unmount()
  })

  it('keeps active TocRail item typography layout-invariant without font-weight reflow', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/reading/TocRail.vue'), 'utf-8')
    const activeBlock = source.match(/^\.akari-toc__item\[aria-current\]\s*\{[^}]*\}/m)?.[0] ?? ''
    expect(activeBlock).not.toBe('')
    expect(activeBlock).not.toContain('font-weight')
    expect(activeBlock).toContain('text-shadow: 0 0 0.45px currentColor;')
    expect(source).toMatch(
      /@media \(forced-colors: active\)[\s\S]*\.akari-toc__item\[aria-current\][\s\S]*text-shadow: none;/,
    )
  })

  it('expands TocRail clip margin and track gutter so luminous indicator glow never clips', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/reading/TocRail.vue'), 'utf-8')
    expect(source).toMatch(/\.akari-toc\s*\{[\s\S]*?overflow-clip-margin:\s*20px;/)
    expect(source).toMatch(
      /@media \(max-width: 959\.98px\)\s*\{\s*\.akari-toc\s*\{[\s\S]*?height:\s*0;[\s\S]*?max-height:\s*0;[\s\S]*?overflow-clip-margin:\s*0px;/,
    )
    expect(source).toMatch(/\.akari-toc__track\s*\{[\s\S]*?padding:\s*16px;/)
    expect(source).toMatch(/\.akari-toc__indicator\s*\{[\s\S]*?inset-inline:\s*16px;/)
  })

  it('debounces contentObserver height-resize ticks before recomputing active heading', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const observers: Array<{ callback: ResizeObserverCallback; targets: Element[] }> = []
    class FakeResizeObserver {
      callback: ResizeObserverCallback
      targets: Element[] = []
      constructor(cb: ResizeObserverCallback) {
        this.callback = cb
        observers.push(this)
      }
      observe(el: Element) {
        this.targets.push(el)
      }
      unobserve() {}
      disconnect() {}
    }
    vi.stubGlobal('ResizeObserver', FakeResizeObserver)
    const rafQueue: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      rafQueue.push(cb)
      return rafQueue.length
    })
    vi.stubGlobal('cancelAnimationFrame', () => {})

    const root = document.createElement('div')
    const main = document.createElement('main')
    main.id = 'toc-debounce-main'
    const h1 = document.createElement('h2')
    h1.id = 'sec-1'
    h1.textContent = 'First'
    const h2 = document.createElement('h2')
    h2.id = 'sec-2'
    h2.textContent = 'Second'
    main.append(h1, h2)
    const tocMount = document.createElement('div')
    root.append(main, tocMount)
    document.body.appendChild(root)

    const rectSpy1 = vi.spyOn(h1, 'getBoundingClientRect').mockReturnValue({
      top: 0, bottom: 20, left: 0, right: 200, width: 200, height: 20, x: 0, y: 0, toJSON() {},
    } as DOMRect)
    const rectSpy2 = vi.spyOn(h2, 'getBoundingClientRect').mockReturnValue({
      top: 300, bottom: 320, left: 0, right: 200, width: 200, height: 20, x: 0, y: 300, toJSON() {},
    } as DOMRect)

    const app = createApp(
      defineComponent({
        render: () => h(TocRail, { overline: 'Outline', contentSelector: '#toc-debounce-main' }),
      }),
    )
    cleanups.push(() => {
      app.unmount()
      root.remove()
      vi.useRealTimers()
      vi.unstubAllGlobals()
    })
    app.mount(tocMount)
    await nextTick()
    await nextTick()
    await Promise.resolve()
    rectSpy1.mockClear()
    rectSpy2.mockClear()

    const contentObs = observers.find((obs) => obs.targets.includes(main))!
    expect(contentObs).toBeDefined()
    const rafBefore = rafQueue.length
    contentObs.callback([], contentObs as unknown as ResizeObserver)
    vi.advanceTimersByTime(60)
    contentObs.callback([], contentObs as unknown as ResizeObserver)
    vi.advanceTimersByTime(60)
    expect(rafQueue.length).toBe(rafBefore)
    expect(rectSpy1).not.toHaveBeenCalled()

    vi.advanceTimersByTime(60)
    expect(rafQueue.length).toBe(rafBefore + 1)
    rafQueue.pop()!(16)
    await nextTick()
    expect(rectSpy1).toHaveBeenCalled()
  })
})

describe('ReadingFabs', () => {
  it('renders in SSR, toggles compact TOC sheet, closes on Escape, and scrolls back to top', async () => {
    const ssr = await renderToString(
      createSSRApp(
        defineComponent({
          render: () => h(ReadingFabs, { showBackToTop: true, showToc: true }),
        }),
      ),
    )
    expect(ssr).toContain('akari-fabs')
    expect(ssr).toContain('Back to top')

    const media = mockMatchMedia(true)
    const scrollToSpy = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => {
      if (query.includes('prefers-reduced-motion')) {
        return {
          matches: true,
          media: query,
          onchange: null,
          addEventListener() {},
          removeEventListener() {},
          addListener() {},
          removeListener() {},
          dispatchEvent: () => false,
        } as unknown as MediaQueryList
      }
      return {
        matches: true,
        media: query,
        onchange: null,
        addEventListener() {},
        removeEventListener() {},
        addListener() {},
        removeListener() {},
        dispatchEvent: () => false,
      } as unknown as MediaQueryList
    })
    void media

    const fabRef = ref<{ refresh: () => void } | null>(null)
    const host = document.createElement('div')
    document.body.appendChild(host)
    const app = createApp(
      defineComponent({
        render: () =>
          h(ReadingFabs, {
            ref: fabRef,
            headings: [{ id: 'sec-1', text: 'Section 1', level: 2 }],
            threshold: 0,
          }),
      }),
    )
    app.mount(host)
    await nextTick()

    const tocBtn = host.querySelector<HTMLButtonElement>('.akari-toc-sheet__bar')!
    expect(tocBtn).not.toBeNull()
    expect(tocBtn.getAttribute('aria-expanded')).toBe('false')

    tocBtn.click()
    await nextTick()
    expect(tocBtn.getAttribute('aria-expanded')).toBe('true')
    expect(host.querySelector('.akari-fabs')!.hasAttribute('data-toc-open')).toBe(true)

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await nextTick()
    expect(tocBtn.getAttribute('aria-expanded')).toBe('false')

    Object.defineProperty(window, 'scrollY', { value: 400, configurable: true })
    const topBtn = host.querySelector<HTMLButtonElement>('.akari-fab')!
    topBtn.click()
    expect(scrollToSpy).toHaveBeenCalledWith({ top: 0, behavior: 'instant' })
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true })

    expect(() => fabRef.value!.refresh()).not.toThrow()
    app.unmount()
    host.remove()
  })

  it('supports luminous variant via prop and preset and obeys CSS hygiene', async () => {
    const direct = await renderToString(
      createSSRApp(
        defineComponent({
          render: () => h(ReadingFabs, { type: 'luminous' }),
        }),
      ),
    )
    expect(direct).toContain('data-type="luminous"')
    expect(direct).toContain('data-akari-energy')

    const preset = await renderToString(
      createSSRApp(
        defineComponent({
          setup() {
            provideUiVariants({ ReadingFabs: { type: 'luminous' } })
            return () =>
              h(
                defineComponent({
                  render: () => h(ReadingFabs),
                }),
              )
          },
        }),
      ),
    )
    expect(preset).toContain('data-type="luminous"')
    expect(preset).toContain('data-akari-energy')

    const source = readFileSync(resolve(process.cwd(), 'src/reading/ReadingFabs.vue'), 'utf-8')
    const luminousCss = source.slice(source.indexOf(".akari-fabs[data-type='luminous']"))
    expect(luminousCss).toContain('color-mix(')
    expect(luminousCss).toContain('in oklab')
    expect(luminousCss).not.toContain('in srgb')
    expect(luminousCss).not.toContain('!important')
    expect(luminousCss).not.toMatch(/:is\([^)]*::(?:before|after)/)
  })
})

describe('decoupled hero layouts and textless mode', () => {
  it('parses layout, hideText/text:false, align, scrim, and height in resolveHero while keeping unset keys omitted', () => {
    const plain = resolveHero({ hero: '/a.png' }, 'en-US')!
    expect('layout' in plain).toBe(false)
    expect('hideText' in plain).toBe(false)
    expect('align' in plain).toBe(false)
    expect('scrim' in plain).toBe(false)
    expect('height' in plain).toBe(false)

    const fullBleed = resolveHero(
      {
        hero: {
          image: '/hero.png',
          layout: 'full-bleed',
          align: 'center',
          scrim: 'dark',
          height: '420px',
          text: false,
        },
      },
      'en-US',
    )!
    expect(fullBleed.layout).toBe('full-bleed')
    expect(fullBleed.align).toBe('center')
    expect(fullBleed.scrim).toBe('dark')
    expect(fullBleed.height).toBe('420px')
    expect(fullBleed.hideText).toBe(true)

    const imageOnly = resolveHero(
      { hero: { image: '/only.png', type: 'image-only', text: true } },
      'en-US',
    )!
    expect(imageOnly.layout).toBe('image-only')
    expect(imageOnly.hideText).toBe(true)

    const ignoreAurora = resolveHero(
      { hero: { image: '/aurora.png', type: 'aurora' } },
      'en-US',
    )!
    expect('layout' in ignoreAurora).toBe(false)
    expect('hideText' in ignoreAurora).toBe(false)
  })

  it('renders aurora decoupled from layout, suppresses text lit/hero-plate on full-bleed & textless, and obeys CSS hygiene', async () => {
    const hero = resolveHero(
      { hero: { image: '/h.png', alt: 'Art', pattern: 'dots', date: '2026-12-28', tagline: 'Subtitle' } },
      'en-US',
    )!

    for (const layout of ['split', 'split-reverse', 'banner', 'full-bleed', 'minimal', 'image-only'] as const) {
      const html = await renderToString(
        createSSRApp(
          defineComponent({
            render: () =>
              h(PageHero, {
                hero,
                title: `Hero ${layout}`,
                type: 'aurora',
                layout,
                align: layout === 'full-bleed' ? 'center' : undefined,
                scrim: layout === 'full-bleed' ? 'dark' : undefined,
                height: layout === 'image-only' ? '360px' : undefined,
              }),
          }),
        ),
      )
      expect(html).toContain('data-type="aurora"')
      expect(html).toContain('data-akari-energy')
      expect(html).toContain(`data-hero-layout="${layout}"`)
      if (layout === 'full-bleed') {
        expect(html).toContain('data-hero-align="center"')
        expect(html).toContain('data-hero-scrim="dark"')
        expect(html).not.toMatch(/class="akari-page-hero__text"[^>]*data-akari-lit="custom"/)
      }
      if (layout === 'image-only') {
        expect(html).toContain('data-hero-textless')
        expect(html).toContain('--akari-hero-height:360px')
        expect(html).not.toMatch(/class="akari-page-hero__text"[^>]*data-akari-lit="custom"/)
      }
    }

    const registry = createSharedAnchorRegistry()
    const host = document.createElement('div')
    document.body.appendChild(host)
    cleanups.push(() => host.remove())
    const app = createApp(
      defineComponent({
        setup() {
          provideSharedAnchors(registry)
          return () =>
            h(PageHero, {
              hero,
              title: 'Full Bleed Aurora',
              type: 'aurora',
              layout: 'full-bleed',
              sharedId: 'hero-full-bleed',
              sharedTransition: true,
            })
        },
      }),
    )
    app.mount(host)
    await nextTick()
    expect(registry.getById('hero-full-bleed').map((e) => e.slot).sort()).toEqual([
      'cover',
      'eyebrow',
      'subtitle',
      'title',
    ])
    expect(
      host.querySelector('.akari-page-hero__media > .akari-page-hero__scrim'),
    ).not.toBeNull()
    app.unmount()

    const noScrimHtml = await renderToString(
      createSSRApp(
        defineComponent({
          render: () =>
            h(PageHero, {
              hero,
              title: 'No Scrim',
              type: 'aurora',
              layout: 'full-bleed',
              scrim: 'none',
            }),
        }),
      ),
    )
    expect(noScrimHtml).not.toContain('akari-page-hero__scrim')

    const textlessRegistry = createSharedAnchorRegistry()
    const textlessHost = document.createElement('div')
    document.body.appendChild(textlessHost)
    cleanups.push(() => textlessHost.remove())
    const textlessApp = createApp(
      defineComponent({
        setup() {
          provideSharedAnchors(textlessRegistry)
          return () =>
            h(PageHero, {
              hero,
              title: 'Textless Aurora',
              type: 'aurora',
              layout: 'full-bleed',
              hideText: true,
              sharedId: 'hero-textless',
              sharedTransition: true,
            })
        },
      }),
    )
    textlessApp.mount(textlessHost)
    await nextTick()
    expect(textlessRegistry.getById('hero-textless').map((e) => e.slot)).toEqual(['cover'])
    expect(textlessHost.querySelector('.akari-page-hero__scrim')).toBeNull()
    textlessApp.unmount()

    const source = readFileSync(resolve(process.cwd(), 'src/reading/PageHero.vue'), 'utf-8')
    const layoutCss = source.slice(source.indexOf('/* -------------------------------------------------------------------------\n * Decoupled hero layout variants'))
    expect(layoutCss).not.toContain('in srgb')
    expect(layoutCss).not.toContain('!important')
    expect(layoutCss).not.toMatch(/:is\([^)]*::(?:before|after)/)
  })

  it('parses hero.video as string, { src }, or { light, dark } and omits unset keys', () => {
    const plain = resolveHero({ hero: '/a.png' }, 'en-US')!
    expect('videoSrc' in plain).toBe(false)
    expect('videoDarkSrc' in plain).toBe(false)

    const strVideo = resolveHero({ hero: { image: '/a.png', video: ' /hero.webm ' } }, 'en-US')!
    expect(strVideo.videoSrc).toBe('/hero.webm')
    expect('videoDarkSrc' in strVideo).toBe(false)

    const objSrc = resolveHero({ hero: { image: '/a.png', video: { src: '/alt.webm' } } }, 'en-US')!
    expect(objSrc.videoSrc).toBe('/alt.webm')
    expect('videoDarkSrc' in objSrc).toBe(false)

    const paired = resolveHero(
      { hero: { image: '/a.png', video: { light: '/l.webm', dark: '/d.webm' } } },
      'en-US',
    )!
    expect(paired.videoSrc).toBe('/l.webm')
    expect(paired.videoDarkSrc).toBe('/d.webm')

    const dedup = resolveHero(
      { hero: { image: '/a.png', video: { light: '/same.webm', dark: '/same.webm' } } },
      'en-US',
    )!
    expect(dedup.videoSrc).toBe('/same.webm')
    expect('videoDarkSrc' in dedup).toBe(false)

    const blank = resolveHero({ hero: { image: '/a.png', video: '   ' } }, 'en-US')!
    expect('videoSrc' in blank).toBe(false)
    expect('videoDarkSrc' in blank).toBe(false)
  })

  it('manages PageHero background video lifecycle (deferred arm, IO, visibility, reduced-motion, bad GPU, error, slot override)', async () => {
    vi.useFakeTimers()
    const motion = mockMatchMedia(false)

    let ioCallback: IntersectionObserverCallback | null = null
    const ioObserve = vi.fn()
    const ioDisconnect = vi.fn()
    class MockIntersectionObserver {
      constructor(cb: IntersectionObserverCallback) {
        ioCallback = cb
      }
      observe = ioObserve
      disconnect = ioDisconnect
      unobserve = vi.fn()
      takeRecords = vi.fn(() => [])
      root = null
      rootMargin = ''
      thresholds = []
    }
    const origIO = globalThis.IntersectionObserver
    const origRaf = globalThis.requestAnimationFrame
    const origCancelRaf = globalThis.cancelAnimationFrame
    const origRIC = (window as Window & { requestIdleCallback?: unknown }).requestIdleCallback
    const origCIC = (window as Window & { cancelIdleCallback?: unknown }).cancelIdleCallback

    globalThis.IntersectionObserver = MockIntersectionObserver as unknown as typeof IntersectionObserver
    globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) =>
      setTimeout(() => cb(0), 16) as unknown as number) as typeof requestAnimationFrame
    globalThis.cancelAnimationFrame = ((id: number) => clearTimeout(id)) as typeof cancelAnimationFrame
    Reflect.deleteProperty(window, 'requestIdleCallback')
    Reflect.deleteProperty(window, 'cancelIdleCallback')

    cleanups.push(() => {
      globalThis.IntersectionObserver = origIO
      globalThis.requestAnimationFrame = origRaf
      globalThis.cancelAnimationFrame = origCancelRaf
      if (origRIC !== undefined) {
        (window as Window & { requestIdleCallback?: unknown }).requestIdleCallback = origRIC
      }
      if (origCIC !== undefined) {
        (window as Window & { cancelIdleCallback?: unknown }).cancelIdleCallback = origCIC
      }
      delete document.documentElement.dataset.akariGpuTier
      Object.defineProperty(document, 'hidden', { value: false, configurable: true })
    })

    const videoHero = resolveHero(
      {
        hero: {
          image: { light: '/l.png', dark: '/d.png', alt: 'Art' },
          video: { light: '/l.webm', dark: '/d.webm' },
        },
      },
      'en-US',
    )!

    const host = document.createElement('div')
    document.body.appendChild(host)
    cleanups.push(() => host.remove())

    const scheme = ref<'light' | 'dark'>('light')
    const overrideVideo = ref<string | undefined>(undefined)
    const app = createApp(
      defineComponent({
        setup() {
          provideUiContext({ resolveUrl: (p) => `/docs${p}` })
          return () =>
            h(PageHero, {
              hero: videoHero,
              title: 'Video Hero',
              scheme: scheme.value,
              videoSrc: overrideVideo.value,
            })
        },
      }),
    )
    app.mount(host)
    await nextTick()

    let video = host.querySelector('video') as HTMLVideoElement | null
    expect(video).not.toBeNull()
    expect(video!.getAttribute('src')).toBeNull()
    expect(video!.getAttribute('preload')).toBe('none')
    expect(ioObserve).toHaveBeenCalledWith(video)

    // Advance past rAF (16ms) + fallback timer (150ms) to arm video download.
    vi.advanceTimersByTime(200)
    await nextTick()
    expect(video!.getAttribute('src')).toBe('/docs/l.webm')
    expect(video!.getAttribute('preload')).toBe('auto')
    expect(video!.getAttribute('poster')).toBe('/docs/l.png')

    const playSpy = vi.spyOn(video!, 'play').mockRejectedValue(new Error('Autoplay blocked'))
    const pauseSpy = vi.spyOn(video!, 'pause').mockImplementation(() => {})

    // loadeddata marks ready & invokes play (autoplay rejection swallowed safely).
    video!.dispatchEvent(new Event('loadeddata'))
    await nextTick()
    expect(video!.classList.contains('is-ready')).toBe(true)
    expect(playSpy).toHaveBeenCalledTimes(1)

    // Leaving viewport pauses playback; re-entering resumes.
    ioCallback!([{ isIntersecting: false } as IntersectionObserverEntry], {} as IntersectionObserver)
    expect(pauseSpy).toHaveBeenCalledTimes(1)
    ioCallback!([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver)
    expect(playSpy).toHaveBeenCalledTimes(2)

    // Page hidden pauses playback; visible resumes.
    Object.defineProperty(document, 'hidden', { value: true, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
    expect(pauseSpy).toHaveBeenCalledTimes(2)
    Object.defineProperty(document, 'hidden', { value: false, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
    expect(playSpy).toHaveBeenCalledTimes(3)

    // Dark scheme swaps to dark video URL resolved via uiContext.resolveUrl.
    scheme.value = 'dark'
    await nextTick()
    video = host.querySelector('video')
    expect(video!.getAttribute('src')).toBe('/docs/d.webm')
    expect(video!.getAttribute('poster')).toBe('/docs/d.png')

    // Explicit videoSrc prop overrides hero.videoSrc.
    scheme.value = 'light'
    overrideVideo.value = 'https://cdn.example.com/override.webm'
    await nextTick()
    video = host.querySelector('video')
    expect(video!.getAttribute('src')).toBe('https://cdn.example.com/override.webm')

    // Error hides video and preserves static image underneath.
    video!.dispatchEvent(new Event('error'))
    await nextTick()
    expect(host.querySelector('video')).toBeNull()
    expect(host.querySelector('img.akari-page-hero__image--light')).not.toBeNull()

    // Switching scheme resets videoFailed state.
    scheme.value = 'dark'
    await nextTick()
    expect(host.querySelector('video')).not.toBeNull()

    // Reduced motion hides video, turning it off restores video.
    motion.set(true)
    await nextTick()
    expect(host.querySelector('video')).toBeNull()
    motion.set(false)
    await nextTick()
    expect(host.querySelector('video')).not.toBeNull()

    // Bad GPU tier via MutationObserver removes video immediately.
    document.documentElement.dataset.akariGpuTier = 'bad'
    await nextTick()
    await Promise.resolve()
    await nextTick()
    expect(host.querySelector('video')).toBeNull()

    app.unmount()

    // Bad GPU tier present before mount never renders or arms video.
    const badHost = document.createElement('div')
    document.body.appendChild(badHost)
    cleanups.push(() => badHost.remove())
    const badApp = createApp(
      defineComponent({
        render: () => h(PageHero, { hero: videoHero, title: 'Bad GPU Hero' }),
      }),
    )
    badApp.mount(badHost)
    vi.advanceTimersByTime(500)
    await nextTick()
    expect(badHost.querySelector('video')).toBeNull()
    expect(badHost.querySelector('img')).not.toBeNull()
    badApp.unmount()

    // Custom #media slot overrides both default img and video.
    delete document.documentElement.dataset.akariGpuTier
    const slotHost = document.createElement('div')
    document.body.appendChild(slotHost)
    cleanups.push(() => slotHost.remove())
    const slotApp = createApp(
      defineComponent({
        render: () =>
          h(
            PageHero,
            { hero: videoHero, title: 'Custom Media Hero' },
            { media: () => h('div', { class: 'custom-media-slot' }, 'Custom') },
          ),
      }),
    )
    slotApp.mount(slotHost)
    await nextTick()
    expect(slotHost.querySelector('.custom-media-slot')).not.toBeNull()
    expect(slotHost.querySelector('video')).toBeNull()
    expect(slotHost.querySelector('img')).toBeNull()
    slotApp.unmount()
  })

  it('absorbs pearl scrims, light-mode calibration, aurora hover easing, and VT inner-relief rules cleanly', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/reading/PageHero.vue'), 'utf-8')
    expect(source).toContain('--akari-light-rim-vivid')
    expect(source).toContain('--akari-light-halo-core')
    expect(source).toContain('--_hero-veil-bottom: 84%;')
    expect(source).toContain('var(--md-sys-color-primary-container, #eaddff) 24%')
    expect(source).toContain('var(--md-sys-color-primary-fixed, #eaddff) 24%')
    expect(source).toContain(':root:not([data-akari-vt-capturing]):not([data-akari-light-settling])')
    expect(source).toContain('akari-page-hero__rim-spot[data-akari-light-rim]')
    expect(source).toContain('.akari-article-header__chip')
    expect(source).toContain('.akari-page-hero__video.is-ready')
    expect(source).not.toContain('in srgb')
    expect(source).not.toContain('!important')
    expect(source).not.toContain('-webkit-mask-image')
    expect(source).not.toMatch(/:is\([^)]*::(?:before|after)/)
    expect(source).not.toContain('filter: blur(')
  })
})
