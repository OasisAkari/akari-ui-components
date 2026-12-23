// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h, nextTick, ref } from 'vue'
import {
  provideUiContext,
  provideUiMessages,
} from '../../src/core'
import {
  AKARI_PIXEL_PREVIEW_CONFIG_KEY,
  CAPTIONS,
  CAPTIONS_ZH,
  EVENT_LABELS,
  EVENT_LABELS_ZH,
  FACES,
  FACES_ZH,
  PixelPreview,
  providePixelPreviewConfig,
  resolvePixelCaptions,
  resolvePixelEventLabels,
  resolvePixelFaces,
  resolvePixelOneShotClips,
  resolvePixelPreviewConfig,
} from '../../src/pixel-preview'
import { ReviewTool, provideReview } from '../../src/review'

class FakeHighlight {
  readonly ranges: Range[]
  constructor(...ranges: Range[]) {
    this.ranges = ranges
  }
}

function installFakeHighlights(): Map<string, unknown> {
  const map = new Map<string, unknown>()
  Object.defineProperty(window, 'CSS', {
    configurable: true,
    value: { highlights: map },
  })
  Object.defineProperty(window, 'Highlight', {
    configurable: true,
    value: FakeHighlight,
  })
  return map
}

// happy-dom does not implement ElementInternals required by @m3e/web custom elements.
if (typeof HTMLElement !== 'undefined' && !('attachInternals' in HTMLElement.prototype)) {
  Object.defineProperty(HTMLElement.prototype, 'attachInternals', {
    configurable: true,
    value() {
      return {
        states: new Set<string>(),
        shadowRoot: null,
        form: null,
        labels: [],
        validity: { valid: true },
        validationMessage: '',
        willValidate: false,
        setFormValue: () => {},
        setValidity: () => {},
        checkValidity: () => true,
        reportValidity: () => true,
      }
    },
  })
}

if (typeof HTMLElement !== 'undefined' && !('hidePopover' in HTMLElement.prototype)) {
  Object.defineProperty(HTMLElement.prototype, 'showPopover', {
    configurable: true,
    value: () => {},
  })
  Object.defineProperty(HTMLElement.prototype, 'hidePopover', {
    configurable: true,
    value: () => {},
  })
}

afterEach(() => {
  document.body.innerHTML = ''
  vi.restoreAllMocks()
})

