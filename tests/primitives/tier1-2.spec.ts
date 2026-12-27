// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createApp, createSSRApp, defineComponent, h, nextTick, ref } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { provideUiContext, provideUiVariants } from '../../src/core'
import {
  LoadingBar,
  PAGE_SHARE,
  PATTERN_NAMES,
  PATTERN_TILES,
  SocialIcon,
  WavyDivider,
  enhanceLazyMedia,
  isPatternName,
  randomPattern,
  resourceProgress,
  trickle,
  useLazyMedia,
} from '../../src/primitives'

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
})

describe('WavyDivider', () => {
  it('supports wavy/hairline types, custom color, and 4-tier variant precedence', async () => {
    const renderDivider = (
      props: { type?: 'wavy' | 'hairline'; color?: string },
      preset?: 'wavy' | 'hairline',
      page?: 'wavy' | 'hairline',
    ) =>
      renderToString(
        createSSRApp(
          defineComponent({
            setup() {
              if (preset) provideUiVariants({ WavyDivider: { type: preset } })
              if (page) provideUiContext({ pageVariants: { WavyDivider: { type: page } } })
              return () => h(WavyDivider, props)
            },
          }),
        ),
      )

    const defaultHtml = await renderDivider({})
    expect(defaultHtml).toContain('role="separator"')
    expect(defaultHtml).toContain('data-type="wavy"')
    expect(defaultHtml).toContain('akari-wavy-divider--wavy')

    // Child must read provider from parent component, so test preset/page via wrapper.
    const fromPreset = await renderToString(
      createSSRApp(
        defineComponent({
          setup() {
            provideUiVariants({ WavyDivider: { type: 'hairline' } })
            return () => h(defineComponent({ render: () => h(WavyDivider, { color: '#ff0055' }) }))
          },
        }),
      ),
    )
    expect(fromPreset).toContain('data-type="hairline"')
    expect(fromPreset).toContain('akari-wavy-divider--hairline')
    expect(fromPreset).toContain('--akari-wavy-divider-color:#ff0055')

    const explicitOverridesPreset = await renderToString(
      createSSRApp(
        defineComponent({
          setup() {
            provideUiVariants({ WavyDivider: { type: 'hairline' } })
            return () =>
              h(defineComponent({ render: () => h(WavyDivider, { type: 'wavy' }) }))
          },
        }),
      ),
    )
    expect(explicitOverridesPreset).toContain('data-type="wavy"')
  })

  it('uses a seamless tiled SVG mask extending past both 32px tile boundaries', () => {
    const wavySrc = readFileSync(resolve(process.cwd(), 'src/primitives/WavyDivider.vue'), 'utf8')
    const wavyBlock = wavySrc.slice(
      wavySrc.indexOf('.akari-wavy-divider--wavy {'),
      wavySrc.indexOf('.akari-wavy-divider--hairline {'),
    )
    const luminousBlock = wavySrc.slice(
      wavySrc.indexOf('.akari-wavy-divider--luminous {'),
      wavySrc.indexOf(":is([scheme='dark'], [data-theme='dark'], .dark) .akari-wavy-divider--luminous"),
    )

    const hairlineBlock = wavySrc.slice(
      wavySrc.indexOf('.akari-wavy-divider--hairline {'),
      wavySrc.indexOf('.akari-wavy-divider--luminous {'),
    )
    expect(hairlineBlock).toContain('border-radius: 9999px;')

    for (const [block, strokeWidth, capRadius] of [
      [wavyBlock, '1.5', '0.75'],
      [luminousBlock, '1.75', '0.875'],
    ] as const) {
      expect(block).toContain("viewBox='0%200%2032%208'")
      expect(block).toContain("preserveAspectRatio='none'")
      expect(block).toContain(`stroke-width='${strokeWidth}'`)
      expect(block).toContain(`cx='2'%20cy='1.3'%20r='${capRadius}'`)
      expect(block).toContain('round no-repeat, no-repeat, no-repeat')
      expect(block).toContain('content-box, border-box, border-box')
      expect(block).toContain('M-16%206.7')
      expect(block).toContain('48%206.7')
      expect(block).not.toContain('M0 4c')
      expect(block).not.toContain('M0%204c')
    }
  })
})

