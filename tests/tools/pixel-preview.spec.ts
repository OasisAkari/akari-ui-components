import { describe, expect, it, vi } from 'vitest'
import { createSSRApp, defineComponent, h, ref } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { provideUiContext, provideUiVariants } from '../../src/core'
import {
  DIRECTIONS,
  ONE_SHOT_CLIPS,
  PIXEL_PREVIEW_LOCALES,
  PRESET_SIZES,
  PixelPreview,
  TRIO_SIZES,
  groundRow,
  providePixelPreviewConfig,
  releaseClipBitmap,
  resolvePixelPreviewConfig,
  standingHeight,
  summarizeError,
  usePixelPreviewConfig,
  type PixelFrame,
} from '../../src/pixel-preview'

describe('pixel-preview pure helpers', () => {
  it('exposes expected direction and size constants', () => {
    expect(DIRECTIONS).toHaveLength(8)
    expect(DIRECTIONS[0]).toBe('front')
    expect(TRIO_SIZES).toEqual([25, 50, 100])
    expect(PRESET_SIZES).toEqual([25, 32, 50, 100])
    expect(ONE_SHOT_CLIPS.has('mirror_in')).toBe(true)
    expect(ONE_SHOT_CLIPS.has('read')).toBe(false)
  })

  it('computes groundRow and standingHeight consistently', () => {
    expect(groundRow(25)).toBe(24)
    expect(groundRow(50)).toBe(49)
    expect(groundRow(100)).toBe(98)

    expect(standingHeight(25)).toBe(25)
    expect(standingHeight(50)).toBe(49)
    expect(standingHeight(100)).toBe(96)
  })

  it('summarizes errors with fallback and length cap', () => {
    expect(summarizeError(null)).toContain('Unable to load preview')
    expect(summarizeError(null, 'Custom fallback')).toBe('Custom fallback')
    expect(summarizeError(new Error('first line\nfinal detail'))).toBe('final detail')

    const longMessage = 'x'.repeat(220)
    const summarized = summarizeError(new Error(longMessage))
    expect(summarized).toHaveLength(158)
    expect(summarized.endsWith('…')).toBe(true)
  })

  it('closes and clears clip bitmap safely', () => {
    const close = vi.fn()
    const frame: PixelFrame = {
      size: 50,
      time_ms: 0,
      duration_ms: 1000,
      width: 50,
      height: 50,
      events: [],
      samples: {},
      _bitmap: { close } as unknown as ImageBitmap,
    }
    releaseClipBitmap(frame)
    expect(close).toHaveBeenCalledTimes(1)
    expect(frame._bitmap).toBeNull()

    expect(() => releaseClipBitmap(frame)).not.toThrow()
    expect(() => releaseClipBitmap(null)).not.toThrow()
  })
})

describe('pixel-preview config resolution', () => {
  it('resolves props over injected config and rejects incomplete configs', () => {
    expect(resolvePixelPreviewConfig({}, null)).toBeNull()
    expect(resolvePixelPreviewConfig({ runtimeUrl: '/runtime.tar' }, null)).toBeNull()
    expect(resolvePixelPreviewConfig({ runtimeUrl: '  ', workerUrl: '  ' }, null)).toBeNull()

    const injected = {
      runtimeUrl: '/injected/runtime.zip',
      workerUrl: '/injected/worker.js',
      pyodideUrl: 'https://cdn.example/pyodide/',
    }
    expect(resolvePixelPreviewConfig({}, injected)).toEqual(injected)

    expect(
      resolvePixelPreviewConfig(
        {
          runtimeUrl: '/prop/runtime.zip',
          pyodideUrl: 'https://mirror.example/pyodide/',
        },
        injected,
      ),
    ).toEqual({
      runtimeUrl: '/prop/runtime.zip',
      workerUrl: '/injected/worker.js',
      pyodideUrl: 'https://mirror.example/pyodide/',
    })
  })

  it('provides and injects config reactively via AKARI_PIXEL_PREVIEW_CONFIG_KEY', async () => {
    const runtimeRef = ref('/v1/runtime.zip')
    let captured!: ReturnType<typeof usePixelPreviewConfig>

    await renderToString(
      createSSRApp(
        defineComponent({
          setup() {
            providePixelPreviewConfig(() => ({
              runtimeUrl: runtimeRef.value,
              workerUrl: '/v1/worker.js',
            }))
            return () =>
              h(
                defineComponent({
                  setup() {
                    captured = usePixelPreviewConfig()
                    return () => h('div')
                  },
                }),
              )
          },
        }),
      ),
    )

    expect(captured.value).toEqual({
      runtimeUrl: '/v1/runtime.zip',
      workerUrl: '/v1/worker.js',
    })

    runtimeRef.value = '/v2/runtime.zip'
    expect(captured.value?.runtimeUrl).toBe('/v2/runtime.zip')
  })

  it('returns null outside any provider', () => {
    expect(usePixelPreviewConfig().value).toBeNull()
  })
})

