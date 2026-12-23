// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h, nextTick, ref } from 'vue'
import { provideUiContext } from '../../src/core'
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