describe('loading state helpers', () => {
  it('computes asymptotic trickle and bounded resourceProgress', () => {
    expect(PAGE_SHARE).toBe(0.7)
    expect(trickle(0)).toBeCloseTo(0.07)
    expect(trickle(0.5)).toBeCloseTo(0.52)
    expect(trickle(0.7)).toBe(0.7)
    expect(trickle(0.9)).toBe(0.9)
    expect(trickle(0.2, 0.5)).toBeCloseTo(0.23)

    expect(resourceProgress(0, 0)).toBe(1)
    expect(resourceProgress(0, 4)).toBeCloseTo(0.7)
    expect(resourceProgress(2, 4)).toBeCloseTo(0.85)
    expect(resourceProgress(4, 4)).toBeCloseTo(1)
    expect(resourceProgress(8, 4)).toBeCloseTo(1)
    expect(resourceProgress(1, 2, 0.4)).toBeCloseTo(0.7)
  })
})

describe('LoadingBar', () => {
  it('renders SSR attributes, localized labels for all 6 locales, and exposes element', async () => {
    const cases: Array<[string, string]> = [
      ['en', 'Loading page'],
      ['zh-CN', '正在加载页面'],
      ['ja', 'ページを読み込み中'],
      ['ko', '페이지 로드 중'],
      ['fr', 'Chargement de la page'],
      ['ar', 'جارٍ تحميل الصفحة'],
    ]

    for (const [lang, expected] of cases) {
      const html = await renderToString(
        createSSRApp(
          defineComponent({
            setup() {
              provideUiContext({ lang })
              return () =>
                h(
                  defineComponent({
                    render: () =>
                      h(LoadingBar, {
                        progress: 0.42,
                        visible: true,
                        booting: true,
                        zIndex: 55,
                      }),
                  }),
                )
            },
          }),
        ),
      )
      expect(html).toContain('role="progressbar"')
      expect(html).toContain(`aria-label="${expected}"`)
      expect(html).toContain('aria-valuenow="42"')
      expect(html).toContain('data-visible')
      expect(html).toContain('data-booting')
      expect(html).toContain('scaleX(0.42)')
      expect(html).toContain('z-index:55')
    }

    const barRef = ref<{ element: HTMLElement | null } | null>(null)
    const host = document.createElement('div')
    document.body.appendChild(host)
    const app = createApp(
      defineComponent({
        render: () => h(LoadingBar, { ref: barRef, label: 'Custom load', visible: false }),
      }),
    )
    app.mount(host)
    expect(barRef.value?.element?.getAttribute('aria-label')).toBe('Custom load')
    expect(barRef.value?.element?.getAttribute('aria-hidden')).toBe('true')
    app.unmount()
    host.remove()
  })

  it('supports luminous variant, fullscreen laser field stage, fade-tail cleanup, and oklab hygiene', async () => {
    vi.useFakeTimers()
    try {
      const presetHtml = await renderToString(
        createSSRApp(
          defineComponent({
            setup() {
              provideUiVariants({ LoadingBar: { type: 'luminous', laserField: true } })
              return () =>
                h(
                  defineComponent({
                    render: () => h(LoadingBar, { progress: 0.64, visible: true }),
                  }),
                )
            },
          }),
        ),
      )
      expect(presetHtml).toContain('data-type="luminous"')
      expect(presetHtml).toContain('data-laser-field')
      expect(presetHtml).toContain('data-flowing')
      expect(presetHtml).toContain('akari-loading-bar__field')
      expect(presetHtml).toContain('akari-loading-bar__aura-stage')
      expect(presetHtml).toContain('akari-loading-bar__dot-mask')
      expect(presetHtml).toContain('akari-loading-bar__laser--a')
      expect(presetHtml).toContain('akari-loading-bar__laser--b')
      expect(presetHtml).toContain('akari-loading-bar__laser--c')
      expect(presetHtml).toContain('akari-loading-bar__comet-rail')

      const visible = ref(true)
      const progress = ref(0.35)
      const host = document.createElement('div')
      document.body.appendChild(host)
      const app = createApp(
        defineComponent({
          setup() {
            provideUiVariants({ LoadingBar: { type: 'luminous', laserField: true } })
            return () =>
              h(
                defineComponent({
                  render: () =>
                    h(LoadingBar, {
                      progress: progress.value,
                      visible: visible.value,
                    }),
                }),
              )
          },
        }),
      )
      app.mount(host)
      const bar = host.querySelector<HTMLElement>('.akari-loading-bar')!
      expect(bar.firstElementChild?.classList.contains('akari-loading-bar__indicator')).toBe(true)
      expect(bar.hasAttribute('data-visible')).toBe(true)
      expect(bar.hasAttribute('data-flowing')).toBe(true)

      progress.value = 1
      visible.value = false
      await nextTick()
      expect(bar.hasAttribute('data-visible')).toBe(false)
      // Flow tail holds laser field mounted during completion fade-out
      expect(bar.hasAttribute('data-flowing')).toBe(true)

      vi.advanceTimersByTime(760)
      await nextTick()
      expect(bar.hasAttribute('data-flowing')).toBe(false)

      app.unmount()
      host.remove()

      const src = readFileSync(resolve(process.cwd(), 'src/primitives/LoadingBar.vue'), 'utf8')
      expect(src).not.toMatch(/color-mix\(\s*in\s+srgb/i)
      expect(src).toContain('@media (prefers-reduced-motion: reduce)')
      expect(src).toContain('@media (forced-colors: active)')
      expect(src).toContain(':root[data-akari-vt-capturing] .akari-loading-bar')
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('SocialIcon', () => {
  it('renders inline SVGs for github/npm and falls back to m3e-icon', async () => {
    const github = await renderToString(createSSRApp(defineComponent({ render: () => h(SocialIcon, { icon: 'github' }) })))
    expect(github).toContain('<svg')
    expect(github).toContain('viewBox="0 0 512 512"')

    const npm = await renderToString(createSSRApp(defineComponent({ render: () => h(SocialIcon, { icon: 'npm' }) })))
    expect(npm).toContain('<svg')
    expect(npm).toContain('viewBox="0 0 576 512"')

    const fallback = await renderToString(createSSRApp(defineComponent({ render: () => h(SocialIcon, { icon: 'mail' }) })))
    expect(fallback).toContain('<m3e-icon')
    expect(fallback).toContain('name="mail"')
  })
})

describe('patterns', () => {
  it('validates names, provides tile metadata, and picks patterns deterministically', () => {
    expect(PATTERN_NAMES).toEqual(['dots', 'grid', 'plus', 'diagonal', 'waves'])
    for (const name of PATTERN_NAMES) {
      expect(isPatternName(name)).toBe(true)
      expect(PATTERN_TILES[name].tile).toContain('data:image/svg+xml')
      expect(PATTERN_TILES[name].size.length).toBeGreaterThan(0)
    }
    expect(isPatternName('none')).toBe(false)
    expect(isPatternName('unknown')).toBe(false)
    expect(isPatternName(123)).toBe(false)

    expect(randomPattern(() => 0)).toBe('dots')
    expect(randomPattern(() => 0.999)).toBe('waves')
    expect(randomPattern(() => 0.4)).toBe('plus')
  })
})

describe('enhanceLazyMedia & useLazyMedia', () => {
  it('applies metadata dimensions/color, wraps <picture>, skips excluded containers, and settles on load/error', () => {
    const root = document.createElement('div')
    root.innerHTML = `
      <img class="plain" src="/photo.png" />
      <img class="with-width" src="/photo.png" width="200" />
      <img class="with-height" src="/photo.png" height="100" />
      <img class="data-url" src="data:image/png;base64,abc" />
      <picture><source srcset="/photo.avif" type="image/avif" /><img class="pic-img" src="/photo.png" /></picture>
      <button><img class="in-btn" src="/icon.png" /></button>
      <div data-akari-media="managed"><img class="managed" src="/hero.png" /></div>
    `
    const metaMap: Record<string, { width: number; height: number; color: string }> = {
      '/photo.png': { width: 800, height: 400, color: '#112233' },
    }
    const plain = root.querySelector<HTMLImageElement>('.plain')!
    Object.defineProperty(plain, 'complete', { value: false, configurable: true })

    enhanceLazyMedia(root, {
      resolveMediaMeta: (src) => metaMap[src] ?? null,
    })

    const plainFrame = plain.parentElement!
    expect(plainFrame.className).toBe('akari-lazy-media')
    expect(plainFrame.dataset.state).toBe('loading')
    expect(plainFrame.style.getPropertyValue('--akari-media-color')).toBe('#112233')
    expect(plain.getAttribute('loading')).toBe('lazy')
    expect(plain.getAttribute('decoding')).toBe('async')
    expect(plain.width).toBe(800)
    expect(plain.height).toBe(400)
    expect(plainFrame.querySelector('.akari-lazy-media__overlay m3e-loading-indicator')).not.toBeNull()

    plain.dispatchEvent(new Event('load'))
    expect(plainFrame.dataset.state).toBe('loaded')

    const withWidth = root.querySelector<HTMLImageElement>('.with-width')!
    expect(withWidth.height).toBe(100)

    const withHeight = root.querySelector<HTMLImageElement>('.with-height')!
    expect(withHeight.width).toBe(200)

    const pic = root.querySelector('picture')!
    expect(pic.parentElement!.className).toBe('akari-lazy-media')

    const dataImg = root.querySelector<HTMLImageElement>('.data-url')!
    expect(dataImg.parentElement!.className).toBe('akari-lazy-media')
    expect(dataImg.parentElement!.style.getPropertyValue('--akari-media-color')).toBe('')

    expect(root.querySelector('.in-btn')!.closest('.akari-lazy-media')).toBeNull()
    expect(root.querySelector('.managed')!.closest('.akari-lazy-media')).toBeNull()

    // Idempotent on second call
    const frameCount = root.querySelectorAll('.akari-lazy-media').length
    enhanceLazyMedia(root, { resolveMediaMeta: (src) => metaMap[src] ?? null })
    expect(root.querySelectorAll('.akari-lazy-media').length).toBe(frameCount)
  })

  it('uses uiContext.resolveMediaMeta and observes dynamically appended images', async () => {
    const rafCallbacks: FrameRequestCallback[] = []
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCallbacks.push(cb)
      return rafCallbacks.length
    })

    const containerRef = ref<HTMLElement | null>(null)
    const host = document.createElement('div')
    document.body.appendChild(host)

    const Consumer = defineComponent({
      setup() {
        useLazyMedia(containerRef)
        return () => h('div', { ref: containerRef })
      },
    })

    const app = createApp(
      defineComponent({
        setup() {
          provideUiContext({
            resolveMediaMeta: (src) => (src === '/dyn.png' ? { width: 300, height: 150, color: '#abcdef' } : null),
          })
          return () => h(Consumer)
        },
      }),
    )
    app.mount(host)

    const img = document.createElement('img')
    img.src = '/dyn.png'
    containerRef.value!.appendChild(img)

    await Promise.resolve()
    await nextTick()
    while (rafCallbacks.length) rafCallbacks.shift()!(16)

    const frame = img.closest('.akari-lazy-media') as HTMLElement | null
    expect(frame).not.toBeNull()
    expect(frame!.style.getPropertyValue('--akari-media-color')).toBe('#abcdef')
    expect(img.width).toBe(300)
    expect(img.height).toBe(150)

    app.unmount()
    host.remove()
  })

  it('supports luminous variant on WavyDivider', async () => {
    const html = await renderToString(
      createSSRApp(
        defineComponent({
          render: () => h(WavyDivider, { type: 'luminous' }),
        }),
      ),
    )
    expect(html).toContain('data-type="luminous"')
    expect(html).toContain('akari-wavy-divider--luminous')
    expect(html).toContain('data-akari-energy')
  })
})

describe('dynamic theme-derived energy & pattern CSS contracts', () => {
  const energyCss = readFileSync(resolve(process.cwd(), 'src/primitives/energy.css'), 'utf8')
  const energyM3eCss = readFileSync(resolve(process.cwd(), 'src/primitives/energy-m3e.css'), 'utf8')
  const patternsCss = readFileSync(resolve(process.cwd(), 'src/primitives/patterns.css'), 'utf8')

  it('derives all prism & energy tokens dynamically via OKLCH with proportional chroma and separate dark curves', () => {
    for (const hex of ['#00d2ff', '#7c4dff', '#ff3d9a', '#ffb300', '#12df99', '#00b8d4']) {
      expect(energyCss).not.toContain(hex)
    }
    expect(energyCss).not.toMatch(/oklch\(\s*0\.(?:81|63|68|83|82)\s/)
    expect(energyCss).not.toMatch(/clamp\(\s*0\.1[12]\s*,/)

    const supportsStart = energyCss.indexOf('@supports (color: oklch(from red l c h))')
    expect(supportsStart).toBeGreaterThan(-1)
    const supportsBlock = energyCss.slice(supportsStart, energyCss.indexOf('/* Shared borderless'))
    const darkMarker = ":is([scheme='dark'], [data-theme='dark'], .dark) [data-akari-energy]"
    expect(supportsBlock).toContain(darkMarker)

    const [lightSupports, darkSupports] = supportsBlock.split(darkMarker)
    for (const token of [
      '--akari-energy-shift',
      '--akari-energy-spark',
      '--akari-energy-cyan',
      '--akari-prism-violet',
      '--akari-prism-cyan',
      '--akari-prism-magenta',
      '--akari-prism-mint',
      '--akari-prism-gold',
    ]) {
      expect(lightSupports).toContain(`${token}:`)
      expect(darkSupports).toContain(`${token}:`)
    }
    expect(lightSupports).toContain('min(0.175, calc(c * 1.32))')
    expect(darkSupports).toContain('min(0.17, calc(c * 1.38))')
    expect(supportsBlock).not.toMatch(/min\(0\.2[0-9]/)
    expect(darkSupports).toContain('calc(l - ')
    expect(darkSupports).not.toMatch(/clamp\(\s*0\.(?:75|76|77|78|79|80)\s*,/)
    expect(darkSupports).not.toMatch(/,\s*0\.8[5-8]\s*\)/)
  })

  it('routes regular M3E lit-hover glows and dark form-field focus outline through energy-shift/spark', () => {
    const regularSection = energyM3eCss.slice(
      energyM3eCss.indexOf('/* Boosted 3-color soft glow on lit-hover tonal'),
    )
    expect(regularSection).not.toContain('--akari-prism-cyan')
    expect(regularSection).not.toContain('--akari-prism-magenta')
    expect(regularSection).toContain('--_lit-shift')
    expect(regularSection).toContain('--_lit-spark')
    expect(regularSection).toContain('--m3e-form-field-focused-outline-color: var(--akari-energy-shift);')
    expect(energyM3eCss).toContain('--_akari-prism-ink: var(--md-sys-color-on-primary, #ffffff);')
    expect(energyM3eCss).toContain('--_akari-prism-ink: var(--md-sys-color-on-primary, #1d1b20);')
  })

  it('synchronizes m3e-button and m3e-icon-button host border-radius and transition with M3E pressed shape morph', () => {
    const buttonSection = energyM3eCss.slice(
      energyM3eCss.indexOf('/* ---------------------------------------------------------------------------\n * m3e-button'),
      energyM3eCss.indexOf('/* ---------------------------------------------------------------------------\n * m3e-segmented-button'),
    )
    const iconButtonSection = energyM3eCss.slice(
      energyM3eCss.indexOf('/* ---------------------------------------------------------------------------\n * m3e-icon-button'),
      energyM3eCss.indexOf('/* ---------------------------------------------------------------------------\n * m3e-segmented-button'),
    )
    const buttonOnlySection = buttonSection.slice(0, buttonSection.length - iconButtonSection.length)

    for (const token of [
      '--_akari-btn-radius',
      '--_akari-btn-shape-pressed',
      '--_akari-icon-btn-radius',
      '--_akari-icon-btn-shape-pressed',
    ]) {
      expect(energyM3eCss).toContain(`${token}:`)
    }

    for (const size of ['extra-small', 'small', 'medium', 'large', 'extra-large']) {
      expect(buttonOnlySection).toContain(`--m3e-button-${size}-shape-pressed-morph`)
      expect(iconButtonSection).toContain(`--m3e-icon-button-${size}-shape-pressed-morph`)
    }

    expect(buttonOnlySection).toMatch(/--_akari-btn-shape-round:\s*min\([\s\S]*?calc\([\s\S]*?\/ 2\)/)
    expect(iconButtonSection).toMatch(/--_akari-icon-btn-shape-round:\s*min\([\s\S]*?calc\([\s\S]*?\/ 2\)/)

    expect(buttonOnlySection).toContain(
      'm3e-button:not([disabled]):not([disabled-interactive]):not([loading]):not(:is(:state(--connected), :--connected)):is(:state(--pressed), :--pressed)',
    )
    expect(iconButtonSection).toContain(
      'm3e-icon-button:not([disabled]):not([disabled-interactive]):not([loading]):not(:is(:state(--connected), :--connected)):is(:state(--pressed), :--pressed)',
    )

    // border-radius transition present on m3e-button, prismatic m3e-button, and m3e-icon-button
    const radiusTransitionMatches = buttonSection.match(
      /border-radius var\(--md-sys-motion-spring-fast-effects/g,
    )
    expect(radiusTransitionMatches?.length).toBe(3)

    expect(buttonOnlySection).toContain('border-radius: calc(var(--_akari-btn-radius) + 2px);')
    expect(energyM3eCss).toContain('border-radius: var(--_akari-btn-radius);')

    // No hardcoded full-pill border-radius declarations left on button/icon-button variant rules
    expect(buttonOnlySection).not.toContain('border-radius: var(--md-sys-shape-corner-full, 9999px);')
    expect(iconButtonSection).not.toContain('border-radius: var(--md-sys-shape-corner-full, 9999px);')
  })

  it('preserves exact resting base layers on m3e-button lit-hover teardown to prevent fade-out flicker', () => {
    const btnBgDeclCount = (energyM3eCss.match(/--_akari-btn-bg:\s*linear-gradient\(/g) ?? []).length
    expect(btnBgDeclCount).toBe(6)

    const lightRestBgCount = (energyM3eCss.match(/background-image:\s*var\(--_akari-btn-bg\);/g) ?? []).length
    expect(lightRestBgCount).toBe(3)

    const litHoverStart = energyM3eCss.indexOf('/* Boosted 3-color soft glow on lit-hover tonal')
    const litHoverEnd = energyM3eCss.indexOf('/* ---------------------------------------------------------------------------\n * m3e-icon-button')
    const litHoverSection = energyM3eCss.slice(litHoverStart, litHoverEnd)
    expect(litHoverSection).not.toContain('linear-gradient(')
    expect((litHoverSection.match(/var\(--_akari-btn-bg\)/g) ?? []).length).toBe(2)

    const prismStart = energyM3eCss.indexOf('/* Strong cursor-localized 5-hue rainbow edge sweep while hovered */')
    const prismEnd = energyM3eCss.indexOf('/* Keyboard focus fallback without pointer coordinates */')
    const prismLitBlock = energyM3eCss.slice(prismStart, prismEnd)
    expect(prismLitBlock).toMatch(/var\(--_akari-prism-gloss\),\s*var\(--_akari-prism-body\),/)

    const extractList = (prop: string): string[] => {
      const match = prismLitBlock.match(new RegExp(`${prop}:\\s*([\\s\\S]*?);`))
      expect(match).not.toBeNull()
      const items: string[] = []
      let depth = 0
      let current = ''
      for (const ch of match![1]!) {
        if (ch === '(') depth += 1
        else if (ch === ')') depth -= 1
        if (ch === ',' && depth === 0) {
          if (current.trim()) items.push(current.trim())
          current = ''
        } else {
          current += ch
        }
      }
      if (current.trim()) items.push(current.trim())
      return items
    }

    expect(extractList('background-origin').length).toBe(10)
    expect(extractList('background-clip').length).toBe(10)
    expect(extractList('background-size').length).toBe(10)
    expect(extractList('background-position').length).toBe(10)
    expect(extractList('background-origin').slice(0, 4)).toEqual([
      'padding-box',
      'padding-box',
      'padding-box',
      'padding-box',
    ])
    expect(extractList('background-clip').slice(0, 4)).toEqual([
      'padding-box',
      'padding-box',
      'padding-box',
      'padding-box',
    ])
  })

  it('defines distinct dark-mode pattern glow and spot strength', () => {
    expect(patternsCss).toContain('--akari-pattern-glow: 4%;')
    expect(patternsCss).toContain('--akari-pattern-spot: 0.1;')
    expect(patternsCss).toContain(":is([scheme='dark'], [data-theme='dark'], .dark) [data-akari-pattern]")
    expect(patternsCss).toContain('--akari-pattern-glow: 6.5%;')
    expect(patternsCss).toContain('--akari-pattern-spot: 0.13;')
  })
})