describe('pixel-preview i18n and SSR rendering', () => {
  it('defines all 6 supported locales', () => {
    const locales = ['en', 'zh', 'ja', 'ko', 'fr', 'ar'] as const
    for (const locale of locales) {
      expect(PIXEL_PREVIEW_LOCALES[locale]?.ariaRegion).toBeTruthy()
      expect(PIXEL_PREVIEW_LOCALES[locale]?.anglesOverviewTitle).toBeTruthy()
      expect(PIXEL_PREVIEW_LOCALES[locale]?.zoomFit).toBeTruthy()
    }
  })

  it('renders missing config callout when no runtime URLs are provided', async () => {
    const html = await renderToString(createSSRApp(PixelPreview))
    expect(html).toContain('data-akari-block="flow"')
    expect(html).toContain('data-type="studio"')
    expect(html).toContain('Pixel preview runtime unavailable')
  })

  it('renders full studio layout by default when config is provided', async () => {
    const html = await renderToString(
      createSSRApp(
        defineComponent({
          setup() {
            providePixelPreviewConfig({
              runtimeUrl: '/assets/runtime.zip',
              workerUrl: '/assets/worker.js',
            })
            return () => h(PixelPreview, { initialClip: 'read', initialSize: 50 })
          },
        }),
      ),
    )

    expect(html).toContain('data-akari-block="flow"')
    expect(html).toContain('data-type="studio"')
    expect(html).toContain('data-akari-media="managed"')
    expect(html).toContain('akari-pixel-preview__toolbar')
    expect(html).toContain('akari-pixel-preview__controls')
    expect(html).toContain('akari-pixel-preview__compare-grid')
    expect(html).toContain('akari-pixel-preview__angles-grid')
    expect(html).toContain('8-direction overview')
  })

  it('renders compact stage-only layout via prop or variant provider', async () => {
    const html = await renderToString(
      createSSRApp(PixelPreview, {
        runtimeUrl: '/assets/runtime.zip',
        workerUrl: '/assets/worker.js',
        type: 'stage-only',
        autoStart: false,
      }),
    )

    expect(html).toContain('data-akari-block="flow"')
    expect(html).toContain('data-type="stage-only"')
    expect(html).toContain('data-akari-media="managed"')
    expect(html).toContain('akari-pixel-preview__stage')
    expect(html).toContain('Start preview')
    expect(html).not.toContain('akari-pixel-preview__toolbar')
    expect(html).not.toContain('akari-pixel-preview__controls')
    expect(html).not.toContain('akari-pixel-preview__compare-grid')
    expect(html).not.toContain('akari-pixel-preview__angles-grid')

    const presetHtml = await renderToString(
      createSSRApp(
        defineComponent({
          setup() {
            provideUiVariants({ PixelPreview: { type: 'stage-only' } })
            providePixelPreviewConfig({
              runtimeUrl: '/assets/runtime.zip',
              workerUrl: '/assets/worker.js',
            })
            return () => h(PixelPreview)
          },
        }),
      ),
    )
    expect(presetHtml).toContain('data-type="stage-only"')
  })

  it('localizes SSR output via UiContext lang', async () => {
    const html = await renderToString(
      createSSRApp(
        defineComponent({
          setup() {
            provideUiContext({ lang: 'zh-CN' })
            providePixelPreviewConfig({
              runtimeUrl: '/assets/runtime.zip',
              workerUrl: '/assets/worker.js',
            })
            return () => h(PixelPreview)
          },
        }),
      ),
    )

    expect(html).toContain('像素角色预览')
    expect(html).toContain('八方向静态总览')
    expect(html).toContain('三档尺寸对比')
  })
})
