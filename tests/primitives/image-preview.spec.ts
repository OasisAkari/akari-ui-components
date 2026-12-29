// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { createApp, createSSRApp, defineComponent, h, nextTick, ref, type VNode } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { beforeEach, describe, expect, it } from 'vitest'

beforeEach(() => {
  if (typeof HTMLElement.prototype.attachInternals !== 'function') {
    Object.defineProperty(HTMLElement.prototype, 'attachInternals', {
      configurable: true,
      value() {
        return {
          states: new Set<string>(),
          setValidity() {},
          setFormValue() {},
          checkValidity: () => true,
          reportValidity: () => true,
        }
      },
    })
  }
})

import {
  provideUiContext,
  provideUiVariants,
  type AkariUiContext,
  type AkariVariantMap,
} from '../../src/core'
import {
  IMAGE_PREVIEW_MAX_SCALE,
  IMAGE_PREVIEW_MIN_SCALE,
  IMAGE_PREVIEW_ZOOM_STEP,
  ImagePreview,
  clampImageScale,
  extractMediaDominantHex,
  isImageTransformed,
  previewChrome,
  rotateImage,
  rotationFitScale,
  scaleLabel,
  uprightRotation,
  unwindRotation,
  wheelImageScale,
  zoomImageScale,
  type ImagePreviewProps,
} from '../../src/primitives'

function renderImagePreview(
  props: ImagePreviewProps,
  options?: {
    context?: AkariUiContext
    variants?: AkariVariantMap
    slot?: () => VNode | string | Array<VNode | string>
  },
): Promise<string> {
  const Root = defineComponent({
    setup() {
      if (options?.context) {
        provideUiContext(options.context)
      }
      if (options?.variants) {
        provideUiVariants(options.variants)
      }
      return () => h(ImagePreview, props, options?.slot ? { default: options.slot } : undefined)
    },
  })
  const app = createSSRApp(Root)
  app.component('m3e-icon', defineComponent({ props: { name: String }, setup: () => () => h('span') }))
  app.component('m3e-icon-button', defineComponent({ setup: (_, { slots }) => () => h('button', slots.default?.()) }))
  app.component('m3e-loading-indicator', defineComponent({ setup: () => () => h('span') }))
  return renderToString(app)
}