describe('ReviewTool CSS.highlights lifecycle (happy-dom)', () => {
  it('cleans up default highlightName when review is disabled and on unmount', async () => {
    const highlights = installFakeHighlights()
    const main = document.createElement('main')
    const p = document.createElement('p')
    p.textContent = 'Selectable sample sentence for highlight verification.'
    main.appendChild(p)
    document.body.appendChild(main)

    const container = document.createElement('div')
    document.body.appendChild(container)

    let reviewApi!: ReturnType<typeof provideReview>
    const app = createApp(
      defineComponent({
        setup() {
          provideUiContext({ lang: 'en', pagePath: '/demo', contentSelector: 'main' })
          reviewApi = provideReview()
          return () => h(ReviewTool)
        },
      }),
    )
    app.mount(container)

    reviewApi.enabled.value = true
    reviewApi.addAnnotation('Selectable sample sentence', 'Check wording.')
    await nextTick()
    await nextTick()

    expect(highlights.has('akari-ui-review')).toBe(true)

    // Disabling review mode must delete the highlight immediately.
    reviewApi.enabled.value = false
    await nextTick()
    expect(highlights.has('akari-ui-review')).toBe(false)

    // Re-enabling restores the highlight; unmounting must delete it.
    reviewApi.enabled.value = true
    await nextTick()
    await nextTick()
    expect(highlights.has('akari-ui-review')).toBe(true)

    app.unmount()
    expect(highlights.has('akari-ui-review')).toBe(false)
  })

  it('supports custom highlightName and clears previous key when changed or unmounted', async () => {
    const highlights = installFakeHighlights()
    const main = document.createElement('main')
    main.innerHTML = '<p>Custom highlight target phrase here.</p>'
    document.body.appendChild(main)

    const container = document.createElement('div')
    document.body.appendChild(container)

    const highlightName = ref('custom-review-hl')
    let reviewApi!: ReturnType<typeof provideReview>
    const app = createApp(
      defineComponent({
        setup() {
          provideUiContext({ lang: 'en', pagePath: '/custom', contentSelector: 'main' })
          reviewApi = provideReview()
          return () => h(ReviewTool, { highlightName: highlightName.value })
        },
      }),
    )
    app.mount(container)

    reviewApi.enabled.value = true
    reviewApi.addAnnotation('Custom highlight target', 'Note')
    await nextTick()
    await nextTick()
    expect(highlights.has('custom-review-hl')).toBe(true)

    highlightName.value = 'renamed-review-hl'
    await nextTick()
    await nextTick()
    expect(highlights.has('custom-review-hl')).toBe(false)
    expect(highlights.has('renamed-review-hl')).toBe(true)

    const injectedStyle = document.head.querySelector('style[data-akari-review-highlight]')
    expect(injectedStyle).not.toBeNull()
    expect(injectedStyle?.getAttribute('data-akari-review-highlight')).toBe('renamed-review-hl')
    expect(injectedStyle?.textContent).toContain('::highlight(renamed-review-hl)')

    highlightName.value = 'akari-ui-review'
    await nextTick()
    await nextTick()
    expect(document.head.querySelector('style[data-akari-review-highlight]')).toBeNull()
    expect(highlights.has('renamed-review-hl')).toBe(false)
    expect(highlights.has('akari-ui-review')).toBe(true)

    highlightName.value = 'custom-again'
    await nextTick()
    expect(document.head.querySelector('style[data-akari-review-highlight]')?.textContent).toContain(
      '::highlight(custom-again)',
    )

    app.unmount()
    expect(highlights.has('custom-again')).toBe(false)
    expect(document.head.querySelector('style[data-akari-review-highlight]')).toBeNull()
  })

  it('sanitizes invalid highlightName back to default without injecting style', async () => {
    const highlights = installFakeHighlights()
    const main = document.createElement('main')
    main.innerHTML = '<p>Sanitize highlight target phrase here.</p>'
    document.body.appendChild(main)

    const container = document.createElement('div')
    document.body.appendChild(container)

    let reviewApi!: ReturnType<typeof provideReview>
    const app = createApp(
      defineComponent({
        setup() {
          provideUiContext({ lang: 'en', pagePath: '/sanitize', contentSelector: 'main' })
          reviewApi = provideReview()
          return () => h(ReviewTool, { highlightName: 'bad) { color: red; }' })
        },
      }),
    )
    app.mount(container)
    reviewApi.enabled.value = true
    reviewApi.addAnnotation('Sanitize highlight target', 'Note')
    await nextTick()
    await nextTick()

    expect(highlights.has('akari-ui-review')).toBe(true)
    expect(document.head.querySelector('style[data-akari-review-highlight]')).toBeNull()
    app.unmount()
  })

  it('uses explicit [dir="rtl"] fallback alongside :dir(rtl) in ReviewSettings.vue', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/review/ReviewSettings.vue'), 'utf8')
    expect(source).toContain(":is([dir='rtl'], :dir(rtl))")
  })

  it('falls back to floating when given an invalid ReviewTool type', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const app = createApp(
      defineComponent({
        setup() {
          return () => h(ReviewTool, { type: 'invalid-mode' as never })
        },
      }),
    )
    app.mount(container)
    const root = container.querySelector('.akari-review')
    expect(root?.getAttribute('data-type')).toBe('floating')
    app.unmount()
  })
})