describe('imagePreview geometry', () => {
  it('keeps the scale inside the zoom limits', () => {
    expect(clampImageScale(0.1)).toBe(IMAGE_PREVIEW_MIN_SCALE)
    expect(clampImageScale(99)).toBe(IMAGE_PREVIEW_MAX_SCALE)
  })

  it('rounds to whole percents, so the label matches the picture', () => {
    expect(clampImageScale(1.2345)).toBe(1.23)
    expect(clampImageScale(1.0499)).toBe(1.05)
  })

  it('falls back to the fit scale when the input is not a number', () => {
    expect(clampImageScale(Number.NaN)).toBe(1)
    expect(clampImageScale(Number.POSITIVE_INFINITY)).toBe(1)
  })

  it('adds one step and stops at both limits', () => {
    expect(zoomImageScale(1, IMAGE_PREVIEW_ZOOM_STEP)).toBe(1.25)
    expect(zoomImageScale(1, -IMAGE_PREVIEW_ZOOM_STEP)).toBe(0.75)
    expect(zoomImageScale(IMAGE_PREVIEW_MAX_SCALE, IMAGE_PREVIEW_ZOOM_STEP)).toBe(
      IMAGE_PREVIEW_MAX_SCALE,
    )
    expect(zoomImageScale(IMAGE_PREVIEW_MIN_SCALE, -IMAGE_PREVIEW_ZOOM_STEP)).toBe(
      IMAGE_PREVIEW_MIN_SCALE,
    )
  })

  it('scales with wheel direction within limits', () => {
    expect(wheelImageScale(1, -1)).toBeCloseTo(1.1, 2)
    expect(wheelImageScale(1.1, 1)).toBeCloseTo(1, 2)
    expect(wheelImageScale(IMAGE_PREVIEW_MAX_SCALE, -1)).toBe(IMAGE_PREVIEW_MAX_SCALE)
    expect(wheelImageScale(IMAGE_PREVIEW_MIN_SCALE, 1)).toBe(IMAGE_PREVIEW_MIN_SCALE)
  })

  it('rotates, resets upright, and unwinds by the shortest turn', () => {
    expect(rotateImage(0, 90)).toBe(90)
    expect(rotateImage(0, -90)).toBe(-90)
    expect(uprightRotation(0)).toBe(0)
    expect(uprightRotation(90)).toBe(0)
    expect(uprightRotation(450)).toBe(360)
    expect(uprightRotation(-90)).toBe(0)
    expect(uprightRotation(-400)).toBe(-360)
    expect(unwindRotation(0)).toBe(0)
    expect(unwindRotation(90)).toBe(0)
    expect(unwindRotation(270)).toBe(360)
    expect(unwindRotation(450)).toBe(360)
    expect(unwindRotation(630)).toBe(720)
    expect(unwindRotation(-90)).toBe(0)
    expect(unwindRotation(-270)).toBe(-360)
    expect(unwindRotation(720)).toBe(720)
    expect(unwindRotation(180)).toBe(0)
    expect(unwindRotation(540)).toBe(360)
    expect(unwindRotation(-180)).toBe(-360)
  })

  it('detects transformed views and formats scale labels', () => {
    const reset = { scale: 1, rotation: 0, x: 0, y: 0 }
    expect(isImageTransformed(reset)).toBe(false)
    expect(isImageTransformed({ ...reset, rotation: 360 })).toBe(false)
    expect(isImageTransformed({ ...reset, scale: 1.25 })).toBe(true)
    expect(isImageTransformed({ ...reset, rotation: 90 })).toBe(true)
    expect(isImageTransformed({ ...reset, x: 4 })).toBe(true)
    expect(isImageTransformed({ ...reset, y: -4 })).toBe(true)
    expect(scaleLabel(1)).toBe('100%')
    expect(scaleLabel(1.05)).toBe('105%')
    expect(scaleLabel(0.5)).toBe('50%')
  })

  it('computes viewport chrome and rotation fit scale', () => {
    expect(previewChrome(640)).toBe(120)
    expect(previewChrome(641)).toBe(148)
    const viewport = { width: 1200, height: 900 }
    const chrome = previewChrome(viewport.width)
    expect(rotationFitScale(0, { width: 800, height: 400 }, viewport, chrome)).toBe(1)
    expect(rotationFitScale(180, { width: 800, height: 400 }, viewport, chrome)).toBe(1)
    expect(rotationFitScale(90, { width: 1600, height: 400 }, viewport, chrome)).toBeCloseTo(
      (900 - chrome) / 1600,
      3,
    )
    expect(rotationFitScale(90, { width: 200, height: 100 }, viewport, chrome)).toBe(1)
    expect(rotationFitScale(90, { width: 0, height: 0 }, viewport, chrome)).toBe(1)
  })
})

describe('ImagePreview', () => {
  it('marks root as managed media and resolves tinted/neutral type with 4-tier priority', async () => {
    const defaultHtml = await renderImagePreview({ src: '/img/a.png', alt: 'Demo' })
    expect(defaultHtml).toContain('data-akari-media="managed"')
    expect(defaultHtml).toContain('data-type="tinted"')
    expect(defaultHtml).toContain('class="akari-image-preview__trigger"')

    const presetNeutral = await renderImagePreview(
      { src: '/img/a.png', alt: 'Demo' },
      { variants: { ImagePreview: { type: 'neutral' } } },
    )
    expect(presetNeutral).toContain('data-type="neutral"')

    const pageTinted = await renderImagePreview(
      { src: '/img/a.png', alt: 'Demo' },
      {
        variants: { ImagePreview: { type: 'neutral' } },
        context: { pageVariants: { ImagePreview: { type: 'tinted' } } },
      },
    )
    expect(pageTinted).toContain('data-type="tinted"')

    const propNeutral = await renderImagePreview(
      { src: '/img/a.png', alt: 'Demo', type: 'neutral' },
      {
        variants: { ImagePreview: { type: 'tinted' } },
        context: { pageVariants: { ImagePreview: { type: 'tinted' } } },
      },
    )
    expect(propNeutral).toContain('data-type="neutral"')
  })

  it('uses props.meta over resolveMediaMeta and tints only in tinted mode', async () => {
    const fromContext = await renderImagePreview(
      { src: '/img/hero.png', alt: 'Hero' },
      {
        context: {
          resolveMediaMeta: (src) =>
            src === '/img/hero.png' ? { width: 1200, height: 600, color: '#3366ff' } : null,
        },
      },
    )
    expect(fromContext).toContain('--akari-media-color:#3366ff')
    expect(fromContext).toContain('aspect-ratio:1200 / 600')

    const fromProp = await renderImagePreview(
      {
        src: '/img/hero.png',
        alt: 'Hero',
        meta: { width: 800, height: 400, color: '#ff5500' },
      },
      {
        context: {
          resolveMediaMeta: () => ({ width: 1200, height: 600, color: '#3366ff' }),
        },
      },
    )
    expect(fromProp).toContain('--akari-media-color:#ff5500')
    expect(fromProp).toContain('aspect-ratio:800 / 400')

    const neutral = await renderImagePreview(
      {
        src: '/img/hero.png',
        alt: 'Hero',
        type: 'neutral',
        meta: { width: 800, height: 400, color: '#ff5500' },
      },
    )
    expect(neutral).not.toContain('--akari-media-color')
    expect(neutral).toContain('aspect-ratio:800 / 400')

    const disabledMeta = await renderImagePreview(
      { src: '/img/hero.png', alt: 'Hero', meta: null },
      {
        context: {
          resolveMediaMeta: () => ({ width: 1200, height: 600, color: '#3366ff' }),
        },
      },
    )
    expect(disabledMeta).not.toContain('--akari-media-color')
    expect(disabledMeta).not.toContain('aspect-ratio')
  })

  it('hides the built-in trigger in controlled mode and renders it in uncontrolled mode', async () => {
    const uncontrolled = await renderImagePreview({ src: '/img/a.png', alt: 'Sample' })
    expect(uncontrolled).toContain('akari-image-preview__trigger')
    expect(uncontrolled).toContain('src="/img/a.png"')
    expect(uncontrolled).not.toContain('data-controlled')

    const uncontrolledNull = await renderImagePreview({
      src: '/img/a.png',
      alt: 'Sample',
      open: null,
    })
    expect(uncontrolledNull).toContain('akari-image-preview__trigger')
    expect(uncontrolledNull).not.toContain('data-controlled')

    const controlledClosed = await renderImagePreview({
      src: '/img/a.png',
      alt: 'Sample',
      open: false,
    })
    expect(controlledClosed).toContain('data-akari-media="managed"')
    expect(controlledClosed).toMatch(/\bdata-controlled(?:="")?(?=[\s>])/)
    expect(controlledClosed).not.toContain('akari-image-preview__trigger')

    const controlledOpen = await renderImagePreview({
      src: '/img/a.png',
      alt: 'Sample',
      open: true,
    })
    expect(controlledOpen).toContain('data-akari-media="managed"')
    expect(controlledOpen).toMatch(/\bdata-controlled(?:="")?(?=[\s>])/)
    expect(controlledOpen).not.toContain('akari-image-preview__trigger')
  })

  it('localizes trigger labels across all 6 locales with English fallback', async () => {
    const cases: Array<[string, string]> = [
      ['en', 'View larger'],
      ['zh', '查看大图'],
      ['ja', '拡大表示'],
      ['ko', '크게 보기'],
      ['fr', 'Agrandir'],
      ['ar', 'عرض بحجم أكبر'],
      ['es', 'View larger'],
    ]
    for (const [lang, expected] of cases) {
      const html = await renderImagePreview(
        { src: '/img/a.png', alt: 'Pic' },
        { context: { lang } },
      )
      expect(html).toContain(`aria-label="${expected}"`)
      expect(html).toContain(`title="${expected}"`)
    }
  })

  it('keeps zero coupling and retains upstream reliability features', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'src/primitives/ImagePreview.vue'),
      'utf-8',
    )
    expect(source).not.toContain('vitepress')
    expect(source).not.toContain('virtual:akari-')
    expect(source).not.toContain('.akari-prose')
    expect(source).not.toContain('.akari-frame')
    expect(source).not.toContain('.vp-doc')
    expect(source).not.toContain(':global(:is(')
    expect(source).not.toContain('html.dark')
    expect(source).not.toContain('useAkariConfig')
    expect(source).toContain('acquireScrollLock')
    expect(source).toContain('var(--akari-ui-z-modal, 3000)')
    expect(source).toContain('measurePicture')
    expect(source).toContain('settleThumb')
    expect(source).toContain('onImageError')
    expect(source).toContain('block-size: auto')
    expect(source).toContain('.akari-image-preview__trigger :deep(img)')
    expect(source).toMatch(/\.akari-image-preview\[data-controlled\]\s*\{[^}]*display:\s*none/)
    expect(source).toContain('@media (forced-colors: active)')
    expect(source).toContain("emit('update:open'")
    expect(source).not.toMatch(/style="opacity:\s*0"[\s\S]{0,120}:style="overlayStyle"/)
  })

  it('supports slotted <img> without src prop and uses metaSrc for resolveMediaMeta', async () => {
    const resolvedKeys: string[] = []
    const html = await renderImagePreview(
      { alt: 'Chart', metaSrc: './chart.png' },
      {
        context: {
          resolveMediaMeta: (key) => {
            resolvedKeys.push(key)
            return key === './chart.png'
              ? { width: 1200, height: 600, color: '#22aa88' }
              : null
          },
        },
        slot: () =>
          h('img', {
            src: '/assets/chart.webp',
            alt: 'Chart',
            width: '1200',
            height: '600',
            'data-akari-image-src': './chart.png',
          }),
      },
    )
    expect(resolvedKeys).toContain('./chart.png')
    expect(html).toContain('--akari-media-color:#22aa88')
    expect(html).toContain('aspect-ratio:1200 / 600')
    expect(html).toContain('src="/assets/chart.webp"')
    expect(html).toContain('data-akari-image-src="./chart.png"')
  })

  it('falls back gracefully when an invalid type variant is provided', async () => {
    const html = await renderImagePreview(
      { src: '/img/a.png', alt: 'Demo' },
      { variants: { ImagePreview: { type: 'invalid' as never } } },
    )
    expect(html).toContain('data-type="tinted"')
  })

  it('switches dynamically across tinted, luminous, and neutral variants via reactive provideUiVariants', async () => {
    const variants = ref<AkariVariantMap>({ ImagePreview: { type: 'tinted' } })
    const container = document.createElement('div')
    document.body.appendChild(container)
    const app = createApp(
      defineComponent({
        setup() {
          provideUiVariants(variants)
          return () =>
            h(ImagePreview, {
              src: '/img/hero.png',
              alt: 'Hero',
              meta: { width: 800, height: 400, color: '#3366ff' },
            })
        },
      }),
    )
    app.config.compilerOptions.isCustomElement = (tag) => tag.startsWith('m3e-')
    app.mount(container)

    try {
      const root = container.querySelector('.akari-image-preview') as HTMLElement
      const trigger = container.querySelector('.akari-image-preview__trigger') as HTMLElement
      expect(root.getAttribute('data-type')).toBe('tinted')
      expect(trigger.style.getPropertyValue('--akari-media-color')).toBe('#3366ff')

      variants.value = { ImagePreview: { type: 'luminous' } }
      await nextTick()
      expect(root.getAttribute('data-type')).toBe('luminous')
      expect(root.hasAttribute('data-akari-energy')).toBe(true)
      expect(trigger.style.getPropertyValue('--akari-media-color')).toBe('')

      variants.value = { ImagePreview: { type: 'neutral' } }
      await nextTick()
      expect(root.getAttribute('data-type')).toBe('neutral')
      expect(root.hasAttribute('data-akari-energy')).toBe(false)
      expect(trigger.style.getPropertyValue('--akari-media-color')).toBe('')
    } finally {
      app.unmount()
      container.remove()
    }
  })

  it('keeps luminous trigger calm at rest with matched 3-shadow tuples in light and dark modes', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'src/primitives/ImagePreview.vue'),
      'utf-8',
    )
    const start = source.indexOf(".akari-image-preview[data-type='luminous'] .akari-image-preview__trigger {")
    const end = source.indexOf('.akari-image-preview__thumb-loading', start)
    const block = source.slice(start, end)

    expect(block).not.toContain('in srgb')
    expect(block).toContain(':active')
    expect(block).toContain(":is([scheme='dark'], [data-theme='dark'], .dark)")
    expect(block).toContain('color-mix(in oklab, #ffffff 18%, transparent)')
    expect(block).toContain('color-mix(in oklab, #ffffff 26%, transparent)')
    expect(block).not.toContain('var(--akari-energy-base) 28%')
    expect(block).not.toContain('var(--akari-energy-shift) 20%')
    expect(block).toContain('--md-sys-motion-spring-default-effects')
    expect(block).toContain('--md-sys-motion-spring-fast-spatial')

    const shadowDeclarations = [...block.matchAll(/box-shadow:([\s\S]*?);/g)].map(
      (m) => m[1] ?? '',
    )
    expect(shadowDeclarations).toHaveLength(6)
    for (const decl of shadowDeclarations) {
      const layers = decl.split(/,\s*(?=(?:inset|0)\b)/)
      expect(layers).toHaveLength(3)
    }
  })

  it('extracts dominant chromatic hex color with transparent skip and achromatic fallback', () => {
    // Mostly transparent pixels + a few muted grays -> returns null when all transparent
    expect(extractMediaDominantHex(new Uint8ClampedArray([255, 0, 0, 10, 0, 255, 0, 127]))).toBeNull()

    // 4 opaque teal pixels (#006874 -> 0, 104, 116) vs 1 transparent red pixel
    const tealPixels = new Uint8ClampedArray([
      255, 0, 0, 40,
      0, 104, 116, 255,
      0, 104, 116, 255,
      0, 104, 116, 255,
      0, 104, 116, 255,
    ])
    expect(extractMediaDominantHex(tealPixels)).toBe('#006874')

    // Pure achromatic pixels fall back to weighted average
    const grayPixels = new Uint8ClampedArray([
      100, 100, 100, 255,
      140, 140, 140, 255,
    ])
    expect(extractMediaDominantHex(grayPixels)).toBe('#787878')
  })

  it('wires luminous trigger lighting, sheen, root --akari-energy-source, and teleported overlay energy', async () => {
    const variants = ref<AkariVariantMap>({ ImagePreview: { type: 'luminous' } })
    const container = document.createElement('div')
    document.body.appendChild(container)
    const app = createApp(
      defineComponent({
        setup() {
          provideUiVariants(variants)
          return () =>
            h(ImagePreview, {
              src: '/img/hero.png',
              alt: 'Hero',
              meta: { width: 800, height: 400, color: '#006874' },
            })
        },
      }),
    )
    app.config.compilerOptions.isCustomElement = (tag) => tag.startsWith('m3e-')
    app.mount(container)

    const controlledHost = document.createElement('div')
    document.body.appendChild(controlledHost)
    const controlledOpen = ref(false)
    const controlledApp = createApp(
      defineComponent({
        setup() {
          return () =>
            h(ImagePreview, {
              src: '/img/hero.png',
              alt: 'Controlled Hero',
              type: 'luminous',
              open: controlledOpen.value,
              meta: { width: 800, height: 400, color: '#6750a4' },
            })
        },
      }),
    )
    controlledApp.config.compilerOptions.isCustomElement = (tag) => tag.startsWith('m3e-')
    controlledApp.mount(controlledHost)

    try {
      await nextTick()
      const root = container.querySelector('.akari-image-preview') as HTMLElement
      const trigger = container.querySelector('.akari-image-preview__trigger') as HTMLElement
      expect(root.getAttribute('data-type')).toBe('luminous')
      expect(root.hasAttribute('data-akari-energy')).toBe(true)
      expect(root.style.getPropertyValue('--akari-energy-source')).toBe('#006874')
      expect(trigger.getAttribute('data-akari-lit')).toBe('custom')
      expect(trigger.querySelector('.akari-image-preview__sheen')).not.toBeNull()
      // Thumbnail settles in mount when image.complete is true; trigger must not leak --akari-media-color.
      expect(trigger.style.getPropertyValue('--akari-media-color')).toBe('')

      variants.value = { ImagePreview: { type: 'neutral' } }
      await nextTick()
      expect(root.style.getPropertyValue('--akari-energy-source')).toBe('')
      expect(trigger.hasAttribute('data-akari-lit')).toBe(false)
      expect(trigger.querySelector('.akari-image-preview__sheen')).toBeNull()
      expect(trigger.style.getPropertyValue('--akari-media-color')).toBe('')

      controlledOpen.value = true
      await nextTick()
      await nextTick()
      const overlay = document.body.querySelector('.akari-image-preview__overlay') as HTMLElement | null
      expect(overlay).not.toBeNull()
      expect(overlay?.getAttribute('data-type')).toBe('luminous')
      expect(overlay?.hasAttribute('data-akari-energy')).toBe(true)
      expect(overlay?.style.getPropertyValue('--akari-energy-source')).toBe('#6750a4')
    } finally {
      app.unmount()
      container.remove()
      controlledApp.unmount()
      controlledHost.remove()
      document.body.innerHTML = ''
    }
  })

  it('uses oklab exclusively with zero in srgb in ImagePreview.vue and lazy-media.css', () => {
    const imagePreviewSource = readFileSync(
      resolve(process.cwd(), 'src/primitives/ImagePreview.vue'),
      'utf-8',
    )
    const lazyMediaSource = readFileSync(
      resolve(process.cwd(), 'src/primitives/lazy-media.css'),
      'utf-8',
    )
    expect(imagePreviewSource).not.toContain('in srgb')
    expect(lazyMediaSource).not.toContain('in srgb')
    expect(imagePreviewSource).toContain('var(--akari-light-opacity, 1)')
    expect(imagePreviewSource).toContain('[data-akari-vt-capturing]')
    expect(imagePreviewSource).not.toMatch(/:is\([^)]*::/)
  })

  it('renders ambilight aura with background-image url() only in luminous mode without extra <img> nodes', async () => {
    const variants = ref<AkariVariantMap>({ ImagePreview: { type: 'luminous' } })
    const container = document.createElement('div')
    document.body.appendChild(container)
    const app = createApp(
      defineComponent({
        setup() {
          provideUiVariants(variants)
          return () =>
            h(ImagePreview, {
              src: '/img/aurora.png',
              alt: 'Aurora',
              meta: { width: 640, height: 360, color: '#6750a4' },
            })
        },
      }),
    )
    app.config.compilerOptions.isCustomElement = (tag) => tag.startsWith('m3e-')
    app.mount(container)

    try {
      await nextTick()
      const trigger = container.querySelector('.akari-image-preview__trigger') as HTMLElement
      const aura = trigger.querySelector('.akari-image-preview__aura') as HTMLElement | null
      expect(aura).not.toBeNull()
      expect(aura?.style.backgroundImage).toContain('url(')
      expect(aura?.style.backgroundImage).toContain('/img/aurora.png')
      expect(trigger.querySelectorAll('img')).toHaveLength(1)

      variants.value = { ImagePreview: { type: 'tinted' } }
      await nextTick()
      expect(trigger.querySelector('.akari-image-preview__aura')).toBeNull()
      expect(trigger.querySelectorAll('img')).toHaveLength(1)

      variants.value = { ImagePreview: { type: 'neutral' } }
      await nextTick()
      expect(trigger.querySelector('.akari-image-preview__aura')).toBeNull()
      expect(trigger.querySelectorAll('img')).toHaveLength(1)
    } finally {
      app.unmount()
      container.remove()
    }
  })

  it('wires post-morph light-settle gain, flight/hold suppression, and fade transitions in CSS', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'src/primitives/ImagePreview.vue'),
      'utf-8',
    )
    expect(source).toContain('calc(0.15 * var(--akari-light-settle-gain, 1))')
    expect(source).toContain('calc(0.28 * var(--akari-light-settle-gain, 1))')
    expect(source).toContain('calc(0.11 * var(--akari-light-settle-gain, 1))')
    expect(source).toContain('calc(0.20 * var(--akari-light-settle-gain, 1))')
    expect(source).toContain('calc(0.36 * var(--akari-light-settle-gain, 1))')
    expect(source).toContain('calc(0.15 * var(--akari-light-settle-gain, 1))')

    const restOpacityMatches = [
      ...source.matchAll(
        /(?:^|\n)(?::is\(\[scheme='dark'\][^)]*\)\s+)?\.akari-image-preview__aura\.is-ready\s*\{\s*opacity:\s*calc\(([0-9.]+)\s*\*/g,
      ),
    ].map((m) => Number.parseFloat(m[1] ?? '1'))
    expect(restOpacityMatches).toHaveLength(2)
    for (const val of restOpacityMatches) {
      expect(val).toBeLessThanOrEqual(0.25)
    }

    expect(source).toContain("[data-akari-vt-capturing] .akari-image-preview__aura")
    expect(source).toContain(":root[data-akari-light-settling='flight']")
    expect(source).toContain(":root[data-akari-light-settling='hold']")
    expect(source).toContain(":root[data-akari-light-settling='fade']")
    expect(source).toContain('var(--akari-light-settle-fade-ms, 380ms)')
    expect(source).toContain('akari-image-preview__halo-spot')
    expect(source).toContain('akari-image-preview__sheen-spot')
    expect(source).toContain('akari-image-preview__rim-spot')
    expect(source).toContain('data-aura-preblurred')
    expect(source).not.toContain('filter: blur(6px)')
    expect(source).not.toContain('filter: blur(5px)')
    expect(source).not.toContain('in srgb')
    expect(source).not.toMatch(/:is\([^)]*::/)
  })
})