describe('PixelPreview localized catalogs and namespace (happy-dom)', () => {
  it('exports strongly typed local AKARI_PIXEL_PREVIEW_CONFIG_KEY', () => {
    expect(AKARI_PIXEL_PREVIEW_CONFIG_KEY).toBe(Symbol.for('akari:pixel-preview-config'))
  })

  it('resolves zh vs en built-in catalogs and merges config/prop overrides', () => {
    expect(CAPTIONS.read).toBe('Read')
    expect(CAPTIONS_ZH.read).toBe('翻书')
    expect(FACES.eureka).toBe('Eureka')
    expect(FACES_ZH.eureka).toBe('魔书灵感')
    expect(EVENT_LABELS.takeoff).toBe('Takeoff')
    expect(EVENT_LABELS_ZH.takeoff).toBe('起跳')

    expect(resolvePixelCaptions('zh').read).toBe('翻书')
    expect(resolvePixelCaptions('en').read).toBe('Read')
    expect(
      resolvePixelCaptions('en', { read: 'From config', wave: 'Config wave' }, { read: 'From prop' })
        .read,
    ).toBe('From prop')
    expect(
      resolvePixelCaptions('en', { read: 'From config', wave: 'Config wave' }, { read: 'From prop' })
        .wave,
    ).toBe('Config wave')

    expect(resolvePixelFaces('zh', { smile: '灿烂笑' }).smile).toBe('灿烂笑')
    expect(resolvePixelEventLabels('zh', undefined, { land: '轻着陆' }).land).toBe('轻着陆')
    expect(resolvePixelOneShotClips(['intro_only']).has('intro_only')).toBe(true)
    expect(resolvePixelOneShotClips(['intro_only']).has('mirror_in')).toBe(false)
    expect(resolvePixelOneShotClips(['intro_only'], ['prop_only']).has('prop_only')).toBe(true)

    const merged = resolvePixelPreviewConfig(
      { captions: { read: 'Prop Read' }, oneShotClips: ['burst'] },
      {
        runtimeUrl: '/rt.zip',
        workerUrl: '/w.js',
        captions: { read: 'Cfg Read', jump: 'Cfg Jump' },
        faces: { smile: 'Cfg Smile' },
        eventLabels: { apex: 'Cfg Apex' },
        oneShotClips: ['old'],
      },
    )
    expect(merged).toEqual({
      runtimeUrl: '/rt.zip',
      workerUrl: '/w.js',
      captions: { read: 'Prop Read', jump: 'Cfg Jump' },
      faces: { smile: 'Cfg Smile' },
      eventLabels: { apex: 'Cfg Apex' },
      oneShotClips: ['burst'],
    })
  })

  it('renders localized zh vs en captions and custom captions/pixelPreview namespace overrides', async () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const langRef = ref('zh-CN')
    const customCaptions = ref<Record<string, string> | undefined>(undefined)

    const app = createApp(
      defineComponent({
        setup() {
          provideUiContext(() => ({ lang: langRef.value }))
          provideUiMessages({
            pixelPreview: {
              anglesOverviewTitle: 'Custom Directions Title',
            },
          })
          providePixelPreviewConfig({
            runtimeUrl: '/assets/runtime.zip',
            workerUrl: '/assets/worker.js',
            captions: { mirror_in: 'Config Mirror' },
          })
          return () =>
            h(PixelPreview, {
              initialClip: 'read',
              autoStart: false,
              captions: customCaptions.value,
              type: 'studio',
            })
        },
      }),
    )
    app.mount(container)
    await nextTick()

    expect(container.textContent).toContain('翻书')
    expect(container.textContent).toContain('Custom Directions Title')

    langRef.value = 'en'
    await nextTick()
    expect(container.textContent).toContain('Read')

    customCaptions.value = { read: 'Custom Reading Clip' }
    await nextTick()
    expect(container.textContent).toContain('Custom Reading Clip')

    app.unmount()
  })

  it('falls back to studio when given an invalid PixelPreview type', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const app = createApp(
      defineComponent({
        setup() {
          return () =>
            h(PixelPreview, {
              runtimeUrl: '/assets/runtime.zip',
              workerUrl: '/assets/worker.js',
              autoStart: false,
              type: 'unknown-type' as never,
            })
        },
      }),
    )
    app.mount(container)
    const root = container.querySelector('.akari-pixel-preview')
    expect(root?.getAttribute('data-type')).toBe('studio')
    app.unmount()
  })
})
