// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createApp, createSSRApp, defineComponent, h, nextTick, provide, ref } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { provideUiContext, provideUiVariants, type AkariVariantMap } from '../../src/core'
import {
  AKARI_SEARCH_DOCK_KEY,
  SEARCH_DOCK_ANCHORED_ATTR,
  SEARCH_DOCK_ANCHOR_NAME,
  SearchDialog,
  SearchDock,
  SearchDockField,
  SearchDockLayer,
  SearchTrigger,
  createSearchPlugin,
  provideSearch,
  provideSearchDock,
  resetSearchDockAnchorSupport,
  useOptionalSearch,
  useOptionalSearchDock,
  type AkariSearchApi,
  type AkariSearchDockApi,
  type AkariSearchDockHomeAlign,
  type AkariSearchResult,
  type SearchExecuteFn,
} from '../../src/search'
import {
  projectToStadiumPerimeter,
  sampleStadiumPerimeter,
  shortestPerimeterDelta,
  usePerimeterSweep,
} from '../../src/search/usePerimeterSweep'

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
  while (cleanups.length) {
    cleanups.pop()?.()
  }
  resetSearchDockAnchorSupport()
  document.documentElement.style.overflow = ''
  delete document.documentElement.dataset.akariGpuTier
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function mount(render: () => ReturnType<typeof h>) {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const app = createApp(defineComponent({ render }))
  app.config.compilerOptions.isCustomElement = (tag) => tag.startsWith('m3e-')
  app.mount(container)
  cleanups.push(() => {
    app.unmount()
    container.remove()
  })
  return container
}

const SAMPLE_RESULTS: AkariSearchResult[] = [
  { id: '1', title: 'Getting Started', href: '/guide/start', excerpt: 'Install and configure.' },
  { id: '2', title: 'API Reference', href: '/api/client', pageTitle: 'SDK' },
  { id: '3', title: 'External Docs', href: 'https://example.com/docs' },
]

describe('provideSearch / useSearch / useOptionalSearch', () => {
  it('returns null outside a provider', () => {
    let foundSearch: unknown = 'unset'
    let foundDock: unknown = 'unset'
    mount(() => {
      foundSearch = useOptionalSearch()
      foundDock = useOptionalSearchDock()
      return h('div')
    })
    expect(foundSearch).toBeNull()
    expect(foundDock).toBeNull()
  })

  it('debounces queries, aborts stale requests, and handles formatError + locale reactivity', async () => {
    vi.useFakeTimers()
    const lang = ref('en')
    const signals: AbortSignal[] = []
    let resolveFirst!: (rows: AkariSearchResult[]) => void
    let call = 0

    const searchFn = vi.fn<SearchExecuteFn>((_q, ctx) => {
      signals.push(ctx.signal)
      call += 1
      if (call === 1) {
        return new Promise((resolve) => {
          resolveFirst = resolve
        })
      }
      if (call === 2) {
        return Promise.resolve([SAMPLE_RESULTS[1]!])
      }
      return Promise.reject(new Error('backend offline'))
    })

    let api!: AkariSearchApi
    const Child = defineComponent({
      setup() {
        api = provideSearch({ search: searchFn, debounce: 100 })
        return () => h('div')
      },
    })
    const Provider = defineComponent({
      setup() {
        provideUiContext(() => ({ lang: lang.value }))
        return () => h(Child)
      },
    })
    mount(() => h(Provider))

    api.openSearch()
    api.setQuery('first')
    await vi.advanceTimersByTimeAsync(100)
    expect(searchFn).toHaveBeenCalledTimes(1)

    // Second query aborts the in-flight first request.
    api.setQuery('second')
    await vi.advanceTimersByTimeAsync(100)
    expect(signals[0]?.aborted).toBe(true)
    expect(searchFn).toHaveBeenCalledTimes(2)

    resolveFirst([SAMPLE_RESULTS[0]!])
    await Promise.resolve()
    await nextTick()
    expect(api.results.value.map((r) => r.id)).toEqual(['2'])

    // Trigger failure and check reactive locale update.
    api.setQuery('boom')
    await vi.advanceTimersByTimeAsync(100)
    await nextTick()
    expect(api.error.value).toBe('Search failed. Please try again later.')

    lang.value = 'zh'
    await nextTick()
    expect(api.error.value).toBe('搜索失败，请稍后重试。')
  })

  it('supports keyboard navigation, IME composition guard, global shortcut, navigate, and inline mode', async () => {
    vi.useFakeTimers()
    const navigated: Array<{ href: string; id: string }> = []
    const searchFn = vi.fn<SearchExecuteFn>(async () => SAMPLE_RESULTS)

    let api!: AkariSearchApi
    const Child = defineComponent({
      setup() {
        api = provideSearch({
          search: searchFn,
          debounce: 0,
          shortcut: 'k',
          resolveHref: (href) => `/docs${href}`,
          navigate: (href, result) => {
            navigated.push({ href, id: result.id })
          },
          formatError: (err) => `ERR: ${String(err)}`,
        })
        return () => h('div')
      },
    })
    mount(() => h(Child))

    expect(api.resolveHref('/guide/start')).toBe('/docs/guide/start')
    expect(api.resolveHref('https://example.com/docs')).toBe('https://example.com/docs')

    // Global Meta+K opens search dialog.
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true, cancelable: true }))
    await nextTick()
    expect(api.isOpen.value).toBe(true)

    api.setQuery('guide')
    await vi.advanceTimersByTimeAsync(0)
    await nextTick()
    expect(api.results.value).toHaveLength(3)
    expect(api.activeIndex.value).toBe(0)

    // Ignore IME composition events.
    api.handleInputKeydown(new KeyboardEvent('keydown', { key: 'ArrowDown', isComposing: true }))
    expect(api.activeIndex.value).toBe(0)

    api.handleInputKeydown(new KeyboardEvent('keydown', { key: 'ArrowDown', cancelable: true }))
    expect(api.activeIndex.value).toBe(1)

    api.handleInputKeydown(new KeyboardEvent('keydown', { key: 'End', cancelable: true }))
    expect(api.activeIndex.value).toBe(2)

    api.handleInputKeydown(new KeyboardEvent('keydown', { key: 'Home', cancelable: true }))
    expect(api.activeIndex.value).toBe(0)

    api.handleInputKeydown(new KeyboardEvent('keydown', { key: 'ArrowUp', cancelable: true }))
    expect(api.activeIndex.value).toBe(2)

    // ArrowDown clamps at the last result.
    api.handleInputKeydown(new KeyboardEvent('keydown', { key: 'ArrowDown', cancelable: true }))
    expect(api.activeIndex.value).toBe(2)

    api.handleInputKeydown(new KeyboardEvent('keydown', { key: 'Home', cancelable: true }))
    expect(api.activeIndex.value).toBe(0)

    api.handleInputKeydown(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }))
    expect(navigated).toEqual([{ href: '/docs/guide/start', id: '1' }])
    expect(api.isOpen.value).toBe(false)

    // Escape closes.
    api.openSearch()
    api.handleInputKeydown(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }))
    expect(api.isOpen.value).toBe(false)

    // Inline search mode.
    api.openInline()
    expect(api.inlineActive.value).toBe(true)
    expect(api.isOpen.value).toBe(false)
    api.query.value = 'sdk'
    api.searchNow()
    await Promise.resolve()
    await nextTick()
    expect(api.results.value).toHaveLength(3)
    api.closeInline()
    expect(api.inlineActive.value).toBe(false)
    expect(api.results.value).toEqual([])
  })
})

describe('SearchDock 4-tier variants & anchor priority', () => {
  it('resolves variant and align via prop > pageVariants > preset > default and selects highest priority anchor', async () => {
    vi.useFakeTimers()
    Object.defineProperty(document.documentElement, 'clientWidth', {
      value: 1280,
      configurable: true,
    })
    Object.defineProperty(window, 'innerHeight', {
      value: 800,
      configurable: true,
    })
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      left: 120,
      top: 80,
      width: 280,
      height: 40,
      right: 400,
      bottom: 120,
      x: 120,
      y: 80,
      toJSON: () => ({}),
    } as DOMRect)

    let dock!: AkariSearchDockApi
    const pageVariants = ref<AkariVariantMap>({})
    const presetVariants = ref<AkariVariantMap>({
      SearchDock: { variant: 'pill', align: 'center' },
    })

    const DockTree = defineComponent({
      setup() {
        const search = provideSearch({ search: async () => [] })
        dock = provideSearchDock(search)
        return () =>
          h('div', [
            h(SearchDock, { priority: 1 }),
            h(SearchDock, { priority: 5, variant: 'hero', align: 'end' }),
            h(SearchDockLayer),
          ])
      },
    })

    const DockProvider = defineComponent({
      setup() {
        provideUiContext(() => ({ pageVariants: pageVariants.value }))
        provideUiVariants(() => presetVariants.value)
        return () => h(DockTree)
      },
    })

    mount(() => h(DockProvider))

    await vi.advanceTimersByTimeAsync(100)
    await nextTick()
    // Higher priority dock wins (explicit prop overrides preset).
    expect(dock.variant.value).toBe('hero')
    expect(dock.align.value).toBe('end')

    // Standalone SearchDock without props inherits preset -> pageVariants.
    let singleDock!: AkariSearchDockApi
    const SingleTree = defineComponent({
      setup() {
        const search = provideSearch({ search: async () => [] })
        singleDock = provideSearchDock(search)
        return () => h('div', [h(SearchDock), h(SearchDockLayer)])
      },
    })
    const SingleProvider = defineComponent({
      setup() {
        provideUiContext(() => ({ pageVariants: pageVariants.value }))
        provideUiVariants(() => presetVariants.value)
        return () => h(SingleTree)
      },
    })
    mount(() => h(SingleProvider))

    await vi.advanceTimersByTimeAsync(100)
    await nextTick()
    expect(singleDock.variant.value).toBe('pill')
    expect(singleDock.align.value).toBe('center')

    pageVariants.value = { SearchDock: { variant: 'icon', align: 'end' } }
    await nextTick()
    await vi.advanceTimersByTimeAsync(100)
    await nextTick()
    expect(singleDock.variant.value).toBe('icon')
    expect(singleDock.align.value).toBe('end')
  })

  it('renders standalone SearchDock, SearchDockLayer, and SearchDialog safely without providers', async () => {
    const ssrDock = await renderToString(createSSRApp(SearchDock))
    expect(ssrDock).toContain('akari-search-dock')

    const ssrLayer = await renderToString(createSSRApp(SearchDockLayer))
    expect(ssrLayer).not.toContain('akari-search-dock-layer')

    const ssrDialog = await renderToString(createSSRApp(SearchDialog))
    expect(ssrDialog).not.toContain('akari-search-dialog')
  })
})

describe('SearchDock home slot & detachAnchor regressions', () => {
  function makeRect(left: number, top: number, width: number, height: number): DOMRect {
    return {
      left,
      top,
      width,
      height,
      right: left + width,
      bottom: top + height,
      x: left,
      y: top,
      toJSON: () => ({}),
    } as DOMRect
  }

  function setupViewport(): void {
    Object.defineProperty(document.documentElement, 'clientWidth', {
      value: 1280,
      configurable: true,
    })
    Object.defineProperty(window, 'innerHeight', {
      value: 800,
      configurable: true,
    })
  }

  function stubAnchorSupport(): void {
    resetSearchDockAnchorSupport()
    vi.stubGlobal('CSS', {
      supports: (prop: string, val: string) =>
        (prop === 'anchor-name' && val === SEARCH_DOCK_ANCHOR_NAME) ||
        prop === 'left' ||
        prop === 'width',
    })
  }

  async function flushFrames(ms = 120): Promise<void> {
    await nextTick()
    await vi.advanceTimersByTimeAsync(ms)
    await Promise.resolve()
    await nextTick()
  }

  it('detaches CSS-anchored SearchDockLayer at live parked rect on v-if hide, and falls back to cached currentRect when externally disconnected', async () => {
    vi.useFakeTimers()
    setupViewport()
    stubAnchorSupport()
    document.documentElement.dataset.akariGpuTier = 'bad'

    const showDock = ref(true)
    let anchorConnectedOnUnregister: boolean | null = null
    let dockApi!: AkariSearchDockApi
    let dockRect = makeRect(200, 100, 280, 40)

    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      if (this.classList.contains('akari-search-dock-anchor')) {
        return makeRect(200, 100, 280, 40)
      }
      if (this.classList.contains('akari-search-dock')) {
        return dockRect
      }
      return makeRect(0, 0, 0, 0)
    })

    const container = mount(() => {
      const Tree = defineComponent({
        setup() {
          const search = provideSearch({ search: async () => [] })
          const rawDock = provideSearchDock(search)
          dockApi = {
            ...rawDock,
            registerAnchor(el, opts) {
              const origUnregister = rawDock.registerAnchor(el, opts)
              return () => {
                anchorConnectedOnUnregister = el.isConnected
                origUnregister()
              }
            },
          }
          provide(AKARI_SEARCH_DOCK_KEY, dockApi)
          return () =>
            h('div', [
              showDock.value ? h(SearchDock, { variant: 'bar' }) : null,
              h(SearchDockLayer),
            ])
        },
      })
      return h(Tree)
    })

    await flushFrames()
    const layerField = container.querySelector<HTMLElement>('.akari-search-dock')
    expect(layerField).not.toBeNull()
    expect(layerField!.hasAttribute(SEARCH_DOCK_ANCHORED_ATTR)).toBe(true)

    // Scroll shifted the live CSS-anchored dock copy down to y=180.
    dockRect = makeRect(200, 180, 280, 40)
    // Toggle v-if off: onBeforeUnmount must unregister while anchor is still connected.
    showDock.value = false
    await nextTick()
    expect(anchorConnectedOnUnregister).toBe(true)
    expect(layerField!.hasAttribute(SEARCH_DOCK_ANCHORED_ATTR)).toBe(false)
    expect(layerField!.style.top).toBe('180px')

    // Case 2: Externally disconnected anchor before detach falls back to cached currentRect (y=100).
    const externalAnchor = document.createElement('div')
    externalAnchor.className = 'akari-search-dock-anchor'
    document.body.appendChild(externalAnchor)
    const unregisterExternal = dockApi.registerAnchor(externalAnchor, { variant: 'bar' })
    dockRect = makeRect(200, 100, 280, 40)
    await flushFrames()
    expect(layerField!.hasAttribute(SEARCH_DOCK_ANCHORED_ATTR)).toBe(true)

    // Simulate external DOM removal and a bogus live dock rect (y=260).
    dockRect = makeRect(200, 260, 280, 40)
    externalAnchor.remove()
    unregisterExternal()
    await nextTick()
    expect(layerField!.hasAttribute(SEARCH_DOCK_ANCHORED_ATTR)).toBe(false)
    expect(layerField!.style.top).toBe('100px')
  })

  it('coalesces obstacle ResizeObserver callbacks without re-observing roomSizeObserver', async () => {
    vi.useFakeTimers()
    setupViewport()
    stubAnchorSupport()
    document.documentElement.dataset.akariGpuTier = 'bad'

    const ioInstances: Array<{
      rootMargin?: string
      observe: ReturnType<typeof vi.fn>
      disconnect: ReturnType<typeof vi.fn>
    }> = []
    class FakeIO {
      rootMargin?: string
      observe = vi.fn()
      unobserve = vi.fn()
      disconnect = vi.fn()
      constructor(_cb: IntersectionObserverCallback, options?: IntersectionObserverInit) {
        this.rootMargin = options?.rootMargin
        ioInstances.push(this)
      }
    }
    vi.stubGlobal('IntersectionObserver', FakeIO)

    const roInstances: Array<{
      callback: ResizeObserverCallback
      targets: Element[]
      observe: ReturnType<typeof vi.fn>
      disconnect: ReturnType<typeof vi.fn>
    }> = []
    class FakeRO {
      callback: ResizeObserverCallback
      targets: Element[] = []
      observe = vi.fn((el: Element) => {
        this.targets.push(el)
      })
      unobserve = vi.fn()
      disconnect = vi.fn()
      constructor(cb: ResizeObserverCallback) {
        this.callback = cb
        roInstances.push(this)
      }
    }
    vi.stubGlobal('ResizeObserver', FakeRO)

    let obstacleBottom = 64
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      if (this.classList.contains('akari-search-dock-anchor')) {
        return makeRect(200, 140, 280, 40)
      }
      if (this.classList.contains('akari-search-dock')) {
        return makeRect(200, 140, 280, 40)
      }
      if (this.classList.contains('test-sticky-bar')) {
        return makeRect(0, 0, 1280, obstacleBottom)
      }
      return makeRect(0, 0, 0, 0)
    })

    const obstacle = document.createElement('header')
    obstacle.className = 'test-sticky-bar'
    obstacle.style.position = 'sticky'
    obstacle.style.top = '0px'
    document.body.appendChild(obstacle)
    cleanups.push(() => obstacle.remove())

    mount(() =>
      h(
        defineComponent({
          setup() {
            const search = provideSearch({ search: async () => [] })
            provideSearchDock(search, {
              routePath: () => '/docs/test',
              obstacleSelectors: ['.test-sticky-bar'],
            })
            return () =>
              h('div', [
                h(SearchDockLayer),
                h(SearchDock, { variant: 'bar', placeholder: 'Search' }),
              ])
          },
        }),
      ),
    )

    await flushFrames(120)

    const roomObserver = roInstances.find((ro) => ro.targets.includes(obstacle))
    expect(roomObserver).toBeDefined()
    const observeCallsBefore = roomObserver!.observe.mock.calls.length
    const disconnectCallsBefore = roomObserver!.disconnect.mock.calls.length
    const ioCountBefore = ioInstances.length

    // Fire obstacle resize twice while inset is unchanged (64px).
    roomObserver!.callback([], roomObserver as unknown as ResizeObserver)
    roomObserver!.callback([], roomObserver as unknown as ResizeObserver)
    await flushFrames(60)

    expect(roomObserver!.observe.mock.calls.length).toBe(observeCallsBefore)
    expect(roomObserver!.disconnect.mock.calls.length).toBe(disconnectCallsBefore)
    expect(ioInstances.length).toBe(ioCountBefore)

    // Change obstacle height -> rebuilds IntersectionObserver only, never roomSizeObserver.
    obstacleBottom = 96
    roomObserver!.callback([], roomObserver as unknown as ResizeObserver)
    await flushFrames(60)

    expect(ioInstances.length).toBe(ioCountBefore + 1)
    expect(ioInstances.at(-1)?.rootMargin).toBe('-96px 0px 0px 0px')
    expect(roomObserver!.observe.mock.calls.length).toBe(observeCallsBefore)
    expect(roomObserver!.disconnect.mock.calls.length).toBe(disconnectCallsBefore)
  })

  it.each<{
    label: string
    dir: 'ltr' | 'rtl'
    homeSlotAlign: AkariSearchDockHomeAlign
    restingRect: DOMRect
    collapsedRect: DOMRect
    restingMargin: string
    collapsedMargin: string
    expectedLeft: number
  }>([
    {
      label: "homeSlotAlign 'end' in LTR keeps exact right-anchored left",
      dir: 'ltr',
      homeSlotAlign: 'end',
      restingRect: makeRect(900, 12, 200, 40),
      collapsedRect: makeRect(1108, 12, 0, 40),
      restingMargin: '0px',
      collapsedMargin: '-8px',
      expectedLeft: 900,
    },
    {
      label: "homeSlotAlign 'end' in RTL keeps exact left-anchored left",
      dir: 'rtl',
      homeSlotAlign: 'end',
      restingRect: makeRect(900, 12, 200, 40),
      collapsedRect: makeRect(892, 12, 0, 40),
      restingMargin: '0px',
      collapsedMargin: '-8px',
      expectedLeft: 900,
    },
    {
      label: "homeSlotAlign 'start' in LTR anchors the leading left edge",
      dir: 'ltr',
      homeSlotAlign: 'start',
      restingRect: makeRect(900, 12, 200, 40),
      collapsedRect: makeRect(900, 12, 0, 40),
      restingMargin: '0px',
      collapsedMargin: '0px',
      expectedLeft: 900,
    },
    {
      label: "homeSlotAlign 'start' in RTL anchors the leading right edge",
      dir: 'rtl',
      homeSlotAlign: 'start',
      restingRect: makeRect(900, 12, 200, 40),
      collapsedRect: makeRect(1100, 12, 0, 40),
      restingMargin: '0px',
      collapsedMargin: '0px',
      expectedLeft: 900,
    },
  ])('$label', async ({ dir, homeSlotAlign, restingRect, collapsedRect, restingMargin, collapsedMargin, expectedLeft }) => {
    vi.useFakeTimers()
    setupViewport()
    resetSearchDockAnchorSupport()
    vi.stubGlobal('CSS', undefined)

    const showDock = ref(true)
    let homeRect = restingRect

    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      if (this.classList.contains('akari-search-trigger')) {
        return homeRect
      }
      if (this.classList.contains('akari-search-dock-anchor')) {
        return makeRect(200, 140, 280, 40)
      }
      return makeRect(0, 0, 0, 0)
    })

    const container = mount(() => {
      const Tree = defineComponent({
        setup() {
          const search = provideSearch({ search: async () => [] })
          provideSearchDock(search, { homeSlotAlign })
          return () =>
            h('div', { dir }, [
              h(SearchTrigger, { role: 'home' }),
              showDock.value ? h(SearchDock, { variant: 'bar' }) : null,
              h(SearchDockLayer),
            ])
        },
      })
      return h(Tree)
    })

    const homeBtn = container.querySelector<HTMLElement>('.akari-search-trigger')!
    homeBtn.style.direction = dir
    if (dir === 'rtl') {
      homeBtn.style.marginLeft = restingMargin
    } else {
      homeBtn.style.marginRight = restingMargin
    }

    // Activate dock so resting homeBox is captured.
    await flushFrames(800)

    // Collapse home slot to width 0 with negative margin-inline-end.
    homeRect = collapsedRect
    if (dir === 'rtl') {
      homeBtn.style.marginLeft = collapsedMargin
    } else {
      homeBtn.style.marginRight = collapsedMargin
    }

    // Deactivate dock and let the return flight land on homeTargetRect().
    showDock.value = false
    await flushFrames(1200)

    const layerField = container.querySelector<HTMLElement>('.akari-search-dock')!
    expect(Number.parseFloat(layerField.style.left)).toBeCloseTo(expectedLeft, 1)
    expect(Number.parseFloat(layerField.style.width)).toBeCloseTo(200, 1)
  })

  function isHomeProbe(el: HTMLElement): boolean {
    return (
      el.classList.contains('akari-search-trigger') &&
      el.getAttribute('aria-hidden') === 'true' &&
      el.style.position === 'fixed'
    )
  }

  it('does not overwrite homeBox.width with a partial width during mid-flight retarget', async () => {
    vi.useFakeTimers()
    setupViewport()
    resetSearchDockAnchorSupport()
    vi.stubGlobal('CSS', undefined)

    const showDock = ref(true)
    let homeRect = makeRect(900, 12, 200, 40)

    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      if (isHomeProbe(this)) {
        return makeRect(0, 0, 0, 0)
      }
      if (this.classList.contains('akari-search-trigger')) {
        return homeRect
      }
      if (this.classList.contains('akari-search-dock-anchor')) {
        return makeRect(200, 140, 280, 40)
      }
      return makeRect(0, 0, 0, 0)
    })

    const container = mount(() => {
      const Tree = defineComponent({
        setup() {
          const search = provideSearch({ search: async () => [] })
          provideSearchDock(search, { homeSlotAlign: 'end' })
          return () =>
            h('div', { dir: 'ltr' }, [
              h(SearchTrigger, { role: 'home' }),
              showDock.value ? h(SearchDock, { variant: 'bar' }) : null,
              h(SearchDockLayer),
            ])
        },
      })
      return h(Tree)
    })

    const homeBtn = container.querySelector<HTMLElement>('.akari-search-trigger')!
    homeBtn.style.direction = 'ltr'
    homeBtn.style.marginRight = '0px'

    // Activate dock and capture resting homeBox { width: 200, height: 40, marginEnd: 0 }.
    await flushFrames(800)

    // Hide dock to enter leaving state; home button is half-expanded mid-flight (width 80).
    showDock.value = false
    await flushFrames(40)
    homeRect = makeRect(1020, 12, 80, 40)
    homeBtn.style.marginRight = '-4px'

    // Immediately re-show dock while leaving -> must NOT overwrite homeBox.width with 80!
    showDock.value = true
    await flushFrames(600)

    // Now hide dock with home collapsed -> must return to original width 200 at left 900.
    homeRect = makeRect(1108, 12, 0, 40)
    homeBtn.style.marginRight = '-8px'
    showDock.value = false
    await flushFrames(1200)

    const layerField = container.querySelector<HTMLElement>('.akari-search-dock')!
    expect(Number.parseFloat(layerField.style.width)).toBeCloseTo(200, 1)
    expect(Number.parseFloat(layerField.style.left)).toBeCloseTo(900, 1)
  })

  it.each<{
    label: string
    initialWidth: number
    initialLeft: number
    switchedWidth: number
    expectedLeft: number
  }>([
    {
      label: 'desktop -> mobile viewport switch while docked returns to mobile 40px box',
      initialWidth: 260,
      initialLeft: 840,
      switchedWidth: 40,
      expectedLeft: 1060,
    },
    {
      label: 'mobile -> desktop viewport switch while docked returns to desktop 260px box',
      initialWidth: 40,
      initialLeft: 1060,
      switchedWidth: 260,
      expectedLeft: 840,
    },
  ])('$label', async ({ initialWidth, initialLeft, switchedWidth, expectedLeft }) => {
    vi.useFakeTimers()
    setupViewport()
    resetSearchDockAnchorSupport()
    vi.stubGlobal('CSS', undefined)

    const showDock = ref(true)
    let probeRect = makeRect(-9999, -9999, initialWidth, 40)
    let homeRect = makeRect(initialLeft, 12, initialWidth, 40)
    let homeCollapsed = false
    let dockApi!: AkariSearchDockApi

    const origGetComputedStyle = window.getComputedStyle.bind(window)
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el: Element, pseudo?: string | null) => {
      const base = origGetComputedStyle(el, pseudo)
      if (el instanceof HTMLElement && el.classList.contains('akari-search-trigger')) {
        const marginRight = !isHomeProbe(el) && homeCollapsed ? '-8px' : '0px'
        return new Proxy(base, {
          get(target, prop) {
            if (prop === 'direction') return 'ltr'
            if (prop === 'marginRight') return marginRight
            if (prop === 'marginLeft') return '0px'
            const val = Reflect.get(target, prop, target)
            return typeof val === 'function' ? val.bind(target) : val
          },
        })
      }
      return base
    })

    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      if (isHomeProbe(this)) {
        return probeRect
      }
      if (this.classList.contains('akari-search-trigger')) {
        return homeRect
      }
      if (this.classList.contains('akari-search-dock-anchor')) {
        return makeRect(200, 140, 280, 40)
      }
      if (this.classList.contains('akari-search-dock')) {
        return makeRect(200, 140, 280, 40)
      }
      return makeRect(0, 0, 0, 0)
    })

    const container = mount(() => {
      const Tree = defineComponent({
        setup() {
          const search = provideSearch({ search: async () => [] })
          dockApi = provideSearchDock(search, { homeSlotAlign: 'end' })
          return () =>
            h('div', { dir: 'ltr' }, [
              h(SearchTrigger, { role: 'home' }),
              showDock.value ? h(SearchDock, { variant: 'bar' }) : null,
              h(SearchDockLayer),
            ])
        },
      })
      return h(Tree)
    })

    const homeBtn = container.querySelector<HTMLElement>('.akari-search-trigger')!
    await flushFrames(800)
    expect(dockApi.active.value).toBe(true)
    expect(homeBtn.hasAttribute('data-dock-slot-away')).toBe(true)

    // Collapse home button while parked on SearchDock.
    homeCollapsed = true
    homeRect = makeRect(1108, 12, 0, 40)

    // Cross viewport breakpoint while docked.
    probeRect = makeRect(-9999, -9999, switchedWidth, 40)
    window.dispatchEvent(new Event('resize'))
    await flushFrames(80)

    // Hide SearchDock -> return flight must target the updated breakpoint width & left.
    showDock.value = false
    await flushFrames(1200)

    const layerField = container.querySelector<HTMLElement>('.akari-search-dock')!
    expect(Number.parseFloat(layerField.style.width)).toBeCloseTo(switchedWidth, 1)
    expect(Number.parseFloat(layerField.style.left)).toBeCloseTo(expectedLeft, 1)
  })

  it('handles mid-flight viewport switch and finishes immediately on resize during data-fading', async () => {
    vi.useFakeTimers()
    setupViewport()
    resetSearchDockAnchorSupport()
    vi.stubGlobal('CSS', undefined)

    const showDock = ref(true)
    let probeRect = makeRect(-9999, -9999, 260, 40)
    let homeRect = makeRect(840, 12, 260, 40)
    let homeCollapsed = false
    let dockApi!: AkariSearchDockApi

    const origGetComputedStyle = window.getComputedStyle.bind(window)
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el: Element, pseudo?: string | null) => {
      const base = origGetComputedStyle(el, pseudo)
      if (el instanceof HTMLElement && el.classList.contains('akari-search-trigger')) {
        const marginRight = !isHomeProbe(el) && homeCollapsed ? '-8px' : '0px'
        return new Proxy(base, {
          get(target, prop) {
            if (prop === 'direction') return 'ltr'
            if (prop === 'marginRight') return marginRight
            if (prop === 'marginLeft') return '0px'
            const val = Reflect.get(target, prop, target)
            return typeof val === 'function' ? val.bind(target) : val
          },
        })
      }
      return base
    })

    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      if (isHomeProbe(this)) {
        return probeRect
      }
      if (this.classList.contains('akari-search-trigger')) {
        return homeRect
      }
      if (this.classList.contains('akari-search-dock-anchor')) {
        return makeRect(200, 140, 280, 40)
      }
      if (this.classList.contains('akari-search-dock')) {
        return makeRect(200, 140, 280, 40)
      }
      return makeRect(0, 0, 0, 0)
    })

    const container = mount(() => {
      const Tree = defineComponent({
        setup() {
          const search = provideSearch({ search: async () => [] })
          dockApi = provideSearchDock(search, { homeSlotAlign: 'end' })
          return () =>
            h('div', { dir: 'ltr' }, [
              h(SearchTrigger, { role: 'home' }),
              showDock.value ? h(SearchDock, { variant: 'bar' }) : null,
              h(SearchDockLayer),
            ])
        },
      })
      return h(Tree)
    })

    const layerField = container.querySelector<HTMLElement>('.akari-search-dock')!

    await flushFrames(800)
    homeCollapsed = true
    homeRect = makeRect(1108, 12, 0, 40)

    // Start leaving (mid-flight, not fading yet), then switch breakpoint to 40px before landing.
    showDock.value = false
    await flushFrames(40)
    expect(dockApi.leaving.value).toBe(true)
    expect(layerField.hasAttribute('data-fading')).toBe(false)

    probeRect = makeRect(-9999, -9999, 40, 40)
    window.dispatchEvent(new Event('resize'))
    await flushFrames(1200)

    expect(Number.parseFloat(layerField.style.width)).toBeCloseTo(40, 1)
    expect(Number.parseFloat(layerField.style.left)).toBeCloseTo(1060, 1)

    // Re-park, begin leaving, simulate data-fading state, and verify resize calls finishLeave() immediately.
    homeCollapsed = false
    probeRect = makeRect(-9999, -9999, 260, 40)
    homeRect = makeRect(840, 12, 260, 40)
    showDock.value = true
    await flushFrames(800)
    expect(dockApi.active.value).toBe(true)

    showDock.value = false
    await flushFrames(40)
    expect(dockApi.leaving.value).toBe(true)
    layerField.setAttribute('data-fading', '')

    window.dispatchEvent(new Event('resize'))
    expect(dockApi.active.value).toBe(false)
    expect(dockApi.leaving.value).toBe(false)
    expect(layerField.hasAttribute('data-fading')).toBe(false)
  })

  it('never leaves inert stuck after synchronous deactivate -> cancelLeave', async () => {
    vi.useFakeTimers()
    setupViewport()
    resetSearchDockAnchorSupport()
    vi.stubGlobal('CSS', undefined)

    const showDock = ref(true)
    let dockApi!: AkariSearchDockApi

    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      if (isHomeProbe(this)) {
        return makeRect(-9999, -9999, 200, 40)
      }
      if (this.classList.contains('akari-search-trigger')) {
        return makeRect(900, 12, 200, 40)
      }
      if (this.classList.contains('akari-search-dock-anchor')) {
        return makeRect(200, 140, 280, 40)
      }
      return makeRect(0, 0, 0, 0)
    })

    const container = mount(() => {
      const Tree = defineComponent({
        setup() {
          const search = provideSearch({ search: async () => [] })
          dockApi = provideSearchDock(search, { homeSlotAlign: 'end' })
          return () =>
            h('div', { dir: 'ltr' }, [
              h(SearchTrigger, { role: 'home' }),
              showDock.value ? h(SearchDock, { variant: 'bar' }) : null,
              h(SearchDockLayer),
            ])
        },
      })
      return h(Tree)
    })

    const layerField = container.querySelector<HTMLElement>('.akari-search-dock')!
    await flushFrames(800)
    expect(dockApi.active.value).toBe(true)
    expect(layerField.hasAttribute('inert')).toBe(false)

    // Hide then immediately show again -> deactivate() followed by cancelLeave().
    showDock.value = false
    await flushFrames(40)
    expect(dockApi.leaving.value).toBe(true)

    showDock.value = true
    await flushFrames(120)
    expect(dockApi.active.value).toBe(true)
    expect(dockApi.leaving.value).toBe(false)
    expect(layerField.hasAttribute('inert')).toBe(false)
  })
})

describe('SSR, component mounts, and createSearchPlugin', () => {
  it('renders SearchTrigger, SearchDock, SearchDockField, SearchDockLayer, SearchDialog cleanly', async () => {
    const ssrApp = createSSRApp(
      defineComponent({
        setup() {
          const search = provideSearch({ search: async () => SAMPLE_RESULTS })
          provideSearchDock(search)
          return () =>
            h('div', [
              h(SearchTrigger, { role: 'home', placeholder: 'Find docs' }),
              h(SearchDock, { variant: 'bar' }),
              h(SearchDockLayer),
              h(SearchDialog),
            ])
        },
      }),
    )
    const html = await renderToString(ssrApp)
    expect(html).toContain('Find docs')
    expect(html).toContain('akari-search-dock')

    // Mount all components in happy-dom including SearchDockField.
    let api!: AkariSearchApi
    const container = mount(() => {
      const Tree = defineComponent({
        setup() {
          api = provideSearch({ search: async () => SAMPLE_RESULTS, debounce: 0 })
          provideSearchDock(api)
          return () =>
            h('div', [
              h(SearchTrigger, { role: 'home' }),
              h(SearchDock, { immersive: true }),
              h(SearchDockField),
              h(SearchDockLayer),
              h(SearchDialog),
            ])
        },
      })
      return h(Tree)
    })

    expect(container.querySelector('.akari-search-trigger')).not.toBeNull()
    expect(container.querySelector('.akari-search-dock')).not.toBeNull()

    api.openSearch()
    await nextTick()
    expect(container.querySelector('.akari-search-dialog')).not.toBeNull()
    api.closeSearch()
    await nextTick()
  })

  it('registers SearchDock and SearchTrigger via createSearchPlugin()', () => {
    const plugin = createSearchPlugin()
    expect(plugin.name).toBe('akari-search')
    expect(plugin.components.SearchDock).toBe(SearchDock)
    expect(plugin.components.SearchTrigger).toBe(SearchTrigger)
    expect(plugin.overlays).toEqual([SearchDockLayer, SearchDialog])

    const app = createApp(defineComponent({ render: () => h('div') }))
    plugin.setup?.({ app })
    expect(app.component('SearchDock')).toBe(SearchDock)
    expect(app.component('SearchTrigger')).toBe(SearchTrigger)
  })
})

describe('SearchDialog responsive layouts, visualViewport, IME guard, and 0px morph radius', () => {
  function mockDialogMethods(): void {
    if (typeof HTMLDialogElement !== 'undefined') {
      if (!('showModal' in HTMLDialogElement.prototype)) {
        Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
          configurable: true,
          value(this: HTMLDialogElement) {
            this.setAttribute('open', '')
          },
        })
      }
      if (!('close' in HTMLDialogElement.prototype)) {
        Object.defineProperty(HTMLDialogElement.prototype, 'close', {
          configurable: true,
          value(this: HTMLDialogElement) {
            this.removeAttribute('open')
            this.dispatchEvent(new Event('close'))
          },
        })
      }
    }
  }

  function mockMatchMedia(mobile: boolean) {
    let matches = mobile
    const listeners = new Set<(event: MediaQueryListEvent) => void>()
    const mql = {
      get matches() {
        return matches
      },
      media: '(max-width: 767px)',
      onchange: null,
      addEventListener: (_: string, cb: (event: MediaQueryListEvent) => void) => listeners.add(cb),
      removeEventListener: (_: string, cb: (event: MediaQueryListEvent) => void) => listeners.delete(cb),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(() => false),
    }
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
      ...mql,
      media: query,
      get matches() {
        return query.includes('max-width: 767px') ? matches : false
      },
    }) as unknown as MediaQueryList)
    return {
      setMobile(next: boolean) {
        matches = next
        for (const cb of listeners) cb({ matches: next } as MediaQueryListEvent)
      },
    }
  }

  function mockVisualViewport(initial: { width: number; height: number; offsetTop: number }) {
    const state = { ...initial }
    const addEventListener = vi.fn()
    const removeEventListener = vi.fn()
    const handlers = new Map<string, Set<EventListener>>()

    const vv = {
      get width() {
        return state.width
      },
      get height() {
        return state.height
      },
      get offsetTop() {
        return state.offsetTop
      },
      offsetLeft: 0,
      pageLeft: 0,
      pageTop: 0,
      scale: 1,
      addEventListener: addEventListener.mockImplementation((type: string, cb: EventListener) => {
        if (!handlers.has(type)) handlers.set(type, new Set())
        handlers.get(type)!.add(cb)
      }),
      removeEventListener: removeEventListener.mockImplementation((type: string, cb: EventListener) => {
        handlers.get(type)?.delete(cb)
      }),
      dispatchEvent: vi.fn(() => true),
    }

    const prev = Object.getOwnPropertyDescriptor(window, 'visualViewport')
    Object.defineProperty(window, 'visualViewport', {
      configurable: true,
      value: vv,
    })
    cleanups.push(() => {
      if (prev) {
        Object.defineProperty(window, 'visualViewport', prev)
      } else {
        // @ts-expect-error test cleanup
        delete window.visualViewport
      }
    })

    return {
      vv,
      addEventListener,
      removeEventListener,
      emit(type: 'resize' | 'scroll', next?: Partial<typeof state>) {
        if (next) Object.assign(state, next)
        for (const cb of handlers.get(type) ?? []) {
          cb(new Event(type))
        }
      },
    }
  }

  it('resolves SearchDialog type and mobileLayout via 4-tier variants (prop > page > preset > default)', async () => {
    mockDialogMethods()
    mockMatchMedia(true)

    const pageVariants = ref<AkariVariantMap>({})
    const presetVariants = ref<AkariVariantMap>({
      SearchDialog: { type: 'top-sheet', mobileLayout: 'modal' },
    })
    const explicitType = ref<'auto' | 'modal' | 'fullscreen' | 'top-sheet' | undefined>(undefined)
    const explicitMobile = ref<'fullscreen' | 'top-sheet' | 'modal' | undefined>(undefined)
    let api!: AkariSearchApi

    const Tree = defineComponent({
      setup() {
        api = provideSearch({ search: async () => [] })
        return () =>
          h(SearchDialog, {
            type: explicitType.value,
            mobileLayout: explicitMobile.value,
          })
      },
    })
    const Provider = defineComponent({
      setup() {
        provideUiContext(() => ({ pageVariants: pageVariants.value }))
        provideUiVariants(() => presetVariants.value)
        return () => h(Tree)
      },
    })

    const container = mount(() => h(Provider))
    api.openSearch()
    await nextTick()
    const dialog = container.querySelector<HTMLElement>('.akari-search-dialog')!
    expect(dialog.getAttribute('data-type')).toBe('top-sheet')
    expect(dialog.getAttribute('data-layout')).toBe('top-sheet')

    // Page variant overrides preset
    pageVariants.value = { SearchDialog: { type: 'auto', mobileLayout: 'modal' } }
    await nextTick()
    expect(dialog.getAttribute('data-type')).toBe('auto')
    expect(dialog.getAttribute('data-layout')).toBe('modal')

    // Explicit prop overrides page variant
    explicitMobile.value = 'top-sheet'
    await nextTick()
    expect(dialog.getAttribute('data-layout')).toBe('top-sheet')

    explicitType.value = 'fullscreen'
    await nextTick()
    expect(dialog.getAttribute('data-type')).toBe('fullscreen')
    expect(dialog.getAttribute('data-layout')).toBe('fullscreen')
  })

  it('resolves type="auto" to modal on desktop, fullscreen on mobile, and honors mobileLayout="top-sheet"', async () => {
    mockDialogMethods()
    const media = mockMatchMedia(false)
    let api!: AkariSearchApi
    const mobileLayout = ref<'fullscreen' | 'top-sheet' | 'modal'>('fullscreen')

    const Tree = defineComponent({
      setup() {
        api = provideSearch({ search: async () => [] })
        return () => h(SearchDialog, { type: 'auto', mobileLayout: mobileLayout.value })
      },
    })

    const container = mount(() => h(Tree))
    api.openSearch()
    await nextTick()
    const dialog = container.querySelector<HTMLElement>('.akari-search-dialog')!
    expect(dialog.getAttribute('data-layout')).toBe('modal')

    media.setMobile(true)
    await nextTick()
    expect(dialog.getAttribute('data-layout')).toBe('fullscreen')

    mobileLayout.value = 'top-sheet'
    await nextTick()
    expect(dialog.getAttribute('data-layout')).toBe('top-sheet')
  })

  it('tracks window.visualViewport resize/scroll while open and detaches listeners on close and unmount', async () => {
    mockDialogMethods()
    mockMatchMedia(true)
    Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true })
    const viewport = mockVisualViewport({ width: 390, height: 800, offsetTop: 0 })
    let api!: AkariSearchApi

    const Tree = defineComponent({
      setup() {
        api = provideSearch({ search: async () => [] })
        return () => h(SearchDialog, { type: 'auto' })
      },
    })

    const container = mount(() => h(Tree))
    api.openSearch()
    await nextTick()

    const dialog = container.querySelector<HTMLElement>('.akari-search-dialog')!
    expect(viewport.addEventListener).toHaveBeenCalledWith('resize', expect.any(Function))
    expect(viewport.addEventListener).toHaveBeenCalledWith('scroll', expect.any(Function))
    expect(dialog.style.getPropertyValue('--akari-search-vp-top')).toBe('0px')
    expect(dialog.style.getPropertyValue('--akari-search-vp-height')).toBe('800px')
    expect(dialog.style.getPropertyValue('--akari-search-kb-inset')).toBe('0px')
    expect(dialog.hasAttribute('data-keyboard-open')).toBe(false)

    // Keyboard opens (height drops by 320px) and shifts offsetTop.
    viewport.emit('resize', { height: 480, offsetTop: 24 })
    await nextTick()
    expect(dialog.style.getPropertyValue('--akari-search-vp-top')).toBe('24px')
    expect(dialog.style.getPropertyValue('--akari-search-vp-height')).toBe('480px')
    expect(dialog.style.getPropertyValue('--akari-search-kb-inset')).toBe('296px')
    expect(dialog.hasAttribute('data-keyboard-open')).toBe(true)

    // Scroll updates offsetTop cleanly.
    viewport.emit('scroll', { offsetTop: 40 })
    await nextTick()
    expect(dialog.style.getPropertyValue('--akari-search-vp-top')).toBe('40px')
    expect(dialog.style.getPropertyValue('--akari-search-kb-inset')).toBe('280px')

    // Closing removes visualViewport listeners.
    api.closeSearch()
    await nextTick()
    expect(viewport.removeEventListener).toHaveBeenCalledWith('resize', expect.any(Function))
    expect(viewport.removeEventListener).toHaveBeenCalledWith('scroll', expect.any(Function))

    // Re-open then unmount also detaches listeners cleanly.
    viewport.removeEventListener.mockClear()
    api.openSearch()
    await nextTick()
    cleanups.pop()?.()
    expect(viewport.removeEventListener).toHaveBeenCalledWith('resize', expect.any(Function))
    expect(viewport.removeEventListener).toHaveBeenCalledWith('scroll', expect.any(Function))
  })

  it('renders fullscreen back & conditional clear buttons with mobile input hints', async () => {
    mockDialogMethods()
    mockMatchMedia(true)
    let api!: AkariSearchApi

    const Tree = defineComponent({
      setup() {
        api = provideSearch({ search: async () => SAMPLE_RESULTS, debounce: 0 })
        return () => h(SearchDialog, { type: 'fullscreen' })
      },
    })

    const container = mount(() => h(Tree))
    api.openSearch()
    await nextTick()

    const input = container.querySelector<HTMLInputElement>('#akari-search-input')!
    expect(input.getAttribute('enterkeyhint')).toBe('search')
    expect(input.getAttribute('inputmode')).toBe('search')

    const backBtn = container.querySelector<HTMLElement>('.akari-search-dialog__back')!
    expect(backBtn).not.toBeNull()
    const backIcon = backBtn.querySelector('m3e-icon') as (Element & { name?: string }) | null
    expect(backIcon?.getAttribute('name') ?? backIcon?.name).toBe('arrow_back')
    expect(container.querySelector('.akari-search-dialog__clear')).toBeNull()

    api.setQuery('guide')
    await nextTick()
    const clearBtn = container.querySelector<HTMLElement>('.akari-search-dialog__clear')!
    expect(clearBtn).not.toBeNull()

    // Clicking clear empties query without closing the dialog.
    clearBtn.click()
    await nextTick()
    expect(api.query.value).toBe('')
    expect(api.isOpen.value).toBe(true)
    expect(container.querySelector('.akari-search-dialog__clear')).toBeNull()

    // Clicking back button closes the dialog.
    backBtn.click()
    await nextTick()
    expect(api.isOpen.value).toBe(false)
  })

  it('ignores Safari IME confirmation keyCode 229 on Enter', async () => {
    vi.useFakeTimers()
    const navigated: string[] = []
    let api!: AkariSearchApi

    const Tree = defineComponent({
      setup() {
        api = provideSearch({
          search: async () => SAMPLE_RESULTS,
          debounce: 0,
          navigate: (href) => {
            navigated.push(href)
          },
        })
        return () => h('div')
      },
    })
    mount(() => h(Tree))

    api.openSearch()
    api.setQuery('guide')
    await vi.advanceTimersByTimeAsync(0)
    await nextTick()
    expect(api.results.value).toHaveLength(3)

    const imeEnter = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true })
    Object.defineProperty(imeEnter, 'keyCode', { value: 229 })
    api.handleInputKeydown(imeEnter)
    expect(navigated).toEqual([])
    expect(api.isOpen.value).toBe(true)
  })

  it('preserves 0px panel border-radius in useContainerTransform (fullscreen mode)', () => {
    const source = readFileSync(
      resolve(import.meta.dirname, '../../src/motion/useContainerTransform.ts'),
      'utf8',
    )
    expect(source).toContain('const parsedRadius = Number.parseFloat(panelStyle.borderTopLeftRadius)')
    expect(source).toContain('Number.isFinite(parsedRadius) ? parsedRadius : 28')
  })
})

describe('ghost topbar SearchTrigger regressions', () => {
  function makeRect(left: number, top: number, width: number, height: number): DOMRect {
    return {
      left,
      top,
      width,
      height,
      right: left + width,
      bottom: top + height,
      x: left,
      y: top,
      toJSON: () => ({}),
    } as DOMRect
  }

  function stubMotionEnv() {
    Object.defineProperty(document.documentElement, 'clientWidth', {
      value: 1280,
      configurable: true,
    })
    Object.defineProperty(window, 'innerHeight', {
      value: 800,
      configurable: true,
    })
    resetSearchDockAnchorSupport()
    vi.stubGlobal('CSS', undefined)

    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
      dispatchEvent: () => false,
    }) as unknown as MediaQueryList)

    if (typeof HTMLDialogElement !== 'undefined') {
      if (!('showModal' in HTMLDialogElement.prototype)) {
        Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
          configurable: true,
          value(this: HTMLDialogElement) {
            this.setAttribute('open', '')
          },
        })
      }
      if (!('close' in HTMLDialogElement.prototype)) {
        Object.defineProperty(HTMLDialogElement.prototype, 'close', {
          configurable: true,
          value(this: HTMLDialogElement) {
            this.removeAttribute('open')
            this.dispatchEvent(new Event('close'))
          },
        })
      }
    }

    vi.spyOn(HTMLElement.prototype, 'animate').mockImplementation(
      () => ({ finished: Promise.resolve(), cancel: vi.fn() }) as unknown as Animation,
    )

    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      if (this.classList.contains('akari-search-trigger')) {
        return makeRect(900, 12, 200, 40)
      }
      if (this.classList.contains('akari-search-dock-anchor')) {
        return makeRect(200, 240, 280, 40)
      }
      if (this.classList.contains('akari-search-dock')) {
        return makeRect(200, 240, 280, 40)
      }
      if (this.classList.contains('akari-search-dialog__panel')) {
        return makeRect(300, 80, 680, 520)
      }
      if (this.classList.contains('akari-search-dialog__bar')) {
        return makeRect(320, 96, 560, 48)
      }
      return makeRect(0, 0, 0, 0)
    })
  }

  async function flushMicrotasks(): Promise<void> {
    await Promise.resolve()
    await nextTick()
    await Promise.resolve()
    await nextTick()
  }

  async function parkDock(
    showDock: ReturnType<typeof ref<boolean>>,
    opts: { dockVariant?: 'bar' | 'luminous'; variants?: AkariVariantMap } = {},
  ) {
    let searchApi!: AkariSearchApi
    let dockApi!: AkariSearchDockApi

    const container = mount(() => {
      const Tree = defineComponent({
        setup() {
          if (opts.variants) provideUiVariants(opts.variants)
          searchApi = provideSearch({ search: async () => [] })
          dockApi = provideSearchDock(searchApi, { homeSlotAlign: 'end' })
          return () =>
            h('div', { dir: 'ltr' }, [
              h(SearchTrigger, { role: 'home' }),
              showDock.value ? h(SearchDock, { variant: opts.dockVariant ?? 'bar' }) : null,
              h(SearchDockLayer),
              h(SearchDialog),
            ])
        },
      })
      return h(Tree)
    })

    await nextTick()
    await vi.advanceTimersByTimeAsync(800)
    await flushMicrotasks()

    const homeBtn = container.querySelector<HTMLButtonElement>('.akari-search-trigger')!
    const layerField = container.querySelector<HTMLElement>('.akari-search-dock')!
    return { container, homeBtn, layerField, searchApi, dockApi }
  }

  it('hides home trigger immediately when clicked during data-fading window and restores it on close', async () => {
    vi.useFakeTimers()
    stubMotionEnv()
    const showDock = ref(true)
    const { homeBtn, layerField, searchApi, dockApi } = await parkDock(showDock)
    expect(dockApi.active.value).toBe(true)

    // Lose dock anchor and advance until the return flight enters data-fading (before 260ms fadeTimer finishes).
    showDock.value = false
    let enteredFade = false
    for (let step = 0; step < 30; step += 1) {
      await vi.advanceTimersByTimeAsync(40)
      await flushMicrotasks()
      if (layerField.hasAttribute('data-fading')) {
        enteredFade = true
        break
      }
    }
    expect(enteredFade).toBe(true)
    expect(dockApi.leaving.value).toBe(true)
    expect(searchApi.getTrigger()).toBe(homeBtn)

    // Click home trigger during data-fading.
    homeBtn.click()
    await flushMicrotasks()

    expect(dockApi.active.value).toBe(false)
    expect(dockApi.leaving.value).toBe(false)
    expect(homeBtn.style.visibility).toBe('hidden')

    // Late timers must not reveal the trigger behind the open dialog.
    await vi.advanceTimersByTimeAsync(1000)
    await flushMicrotasks()
    expect(homeBtn.style.visibility).toBe('hidden')

    searchApi.closeSearch()
    await flushMicrotasks()
    expect(homeBtn.style.visibility).toBe('')
  })

  it('snaps leaving flight and hides home trigger when opened via openSearch() mid-flight', async () => {
    vi.useFakeTimers()
    stubMotionEnv()
    const showDock = ref(true)
    const { homeBtn, layerField, searchApi, dockApi } = await parkDock(showDock)
    expect(dockApi.active.value).toBe(true)

    // Lose anchor and advance 100ms (still mid-flight, not fading yet).
    showDock.value = false
    await nextTick()
    await vi.advanceTimersByTimeAsync(100)
    await flushMicrotasks()
    expect(dockApi.leaving.value).toBe(true)
    expect(layerField.hasAttribute('data-fading')).toBe(false)

    // Open via Meta+K / openSearch() mid-flight.
    searchApi.openSearch()
    await flushMicrotasks()

    expect(dockApi.active.value).toBe(false)
    expect(dockApi.leaving.value).toBe(false)
    expect(homeBtn.hasAttribute('data-dock-hidden')).toBe(false)
    expect(homeBtn.hasAttribute('data-dock-slot-away')).toBe(false)
    expect(searchApi.getTrigger()).toBe(homeBtn)
    expect(homeBtn.style.visibility).toBe('hidden')

    // Advance well past flight/fade durations: trigger must stay hidden while dialog is open.
    await vi.advanceTimersByTimeAsync(1000)
    await flushMicrotasks()
    expect(homeBtn.style.visibility).toBe('hidden')

    searchApi.closeSearch()
    await flushMicrotasks()
    expect(homeBtn.style.visibility).toBe('')
  })

  it('updates active trigger role to home when SearchTrigger(role="home") is clicked', async () => {
    vi.useFakeTimers()
    stubMotionEnv()
    let searchApi!: AkariSearchApi

    const container = mount(() => {
      const Tree = defineComponent({
        setup() {
          searchApi = provideSearch({ search: async () => [] })
          provideSearchDock(searchApi)
          return () => h('div', [h(SearchTrigger, { role: 'home' }), h(SearchTrigger, { role: 'dock' })])
        },
      })
      return h(Tree)
    })

    const homeBtn = container.querySelector<HTMLButtonElement>('.akari-search-trigger[data-role="home"]')!
    const dockBtn = container.querySelector<HTMLButtonElement>('.akari-search-trigger[data-role="dock"]')!
    searchApi.setActiveTrigger('dock')
    expect(searchApi.getTrigger()).toBe(dockBtn)

    homeBtn.click()
    await nextTick()
    expect(searchApi.getTrigger()).toBe(homeBtn)
  })

  it('keeps matched 4-shadow tuples, dark-mode hover parity, and transparent base on luminous search triggers', () => {
    const triggerSrc = readFileSync(
      resolve(process.cwd(), 'src/search/SearchTrigger.vue'),
      'utf8',
    )
    const dockSrc = readFileSync(
      resolve(process.cwd(), 'src/search/SearchDockLayer.vue'),
      'utf8',
    )

    const countShadowLayers = (block: string) =>
      block
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => /^(inset\s+|0\s+)/.test(line)).length

    const extractShadows = (src: string, selectorStart: string) => {
      const idx = src.indexOf(selectorStart)
      expect(idx, selectorStart).toBeGreaterThan(-1)
      const slice = src.slice(idx)
      const match = /box-shadow:\s*([\s\S]*?);/.exec(slice)
      expect(match, `box-shadow after ${selectorStart}`).not.toBeNull()
      return countShadowLayers(match![1]!)
    }

    // SearchTrigger luminous light/dark rest, hover/focus-visible, active all have 4 layers.
    expect(extractShadows(triggerSrc, ".akari-search-trigger[data-preset-variant='luminous'] {")).toBe(4)
    expect(extractShadows(triggerSrc, ".akari-search-trigger[data-preset-variant='luminous']:is(:hover, :focus-visible):not([data-dock-slot-away]) {")).toBe(4)
    expect(extractShadows(triggerSrc, ".akari-search-trigger[data-preset-variant='luminous']:active:not([data-dock-slot-away]) {")).toBe(4)
    expect(triggerSrc).toMatch(/:is\(\[scheme='dark'\],\s*\[data-theme='dark'\],\s*\.dark\)[\s\S]*?\.akari-search-trigger\[data-preset-variant='luminous'\]:is\(:hover,\s*:focus-visible\)/)
    expect(triggerSrc).toMatch(/\.akari-search-trigger\[data-preset-variant='luminous'\]\s*\{[\s\S]*?background-color:\s*transparent;/)
    expect(triggerSrc).toContain('var(--md-sys-motion-spring-slow-effects')
    expect(triggerSrc).toContain('var(--md-sys-motion-spring-fast-spatial')

    // SearchDockLayer luminous light/dark rest, hover/focus-visible, active all have 4 layers.
    expect(extractShadows(dockSrc, ".akari-search-dock[data-variant='luminous'] :deep(.akari-search-trigger) {")).toBe(4)
    expect(extractShadows(dockSrc, ".akari-search-dock[data-variant='luminous'] :deep(.akari-search-trigger:is(:hover, :focus-visible)) {")).toBe(4)
    expect(extractShadows(dockSrc, ".akari-search-dock[data-variant='luminous'] :deep(.akari-search-trigger:active) {")).toBe(4)
    expect(dockSrc).toMatch(/:is\(\[scheme='dark'\],\s*\[data-theme='dark'\],\s*\.dark\)[\s\S]*?\.akari-search-dock\[data-variant='luminous'\]\s*:deep\(\.akari-search-trigger:is\(:hover,\s*:focus-visible\)\)/)
    expect(dockSrc).toMatch(/\.akari-search-dock\[data-variant='luminous'\]\s*:deep\(\.akari-search-trigger\)\s*\{[\s\S]*?background-color:\s*transparent;/)
  })

  it('uses data-akari-lit="custom" soft glow on luminous triggers and immersive field without touching ::before/::after spacers', async () => {
    const triggerSrc = readFileSync(
      resolve(process.cwd(), 'src/search/SearchTrigger.vue'),
      'utf8',
    )
    const layerSrc = readFileSync(
      resolve(process.cwd(), 'src/search/SearchDockLayer.vue'),
      'utf8',
    )
    const fieldSrc = readFileSync(
      resolve(process.cwd(), 'src/search/SearchDockField.vue'),
      'utf8',
    )

    expect(triggerSrc).toContain('radial-gradient(')
    expect(triggerSrc).toContain("[data-preset-variant='luminous'][data-akari-lit-hover]")
    expect(triggerSrc).not.toMatch(/akari-search-trigger[^\n{]*::(?:before|after)/)
    expect(layerSrc).toContain(':deep(.akari-search-trigger[data-akari-lit-hover])')
    expect(layerSrc).toContain(":lit=\"dock.variant.value === 'luminous'\"")
    expect(fieldSrc).toContain(":data-akari-lit=\"dock.variant.value === 'luminous' ? 'custom' : undefined\"")

    // Luminous SearchTrigger renders data-akari-lit="custom"
    const host = mount(() => {
      const Tree = defineComponent({
        setup() {
          provideUiVariants({ SearchDock: { variant: 'luminous' } })
          const searchApi = provideSearch({ search: async () => [] })
          provideSearchDock(searchApi)
          return () => h(SearchTrigger, { role: 'home' })
        },
      })
      return h(Tree)
    })
    await nextTick()
    const btn = host.querySelector<HTMLButtonElement>('.akari-search-trigger')!
    expect(btn.getAttribute('data-preset-variant')).toBe('luminous')
    expect(btn.getAttribute('data-akari-lit')).toBe('custom')

    // Immersive luminous SearchDockField renders data-akari-lit="custom" when dock is luminous
    vi.useFakeTimers()
    stubMotionEnv()
    const fieldHost = mount(() => {
      const Tree = defineComponent({
        setup() {
          provideUiVariants({ SearchDock: { variant: 'luminous' } })
          const searchApi = provideSearch({ search: async () => [] })
          const dockApi = provideSearchDock(searchApi)
          return () =>
            h('div', [
              h(SearchDock, { variant: 'luminous', immersive: true }),
              dockApi.active.value ? h(SearchDockField) : null,
            ])
        },
      })
      return h(Tree)
    })
    await vi.advanceTimersByTimeAsync(100)
    await flushMicrotasks()
    const fieldEl = fieldHost.querySelector('.akari-search-field')
    if (fieldEl) {
      expect(fieldEl.getAttribute('data-akari-lit')).toBe('custom')
    }
    vi.useRealTimers()
  })

  it('retains luminous variant and 4-layer bevel across dock return flight (data-leaving and data-fading)', async () => {
    vi.useFakeTimers()
    stubMotionEnv()
    const showDock = ref(true)
    const { layerField, dockApi } = await parkDock(showDock, {
      dockVariant: 'luminous',
      variants: { SearchDock: { variant: 'luminous' } },
    })

    expect(dockApi.active.value).toBe(true)
    expect(dockApi.variant.value).toBe('luminous')
    expect(layerField.hasAttribute('data-akari-energy')).toBe(true)

    // Leave anchor -> flight begins: must stay luminous
    showDock.value = false
    await nextTick()
    await vi.advanceTimersByTimeAsync(100)
    await flushMicrotasks()
    expect(dockApi.leaving.value).toBe(true)
    expect(dockApi.variant.value).toBe('luminous')
    expect(layerField.hasAttribute('data-leaving')).toBe(true)
    expect(layerField.hasAttribute('data-akari-energy')).toBe(true)

    // Advance into data-fading window: must still stay luminous
    await vi.advanceTimersByTimeAsync(600)
    await flushMicrotasks()
    if (layerField.hasAttribute('data-fading')) {
      expect(dockApi.variant.value).toBe('luminous')
      expect(layerField.hasAttribute('data-akari-energy')).toBe(true)
    }

    // Complete fade: resets cleanly to home variant ('luminous')
    await vi.advanceTimersByTimeAsync(600)
    await flushMicrotasks()
    expect(dockApi.active.value).toBe(false)
    expect(dockApi.leaving.value).toBe(false)
    expect(dockApi.variant.value).toBe('luminous')

    // Style contract: [data-variant='luminous'][data-leaving] keeps 4-layer box-shadow
    const layerSrc = readFileSync(
      resolve(process.cwd(), 'src/search/SearchDockLayer.vue'),
      'utf8',
    )
    const idx = layerSrc.indexOf(".akari-search-dock[data-variant='luminous'][data-leaving]")
    expect(idx).toBeGreaterThan(-1)
    const shadowMatch = /box-shadow:\s*([\s\S]*?);/.exec(layerSrc.slice(idx))
    expect(shadowMatch).not.toBeNull()
    const layerCount = shadowMatch![1]!
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => /^(inset\s+|0\s+)/.test(line)).length
    expect(layerCount).toBe(4)
  })

  it('hands off atomically on landing without double-paint fade and matches luminous icon/kbd tokens', async () => {
    const layerSrc = readFileSync(
      resolve(process.cwd(), 'src/search/SearchDockLayer.vue'),
      'utf8',
    )
    const triggerSrc = readFileSync(
      resolve(process.cwd(), 'src/search/SearchTrigger.vue'),
      'utf8',
    )

    const fadingBlock = layerSrc.match(/\.akari-search-dock\[data-fading\]\s*\{[^}]*\}/)?.[0] ?? ''
    expect(fadingBlock).toContain('opacity: 0;')
    expect(fadingBlock).toContain('visibility: hidden;')
    expect(fadingBlock).toContain('pointer-events: none;')
    expect(fadingBlock).toContain('transition: none;')

    // Luminous leaving icon and kbd tokens match SearchTrigger resting state in light and dark mode.
    for (const token of [
      'color-mix(in oklab, var(--_prism-violet) 72%, var(--md-sys-color-on-surface))',
      'color-mix(in oklab, var(--_prism-cyan) 62%, var(--md-sys-color-on-surface))',
      'color-mix(in oklab, var(--_prism-violet) 22%, transparent)',
      'color-mix(in oklab, var(--_prism-violet) 10%, var(--md-sys-color-surface-container-lowest, #fff) 40%)',
      'color-mix(in oklab, var(--_prism-violet) 42%, var(--md-sys-color-on-surface-variant))',
      'color-mix(in oklab, var(--_prism-cyan) 24%, transparent)',
      'color-mix(in oklab, var(--_prism-violet) 18%, transparent)',
      'color-mix(in oklab, var(--_prism-cyan) 36%, var(--md-sys-color-on-surface))',
    ]) {
      expect(triggerSrc, `SearchTrigger missing ${token}`).toContain(token)
      expect(layerSrc, `SearchDockLayer missing ${token}`).toContain(token)
    }

    // During return flight landing, homeBtn snaps slot instantaneously on the exact tick data-fading is set.
    vi.useFakeTimers()
    stubMotionEnv()
    const showDock = ref(true)
    const { homeBtn, layerField, dockApi } = await parkDock(showDock, {
      dockVariant: 'luminous',
      variants: { SearchDock: { variant: 'luminous' } },
    })
    expect(dockApi.active.value).toBe(true)

    showDock.value = false
    let enteredFade = false
    for (let step = 0; step < 60; step += 1) {
      await vi.advanceTimersByTimeAsync(16)
      await flushMicrotasks()
      if (layerField.hasAttribute('data-fading')) {
        enteredFade = true
        break
      }
    }
    expect(enteredFade).toBe(true)
    expect(homeBtn.hasAttribute('data-dock-hidden')).toBe(false)
    expect(homeBtn.hasAttribute('data-dock-slot-away')).toBe(false)
    expect(homeBtn.hasAttribute('data-dock-slot-instant')).toBe(true)

    await vi.advanceTimersByTimeAsync(200)
    await flushMicrotasks()
    expect(dockApi.active.value).toBe(false)
    expect(homeBtn.hasAttribute('data-dock-slot-instant')).toBe(false)
  })

  it('latches SearchDialog luminous surface and data-akari-lit on panel and bar until close finishes', async () => {
    vi.useFakeTimers()
    stubMotionEnv()
    const variantPreset = ref<AkariVariantMap>({ SearchDock: { variant: 'luminous' } })
    let searchApi!: AkariSearchApi

    const container = mount(() => {
      const Tree = defineComponent({
        setup() {
          provideUiVariants(variantPreset)
          searchApi = provideSearch({ search: async () => [] })
          provideSearchDock(searchApi)
          return () => h('div', [h(SearchTrigger, { role: 'home' }), h(SearchDialog)])
        },
      })
      return h(Tree)
    })
    await nextTick()

    searchApi.openSearch()
    await flushMicrotasks()

    const dialog = container.querySelector<HTMLDialogElement>('.akari-search-dialog')!
    const panel = container.querySelector<HTMLElement>('.akari-search-dialog__panel')!
    const bar = container.querySelector<HTMLElement>('.akari-search-dialog__bar')!

    expect(dialog.getAttribute('data-surface')).toBe('luminous')
    expect(dialog.hasAttribute('data-akari-energy')).toBe(true)
    expect(dialog.hasAttribute('data-akari-energy-m3e')).toBe(true)
    expect(panel.getAttribute('data-akari-lit')).toBe('custom')
    expect(bar.getAttribute('data-akari-lit')).toBe('custom')

    // Flip preset to non-luminous while open & closing: must stay latched until onClosed
    variantPreset.value = { SearchDock: { variant: 'bar' } }
    await nextTick()
    expect(dialog.getAttribute('data-surface')).toBe('luminous')

    searchApi.closeSearch()
    await flushMicrotasks()
    // After close finishes (onClosed ran), latch syncs to live preset ('default')
    expect(dialog.getAttribute('data-surface')).toBe('default')
    expect(panel.hasAttribute('data-akari-lit')).toBe(false)
    expect(bar.hasAttribute('data-akari-lit')).toBe(false)
  })

  it('syncs hidden SearchDockLayer variant and clears data-akari-energy immediately on preset switch', async () => {
    const variantPreset = ref<AkariVariantMap>({ SearchDock: { variant: 'luminous' } })
    let dockApi!: AkariSearchDockApi

    const container = mount(() => {
      const Tree = defineComponent({
        setup() {
          provideUiVariants(variantPreset)
          const searchApi = provideSearch({ search: async () => [] })
          dockApi = provideSearchDock(searchApi)
          return () => h('div', [h(SearchTrigger, { role: 'home' }), h(SearchDockLayer)])
        },
      })
      return h(Tree)
    })
    await nextTick()

    const layer = container.querySelector<HTMLElement>('.akari-search-dock')!
    expect(dockApi.active.value).toBe(false)
    expect(dockApi.leaving.value).toBe(false)
    expect(layer.getAttribute('data-variant')).toBe('luminous')
    expect(layer.hasAttribute('data-akari-energy')).toBe(true)

    variantPreset.value = { SearchDock: { variant: 'bar' } }
    await nextTick()
    await nextTick()
    expect(layer.getAttribute('data-variant')).toBe('bar')
    expect(layer.hasAttribute('data-akari-energy')).toBe(false)
  })

  it('holds SearchDialog luminous data-searching for >=720ms, fades flow for 520ms, and resets on close', async () => {
    vi.useFakeTimers()
    stubMotionEnv()
    const pending = { resolve: (() => {}) as (items: []) => void }
    const settle = () => {
      const fn = pending.resolve
      pending.resolve = () => {}
      fn([])
    }
    let searchApi!: AkariSearchApi

    const container = mount(() => {
      const Tree = defineComponent({
        setup() {
          provideUiVariants({ SearchDock: { variant: 'luminous' } })
          searchApi = provideSearch({
            debounce: 0,
            search: () =>
              new Promise((resolve) => {
                pending.resolve = resolve
              }),
          })
          provideSearchDock(searchApi)
          return () => h('div', [h(SearchTrigger, { role: 'home' }), h(SearchDialog)])
        },
      })
      return h(Tree)
    })
    await nextTick()

    searchApi.openSearch()
    await flushMicrotasks()
    const dialog = container.querySelector<HTMLDialogElement>('.akari-search-dialog')!
    expect(dialog.getAttribute('data-surface')).toBe('luminous')
    expect(dialog.hasAttribute('data-searching')).toBe(false)
    expect(dialog.hasAttribute('data-flow-running')).toBe(false)

    // Start fast query that resolves in 50ms -> data-searching must hold until ~650ms
    searchApi.setQuery('prism')
    await flushMicrotasks()
    expect(dialog.hasAttribute('data-searching')).toBe(true)
    expect(dialog.hasAttribute('data-flow-running')).toBe(true)

    await vi.advanceTimersByTimeAsync(50)
    settle()
    await flushMicrotasks()

    // Still inside minimum hold window at t=50ms and t=600ms
    expect(dialog.hasAttribute('data-searching')).toBe(true)
    expect(dialog.hasAttribute('data-flow-running')).toBe(true)

    await vi.advanceTimersByTimeAsync(550)
    await flushMicrotasks()
    expect(dialog.hasAttribute('data-searching')).toBe(true)
    expect(dialog.hasAttribute('data-flow-running')).toBe(true)

    // Crossing 650ms enters 1000ms fade-out tail (data-searching off, data-flow-running still on)
    await vi.advanceTimersByTimeAsync(80)
    await flushMicrotasks()
    expect(dialog.hasAttribute('data-searching')).toBe(false)
    expect(dialog.hasAttribute('data-flow-running')).toBe(true)

    // After 900ms still fading; after 1000ms fully stopped (0% idle GPU)
    await vi.advanceTimersByTimeAsync(900)
    await flushMicrotasks()
    expect(dialog.hasAttribute('data-flow-running')).toBe(true)

    await vi.advanceTimersByTimeAsync(120)
    await flushMicrotasks()
    expect(dialog.hasAttribute('data-flow-running')).toBe(false)

    // Closing mid-search immediately clears both attributes and timers
    searchApi.setQuery('aurora')
    await flushMicrotasks()
    expect(dialog.hasAttribute('data-searching')).toBe(true)
    expect(dialog.hasAttribute('data-flow-running')).toBe(true)

    searchApi.closeSearch()
    await flushMicrotasks()
    expect(dialog.hasAttribute('data-searching')).toBe(false)
    expect(dialog.hasAttribute('data-flow-running')).toBe(false)
    settle()
  })

  it('keeps SearchDialog data-searching active while a slow query is loading and clears on completion + fade tail', async () => {
    vi.useFakeTimers()
    stubMotionEnv()
    const pending = { resolve: (() => {}) as (items: []) => void }
    const settle = () => {
      const fn = pending.resolve
      pending.resolve = () => {}
      fn([])
    }
    let searchApi!: AkariSearchApi

    const container = mount(() => {
      const Tree = defineComponent({
        setup() {
          provideUiVariants({ SearchDock: { variant: 'luminous' } })
          searchApi = provideSearch({
            debounce: 0,
            search: () =>
              new Promise((resolve) => {
                pending.resolve = resolve
              }),
          })
          provideSearchDock(searchApi)
          return () => h('div', [h(SearchTrigger, { role: 'home' }), h(SearchDialog)])
        },
      })
      return h(Tree)
    })
    await nextTick()

    searchApi.openSearch()
    await flushMicrotasks()
    const dialog = container.querySelector<HTMLDialogElement>('.akari-search-dialog')!

    searchApi.setQuery('glow')
    await flushMicrotasks()
    await vi.advanceTimersByTimeAsync(1000)
    await flushMicrotasks()
    expect(dialog.hasAttribute('data-searching')).toBe(true)
    expect(dialog.hasAttribute('data-flow-running')).toBe(true)

    settle()
    await flushMicrotasks()
    expect(dialog.hasAttribute('data-searching')).toBe(false)
    expect(dialog.hasAttribute('data-flow-running')).toBe(true)

    await vi.advanceTimersByTimeAsync(1000)
    await flushMicrotasks()
    expect(dialog.hasAttribute('data-flow-running')).toBe(false)
  })

  it('does not trigger luminous search flow attrs when SearchDialog surface is default', async () => {
    vi.useFakeTimers()
    stubMotionEnv()
    let searchApi!: AkariSearchApi

    const container = mount(() => {
      const Tree = defineComponent({
        setup() {
          searchApi = provideSearch({ debounce: 0, search: async () => [] })
          return () => h(SearchDialog, { surface: 'default' })
        },
      })
      return h(Tree)
    })
    await nextTick()
    searchApi.openSearch()
    await flushMicrotasks()
    const dialog = container.querySelector<HTMLDialogElement>('.akari-search-dialog')!

    searchApi.setQuery('plain')
    await flushMicrotasks()
    expect(dialog.getAttribute('data-surface')).toBe('default')
    expect(dialog.hasAttribute('data-searching')).toBe(false)
    expect(dialog.hasAttribute('data-flow-running')).toBe(false)
  })

  it('preserves prismatic rim tokens, flow choreography layers, and accessibility guards across search SFCs', () => {
    const triggerSrc = readFileSync(
      resolve(process.cwd(), 'src/search/SearchTrigger.vue'),
      'utf8',
    )
    const layerSrc = readFileSync(
      resolve(process.cwd(), 'src/search/SearchDockLayer.vue'),
      'utf8',
    )
    const fieldSrc = readFileSync(
      resolve(process.cwd(), 'src/search/SearchDockField.vue'),
      'utf8',
    )
    const dialogSrc = readFileSync(
      resolve(process.cwd(), 'src/search/SearchDialog.vue'),
      'utf8',
    )

    expect(triggerSrc).toContain('--akari-prismatic-angle')
    expect(triggerSrc).toContain('--akari-prismatic-boost')
    expect(triggerSrc).toContain('--akari-prism-mint')
    expect(triggerSrc).toContain('padding-inline: 8.5px;')
    expect(triggerSrc).toContain('padding-box, border-box')
    expect(triggerSrc).toContain('@media (forced-colors: active)')
    expect(triggerSrc).not.toMatch(/akari-search-trigger[^\n{]*::(?:before|after)/)

    expect(layerSrc).toContain('--akari-prismatic-angle')
    expect(layerSrc).toContain('--akari-prismatic-boost')
    expect(layerSrc).toContain('--akari-prism-mint')
    expect(layerSrc).toContain('padding-inline: 8.5px;')
    expect(layerSrc).toContain('padding-box, border-box')
    expect(layerSrc).toContain('@media (forced-colors: active)')

    expect(fieldSrc).toContain(':data-searching=')
    expect(fieldSrc).toContain('--akari-prism-mint')
    expect(fieldSrc).toContain('akari-search-field-radiate')
    expect(fieldSrc).not.toContain('akari-search-field-flow')
    const fieldKeyframes = /@keyframes akari-search-field-radiate\s*\{[\s\S]*?\n\}/.exec(fieldSrc)
    expect(fieldKeyframes).not.toBeNull()
    expect(fieldKeyframes![0]).not.toContain('box-shadow')
    expect(fieldSrc).toContain('@media (forced-colors: active)')

    expect(dialogSrc).toContain('usePointerLight(activeLightScope)')
    expect(dialogSrc).toContain('contain: layout style;')
    expect(dialogSrc).toContain('akari-search-dialog__aura')
    expect(dialogSrc).toContain('akari-search-dialog__aura-dot-mask')
    expect(dialogSrc).toContain('akari-search-dialog__aura-laser')
    expect(dialogSrc).toContain('akari-search-laser-a')
    expect(dialogSrc).toContain('akari-search-laser-b')
    expect(dialogSrc).toContain('akari-search-radiate-near')
    expect(dialogSrc).toContain('akari-search-radiate-far')
    expect(dialogSrc).toContain('--_aura-pad: 118px;')
    expect(dialogSrc).toContain('akari-search-dialog__aura-stage')
    expect(dialogSrc).toContain('akari-search-dialog__aura-dot-stage')
    expect(dialogSrc).toContain('scale(2, 2)')
    expect(dialogSrc).toContain('820ms cubic-bezier(0.28, 0.08, 0.36, 1)')
    expect(dialogSrc).toContain('scale(1.36, 1.26)')
    expect(dialogSrc).toContain('mask-composite: intersect;')
    const auraBlocks = [
      ...dialogSrc.matchAll(/\.akari-search-dialog__aura\s*\{[\s\S]*?\n\}/g),
    ].map((match) => match[0])
    expect(auraBlocks.length).toBeGreaterThanOrEqual(4)
    for (const block of auraBlocks) {
      expect(block).not.toMatch(/\b(mask-image|mask-composite)\b/)
    }
    const stageMaskBlock = [
      ...dialogSrc.matchAll(/\.akari-search-dialog__aura-stage\s*\{[\s\S]*?\n\}/g),
    ]
      .map((match) => match[0])
      .find((block) => block.includes('mask-composite: intersect;'))
    expect(stageMaskBlock).toBeDefined()
    expect(dialogSrc).not.toContain('rotate(22deg)')
    expect(dialogSrc).not.toContain('rotate(-22deg)')
    expect(dialogSrc).not.toContain('akari-search-dialog__aura-dot-mask--fine')
    expect(dialogSrc).not.toContain('akari-search-dialog__aura-dot-mask--bold')
    expect(dialogSrc).not.toContain('akari-search-laser-peak-')
    for (const kfName of [
      'akari-search-radiate-far',
      'akari-search-laser-a',
      'akari-search-laser-b',
    ]) {
      const kfBlock = new RegExp(`@keyframes ${kfName}\\s*\\{[\\s\\S]*?\\n\\}`).exec(dialogSrc)
      expect(kfBlock, kfName).not.toBeNull()
      expect(kfBlock![0]).toContain('scale(')
      expect(kfBlock![0]).toContain('translate3d(')
      if (kfName !== 'akari-search-radiate-far') {
        expect(kfBlock![0]).toContain('opacity: 0;')
      }
    }
    const dotMaskBlocks = [
      ...dialogSrc.matchAll(/\.akari-search-dialog__aura-dot-mask\s*\{[\s\S]*?\n\}/g),
    ].map((match) => match[0])
    expect(dotMaskBlocks.length).toBeGreaterThanOrEqual(2)
    for (const block of dotMaskBlocks) {
      expect(block).not.toMatch(/\b(transform|animation|will-change|mask-composite)\b/)
    }
    const activeDotMaskBlock = dotMaskBlocks.find((block) => block.includes('--_aura-dot-tile'))
    expect(activeDotMaskBlock).toBeDefined()
    expect(activeDotMaskBlock!).toContain('mask-position: 0 0;')
    expect(activeDotMaskBlock!).toContain('mask-size: 12px 12px;')
    expect(activeDotMaskBlock!).toContain('radialGradient')
    expect(dialogSrc).not.toContain('filter: blur(')
    expect(dialogSrc).not.toContain('akari-search-flow-spin')
    expect(dialogSrc).toContain('--akari-prism-mint')
    expect(dialogSrc).toContain('z-index: 1;')
    expect(dialogSrc).toContain('@media (forced-colors: active)')
    expect(dialogSrc).toContain('@media (prefers-reduced-motion: reduce)')
  })

  it('keeps existing results mounted with data-updating during query refinement', async () => {
    vi.useFakeTimers()
    stubMotionEnv()
    const pending = { resolve: (() => {}) as (items: Array<{ id: string; title: string; href: string }>) => void }
    const settle = (items: Array<{ id: string; title: string; href: string }>) => {
      const fn = pending.resolve
      pending.resolve = () => {}
      fn(items)
    }
    let searchApi!: AkariSearchApi

    const container = mount(() => {
      const Tree = defineComponent({
        setup() {
          searchApi = provideSearch({
            debounce: 0,
            search: () =>
              new Promise((resolve) => {
                pending.resolve = resolve
              }),
          })
          return () => h(SearchDialog, { surface: 'luminous' })
        },
      })
      return h(Tree)
    })
    await nextTick()
    searchApi.openSearch()
    await flushMicrotasks()

    // First query resolves with 2 results
    searchApi.setQuery('hello')
    await flushMicrotasks()
    settle([
      { id: 'r1', title: 'Hello One', href: '/one' },
      { id: 'r2', title: 'Hello Two', href: '/two' },
    ])
    await flushMicrotasks()

    const resultsWrap = container.querySelector<HTMLElement>('.akari-search-dialog__results-wrap')!
    expect(resultsWrap).not.toBeNull()
    expect(resultsWrap.hasAttribute('data-updating')).toBe(false)

    // Refined query stays loading -> results remain mounted with data-updating=""
    searchApi.setQuery('hello world')
    await flushMicrotasks()
    expect(searchApi.loading.value).toBe(true)
    expect(container.querySelector('.akari-search-dialog__results-wrap')).toBe(resultsWrap)
    expect(resultsWrap.hasAttribute('data-updating')).toBe(true)
    expect(container.querySelector('.akari-search-dialog__updating-spinner')).not.toBeNull()
    expect(container.querySelectorAll('.akari-search-result').length).toBe(2)

    // Resolving clears data-updating and spinner cleanly
    settle([{ id: 'r1', title: 'Hello One', href: '/one' }])
    await flushMicrotasks()
    expect(resultsWrap.hasAttribute('data-updating')).toBe(false)
    expect(container.querySelector('.akari-search-dialog__updating-spinner')).toBeNull()
    expect(container.querySelectorAll('.akari-search-result').length).toBe(1)
  })

  it('morphs panel height with spring keyframes (296px -> 460px) after dialog settles and cleans up on close', async () => {
    vi.useFakeTimers()
    stubMotionEnv()
    const animateCalls: Array<{ keyframes: Keyframe[] | PropertyIndexedKeyframes | null; options?: number | KeyframeAnimationOptions }> = []
    const cancelSpy = vi.fn()
    vi.spyOn(HTMLElement.prototype, 'animate').mockImplementation(function (
      this: HTMLElement,
      keyframes: Keyframe[] | PropertyIndexedKeyframes | null,
      options?: number | KeyframeAnimationOptions,
    ) {
      animateCalls.push({ keyframes, options })
      return {
        cancel: cancelSpy,
        finished: Promise.resolve(),
      } as unknown as Animation
    })

    const pending = { resolve: (() => {}) as (items: Array<{ id: string; title: string; href: string }>) => void }
    let searchApi!: AkariSearchApi
    const container = mount(() => {
      const Tree = defineComponent({
        setup() {
          searchApi = provideSearch({
            debounce: 0,
            search: () =>
              new Promise((resolve) => {
                pending.resolve = resolve
              }),
          })
          return () => h(SearchDialog, { surface: 'luminous' })
        },
      })
      return h(Tree)
    })
    await nextTick()

    const panel = container.querySelector<HTMLElement>('.akari-search-dialog__panel')!
    const dialog = container.querySelector<HTMLDialogElement>('.akari-search-dialog')!
    panel.getBoundingClientRect = () =>
      makeRect(0, 0, 680, panel.querySelectorAll('.akari-search-result').length > 0 ? 460 : 296)

    searchApi.openSearch()
    await flushMicrotasks()
    animateCalls.length = 0

    // Transition loading -> results with height jump 296px -> 460px
    searchApi.setQuery('spring')
    await flushMicrotasks()
    pending.resolve([
      { id: 's1', title: 'Spring One', href: '/s1' },
      { id: 's2', title: 'Spring Two', href: '/s2' },
    ])
    await flushMicrotasks()
    await vi.advanceTimersByTimeAsync(40)
    await flushMicrotasks()

    const heightAnim = animateCalls.find(
      (call) =>
        Array.isArray(call.keyframes) &&
        call.keyframes.length === 2 &&
        (call.keyframes[0] as Keyframe).height === '296px' &&
        (call.keyframes[1] as Keyframe).height === '460px',
    )
    expect(heightAnim).toBeDefined()

    // Closing cancels cleanly and clears inline height + morph attr
    searchApi.closeSearch()
    await flushMicrotasks()
    expect(dialog.hasAttribute('data-size-morphing')).toBe(false)
    expect(panel.style.height).toBe('')
  })

  it('pins panel height across async Lit updateComplete and morphs to settled height (312px -> 620px)', async () => {
    vi.useFakeTimers()
    stubMotionEnv()
    const animateCalls: Array<{ keyframes: Keyframe[] | PropertyIndexedKeyframes | null }> = []
    vi.spyOn(HTMLElement.prototype, 'animate').mockImplementation(function (
      this: HTMLElement,
      keyframes: Keyframe[] | PropertyIndexedKeyframes | null,
    ) {
      animateCalls.push({ keyframes })
      return {
        cancel: vi.fn(),
        finished: Promise.resolve(),
      } as unknown as Animation
    })

    let settled = false
    const pendingSearch = {
      resolve: (() => {}) as (items: Array<{ id: string; title: string; href: string }>) => void,
    }
    const pendingLit = { resolve: () => {} }
    let searchApi!: AkariSearchApi

    const container = mount(() => {
      const Tree = defineComponent({
        setup() {
          searchApi = provideSearch({
            debounce: 0,
            search: () =>
              new Promise((resolve) => {
                pendingSearch.resolve = resolve
              }),
          })
          return () => h(SearchDialog, { surface: 'luminous' })
        },
      })
      return h(Tree)
    })
    await nextTick()

    const panel = container.querySelector<HTMLElement>('.akari-search-dialog__panel')!
    panel.getBoundingClientRect = () => {
      if (panel.style.height) {
        return makeRect(0, 0, 680, Number.parseFloat(panel.style.height))
      }
      const hasResults = panel.querySelectorAll('.akari-search-result').length > 0
      return makeRect(0, 0, 680, hasResults ? (settled ? 620 : 296) : 312)
    }

    searchApi.openSearch()
    await flushMicrotasks()
    animateCalls.length = 0

    // Install an unsettled updateComplete on future <m3e-list-action> instances via prototype getter/override
    const listActionProto = customElements.get('m3e-list-action')?.prototype as
      | (HTMLElement & { updateComplete?: Promise<boolean> })
      | undefined
    const origUpdateComplete = listActionProto
      ? Object.getOwnPropertyDescriptor(listActionProto, 'updateComplete')
      : undefined
    const litGate = new Promise<boolean>((resolve) => {
      pendingLit.resolve = () => resolve(true)
    })
    if (listActionProto) {
      Object.defineProperty(listActionProto, 'updateComplete', {
        configurable: true,
        get: () => litGate,
      })
    }

    try {
      searchApi.setQuery('lit')
      await flushMicrotasks()
      pendingSearch.resolve([
        { id: 'l1', title: 'Lit One', href: '/l1' },
        { id: 'l2', title: 'Lit Two', href: '/l2' },
      ])
      await Promise.resolve()
      await nextTick()
      await Promise.resolve()
      await nextTick()

      // While updateComplete is pending, panel stays pinned at fromH (312px)
      expect(container.querySelector('m3e-list-action')).not.toBeNull()
      expect(panel.style.height).toBe('312px')
      expect(animateCalls.length).toBe(0)

      // Once updateComplete settles and DOM reports 620px, morph animates 312px -> 620px
      settled = true
      pendingLit.resolve()
      await flushMicrotasks()
      await flushMicrotasks()

      const heightAnim = animateCalls.find(
        (call) =>
          Array.isArray(call.keyframes) &&
          call.keyframes.length === 2 &&
          (call.keyframes[0] as Keyframe).height === '312px' &&
          (call.keyframes[1] as Keyframe).height === '620px',
      )
      expect(heightAnim).toBeDefined()
      const badAnim = animateCalls.find(
        (call) =>
          Array.isArray(call.keyframes) &&
          call.keyframes.length === 2 &&
          (call.keyframes[1] as Keyframe).height === '296px',
      )
      expect(badAnim).toBeUndefined()
    } finally {
      if (listActionProto) {
        if (origUpdateComplete) {
          Object.defineProperty(listActionProto, 'updateComplete', origUpdateComplete)
        } else {
          delete listActionProto.updateComplete
        }
      }
    }
  })

  it('sets loading=true immediately during debounce and resets loading=false on closeSearch()', async () => {
    vi.useFakeTimers()
    let searchApi!: AkariSearchApi

    mount(() => {
      const Tree = defineComponent({
        setup() {
          searchApi = provideSearch({
            debounce: 120,
            search: async () => [],
          })
          return () => h(SearchDialog, { surface: 'default' })
        },
      })
      return h(Tree)
    })
    await nextTick()

    searchApi.openSearch()
    await nextTick()
    expect(searchApi.loading.value).toBe(false)

    searchApi.setQuery('a')
    await nextTick()
    expect(searchApi.loading.value).toBe(true)

    searchApi.closeSearch()
    expect(searchApi.loading.value).toBe(false)
    await vi.advanceTimersByTimeAsync(200)
    expect(searchApi.loading.value).toBe(false)
  })

  it('uses tactile hover lift and cursor-directional volumetric bloom on luminous SearchTrigger and SearchDockLayer without perimeter orbits', async () => {
    const triggerSrc = readFileSync(
      resolve(process.cwd(), 'src/search/SearchTrigger.vue'),
      'utf8',
    )
    const layerSrc = readFileSync(
      resolve(process.cwd(), 'src/search/SearchDockLayer.vue'),
      'utf8',
    )
    const dialogSrc = readFileSync(
      resolve(process.cwd(), 'src/search/SearchDialog.vue'),
      'utf8',
    )

    for (const [name, src] of [
      ['SearchTrigger', triggerSrc],
      ['SearchDockLayer', layerSrc],
      ['SearchDialog', dialogSrc],
    ] as const) {
      expect(src, `${name} 96px`).not.toContain('96px 96px')
      expect(src, `${name} 104px`).not.toContain('104px 104px')
      expect(src, `${name} 94px`).not.toContain('94px 94px')
      expect(src, `${name} flow-spin`).not.toContain('akari-search-flow-spin')
    }
    expect(triggerSrc).not.toMatch(/akari-search-trigger[^\n{]*::(?:before|after)/)
    expect(triggerSrc).toContain('translate3d(0, -1.5px, 0)')
    expect(triggerSrc).toContain('translate3d(\n    calc(var(--akari-sweep-x, var(--akari-light-x, 0px)) - 50%),')
    expect(triggerSrc).toContain('rotate(var(--akari-sweep-angle, 0deg))')
    expect(triggerSrc).toContain('ellipse closest-side')
    expect(triggerSrc).toContain('container-type: size;')
    expect(triggerSrc).toContain('50cqh')
    expect(triggerSrc).toContain('width: 216px;')
    expect(triggerSrc).toContain('height: 36px;')
    expect(triggerSrc).toContain('width: 204px;')
    expect(triggerSrc).toContain('height: 56px;')
    expect(triggerSrc).toContain('inset: -19.5px;')
    expect(triggerSrc).toContain('opacity: 0.66;')
    expect(triggerSrc).toContain('opacity: 0.72;')
    expect(triggerSrc).toContain('opacity: 0.56;')
    expect(triggerSrc).toContain('opacity: 0.64;')
    expect(triggerSrc).not.toContain('inset: -41.5px;')
    expect(triggerSrc).not.toContain('height: 112px;')
    expect(triggerSrc).not.toContain('height: 148px;')
    expect(triggerSrc).not.toContain('--_fx')
    expect(triggerSrc).not.toContain('--_fy')
    expect(triggerSrc).not.toContain('offset-path')
    expect(triggerSrc).not.toContain('akari-search-perimeter-loop')
    expect(triggerSrc).not.toContain('akari-search-laser-orbit')

    expect(layerSrc).toContain('translate3d(0, -2.5px, 0)')
    expect(layerSrc).toMatch(
      /\.akari-search-dock:is\(\[data-flying\], \[data-leaving\], \[data-fading\]\) :deep\(\.akari-search-trigger\)\s*\{\s*transform: none;/,
    )

    expect(dialogSrc).toContain('translate3d(0, -1.5px, 0)')
    expect(dialogSrc).toContain('translate3d(\n    calc(var(--akari-sweep-x, var(--akari-light-x, 0px)) - 50%),')
    expect(dialogSrc).toContain('rotate(var(--akari-sweep-angle, 0deg))')
    expect(dialogSrc).toContain('ellipse closest-side')
    expect(dialogSrc).toContain('container-type: size;')
    expect(dialogSrc).toContain('50cqh')
    expect(dialogSrc).toContain('width: 240px;')
    expect(dialogSrc).toContain('height: 36px;')
    expect(dialogSrc).toContain('width: 224px;')
    expect(dialogSrc).toContain('height: 56px;')
    expect(dialogSrc).toContain('inset: -18px;')
    expect(dialogSrc).toContain('opacity: 0.66;')
    expect(dialogSrc).toContain('opacity: 0.72;')
    expect(dialogSrc).toContain('opacity: 0.56;')
    expect(dialogSrc).toContain('opacity: 0.64;')
    expect(dialogSrc).not.toContain('inset: -40px;')
    expect(dialogSrc).not.toContain('height: 112px;')
    expect(dialogSrc).not.toContain('height: 148px;')
    expect(dialogSrc).not.toContain('--_fx')
    expect(dialogSrc).not.toContain('--_fy')
    expect(dialogSrc).toContain('.akari-search-dialog__bar-wrap:hover[data-akari-lit-hover]')
    expect(dialogSrc).not.toMatch(/\.akari-search-dialog__bar-wrap[^\n{]*:focus-within/)
    expect(dialogSrc).not.toContain('data-intro-sweep')
    expect(dialogSrc).not.toContain('akari-search-modal-orbit')
    expect(dialogSrc).not.toContain('offset-path')

    let searchApi!: AkariSearchApi
    const container = mount(() => {
      const Tree = defineComponent({
        setup() {
          provideUiVariants({ SearchDock: { variant: 'luminous' } })
          searchApi = provideSearch({ search: async () => [] })
          provideSearchDock(searchApi)
          return () => h('div', [h(SearchTrigger, { role: 'home' })])
        },
      })
      return h(Tree)
    })
    await nextTick()

    const field = container.querySelector('.akari-search-trigger__field')
    const laser = container.querySelector('.akari-search-trigger__laser')
    expect(field).not.toBeNull()
    expect(laser).not.toBeNull()
    expect(field?.querySelector('.akari-search-trigger__field-mask .akari-search-trigger__field-glow')).not.toBeNull()
    expect(laser?.querySelector('.akari-search-trigger__laser-glow')).not.toBeNull()
    expect(field?.hasAttribute('data-akari-ghost-skip')).toBe(true)
    expect(laser?.hasAttribute('data-akari-ghost-skip')).toBe(true)
    expect(field?.getAttribute('aria-hidden')).toBe('true')
    expect(laser?.getAttribute('aria-hidden')).toBe('true')
  })

  it('mounts cursor-directional bloom and rim layers inside bar-wrap on luminous SearchDialog and omits them on default surface', async () => {
    vi.useFakeTimers()
    stubMotionEnv()
    const presetVariants = ref<AkariVariantMap>({
      SearchDock: { variant: 'luminous' },
    })
    let searchApi!: AkariSearchApi

    const container = mount(() => {
      const Tree = defineComponent({
        setup() {
          provideUiVariants(() => presetVariants.value)
          searchApi = provideSearch({ search: async () => [] })
          provideSearchDock(searchApi)
          return () =>
            h('div', [
              h(SearchTrigger, { role: 'home' }),
              h(SearchDialog),
            ])
        },
      })
      return h(Tree)
    })
    await nextTick()
    const dialog = container.querySelector<HTMLDialogElement>('.akari-search-dialog')!

    searchApi.openSearch()
    await flushMicrotasks()
    expect(dialog.getAttribute('data-surface')).toBe('luminous')
    expect(dialog.hasAttribute('data-intro-sweep')).toBe(false)

    const barWrap = dialog.querySelector('.akari-search-dialog__bar-wrap')!
    expect(barWrap.getAttribute('data-akari-lit')).toBe('custom')
    expect(barWrap.querySelector('.akari-search-dialog__bar-field .akari-search-dialog__bar-field-mask .akari-search-dialog__bar-field-glow')).not.toBeNull()
    expect(barWrap.querySelector('.akari-search-dialog__bar[data-akari-lit="custom"]')).not.toBeNull()
    expect(barWrap.querySelector('.akari-search-dialog__bar-ring .akari-search-dialog__bar-ring-glow')).not.toBeNull()

    // Surface 'default' omits bar-field and bar-ring
    searchApi.closeSearch()
    await flushMicrotasks()
    presetVariants.value = { SearchDock: { variant: 'bar' } }
    await flushMicrotasks()
    searchApi.openSearch()
    await flushMicrotasks()
    expect(dialog.getAttribute('data-surface')).toBe('default')
    expect(dialog.querySelector('.akari-search-dialog__bar-field')).toBeNull()
    expect(dialog.querySelector('.akari-search-dialog__bar-ring')).toBeNull()
  })

  it('establishes dynamic data-akari-energy scopes and removes hardcoded neon fallback hexes across search SFCs', () => {
    const triggerSrc = readFileSync(
      resolve(process.cwd(), 'src/search/SearchTrigger.vue'),
      'utf8',
    )
    const fieldSrc = readFileSync(
      resolve(process.cwd(), 'src/search/SearchDockField.vue'),
      'utf8',
    )
    const layerSrc = readFileSync(
      resolve(process.cwd(), 'src/search/SearchDockLayer.vue'),
      'utf8',
    )
    const dialogSrc = readFileSync(
      resolve(process.cwd(), 'src/search/SearchDialog.vue'),
      'utf8',
    )

    expect(triggerSrc).toContain(':data-akari-energy="isLuminous ? \'\' : undefined"')
    expect(fieldSrc).toContain(':data-akari-energy="dock.variant.value === \'luminous\' ? \'\' : undefined"')

    const neonHexes = ['#00d2ff', '#7c4dff', '#ff3d9a', '#ffb300', '#12df99']
    for (const [name, src] of [
      ['SearchTrigger', triggerSrc],
      ['SearchDockField', fieldSrc],
      ['SearchDockLayer', layerSrc],
      ['SearchDialog', dialogSrc],
    ] as const) {
      for (const hex of neonHexes) {
        expect(src.toLowerCase(), `${name} ${hex}`).not.toContain(hex)
      }
      expect(src, `${name} --akari-prism-mint`).toContain('--akari-prism-mint')
    }
  })

  it('defines smooth reduced-motion-safe transitions on SearchDockField overline, excerpt, and retry controls', () => {
    const fieldSrc = readFileSync(
      resolve(process.cwd(), 'src/search/SearchDockField.vue'),
      'utf8',
    )
    const overlineBlock = fieldSrc.match(/\.akari-search-field__overline\s*\{[^}]*\}/)?.[0] ?? ''
    const excerptBlock = fieldSrc.match(/\.akari-search-field__excerpt\s*\{[^}]*\}/)?.[0] ?? ''
    const retryBlock = fieldSrc.match(/\.akari-search-field__retry\s*\{[^}]*\}/)?.[0] ?? ''

    for (const [name, block] of [
      ['overline', overlineBlock],
      ['excerpt', excerptBlock],
    ] as const) {
      expect(block, name).toContain('color var(--md-sys-motion-spring-fast-effects')
      expect(block, name).toContain('opacity var(--md-sys-motion-spring-fast-effects')
    }

    expect(retryBlock).toContain('background-color: transparent;')
    expect(retryBlock).toContain('background-color var(--md-sys-motion-spring-fast-effects')
    expect(retryBlock).toContain('transform var(--md-sys-motion-spring-fast-spatial')
    expect(fieldSrc).toMatch(
      /\.akari-search-field__retry:hover\s*\{\s*background-color:\s*color-mix\(in oklab, currentColor 10%, transparent\);/,
    )
    expect(fieldSrc).toMatch(
      /\.akari-search-field__retry:active\s*\{\s*transform:\s*scale\(0\.96\);/,
    )

    const reducedMotion =
      fieldSrc.match(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[\s\S]*?transition:\s*none;/)?.[0] ?? ''
    expect(reducedMotion).toContain('.akari-search-field__overline')
    expect(reducedMotion).toContain('.akari-search-field__excerpt')
    expect(reducedMotion).toContain('.akari-search-field__retry')
  })
})

describe('usePerimeterSweep stadium orbit', () => {
  it('projects opposite sides, preserves centerline hysteresis, and picks the shortest arc', () => {
    const W = 300
    const H = 40
    const topLeft = projectToStadiumPerimeter(90, 5, W, H)
    const bottomLeft = projectToStadiumPerimeter(90, 35, W, H)
    expect(topLeft.side).toBe('top')
    expect(bottomLeft.side).toBe('bottom')

    // Shortest delta from top-left to bottom-left is negative (counter-clockwise via left cap)
    const leftDelta = shortestPerimeterDelta(topLeft.s, bottomLeft.s, topLeft.perimeter)
    expect(leftDelta).toBeLessThan(0)
    const leftMid = sampleStadiumPerimeter(topLeft.s + leftDelta * 0.5, W, H)
    expect(leftMid.x).toBeLessThan(12)
    expect(leftMid.y).toBeCloseTo(20, 0)
    expect(Math.abs(leftMid.angleDeg - 270)).toBeLessThan(15)

    // Shortest delta from top-right to bottom-right is positive (clockwise via right cap)
    const topRight = projectToStadiumPerimeter(220, 5, W, H)
    const bottomRight = projectToStadiumPerimeter(220, 35, W, H)
    const rightDelta = shortestPerimeterDelta(topRight.s, bottomRight.s, topRight.perimeter)
    expect(rightDelta).toBeGreaterThan(0)
    const rightMid = sampleStadiumPerimeter(topRight.s + rightDelta * 0.5, W, H)
    expect(rightMid.x).toBeGreaterThan(W - 12)
    expect(rightMid.y).toBeCloseTo(20, 0)
    expect(Math.abs(rightMid.angleDeg - 90)).toBeLessThan(15)

    // ±2px hysteresis keeps previous side on tiny vertical jitter around H/2
    expect(projectToStadiumPerimeter(150, 21.2, W, H, 'top').side).toBe('top')
    expect(projectToStadiumPerimeter(150, 18.8, W, H, 'bottom').side).toBe('bottom')
    expect(projectToStadiumPerimeter(150, 23, W, H, 'top').side).toBe('bottom')
  })

  it('snaps on first hover, orbits around the nearer cap, respects reduced motion, and cancels on leave', async () => {
    let nowMs = 1000
    const rafQueue: Array<{ id: number; cb: FrameRequestCallback }> = []
    let nextRafId = 1
    vi.spyOn(performance, 'now').mockImplementation(() => nowMs)
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      const id = nextRafId++
      rafQueue.push({ id, cb })
      return id
    })
    const cancelSpy = vi.fn((id: number) => {
      const idx = rafQueue.findIndex((item) => item.id === id)
      if (idx >= 0) rafQueue.splice(idx, 1)
    })
    vi.stubGlobal('cancelAnimationFrame', cancelSpy)
    let reduced = false
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion') ? reduced : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(() => false),
    }) as unknown as MediaQueryList)

    const targetRef = ref<HTMLElement | null>(null)
    const enabledRef = ref(true)
    const container = mount(() =>
      h(
        defineComponent({
          setup() {
            usePerimeterSweep(targetRef, enabledRef)
            return () => h('button', { ref: targetRef, class: 'sweep-target' })
          },
        }),
      ),
    )
    await nextTick()
    const el = container.querySelector<HTMLElement>('.sweep-target')!
    expect(el.hasAttribute('data-akari-perimeter-owned')).toBe(true)
    el.getBoundingClientRect = () =>
      ({
        left: 100,
        top: 50,
        right: 400,
        bottom: 90,
        width: 300,
        height: 40,
        x: 100,
        y: 50,
        toJSON: () => ({}),
      }) as DOMRect

    const emitPointer = (type: string, x: number, y: number) => {
      const ev = new Event(type) as PointerEvent
      Object.defineProperties(ev, {
        clientX: { value: x },
        clientY: { value: y },
        pointerType: { value: 'mouse' },
      })
      el.dispatchEvent(ev)
    }

    // First hover snaps immediately to top-left (lx=90, y=0, angle=0deg)
    emitPointer('pointerenter', 190, 55)
    expect(Number.parseFloat(el.style.getPropertyValue('--akari-sweep-x'))).toBeCloseTo(90, 1)
    expect(Number.parseFloat(el.style.getPropertyValue('--akari-sweep-y'))).toBeCloseTo(0, 1)
    expect(Number.parseFloat(el.style.getPropertyValue('--akari-sweep-angle'))).toBeCloseTo(0, 1)

    // Move straight down to bottom-left -> orbits via the LEFT cap (x approaches 0, angle ~270deg)
    emitPointer('pointermove', 190, 85)
    const xs: number[] = []
    let minX = Number.POSITIVE_INFINITY
    let maxFrameJump = 0
    let prevX = Number.parseFloat(el.style.getPropertyValue('--akari-sweep-x'))
    let prevY = Number.parseFloat(el.style.getPropertyValue('--akari-sweep-y'))
    let sawLeftCapAngle = false
    for (let i = 0; i < 60 && rafQueue.length > 0; i += 1) {
      nowMs += 16
      const next = rafQueue.shift()!
      next.cb(nowMs)
      const x = Number.parseFloat(el.style.getPropertyValue('--akari-sweep-x'))
      const y = Number.parseFloat(el.style.getPropertyValue('--akari-sweep-y'))
      const angle = Number.parseFloat(el.style.getPropertyValue('--akari-sweep-angle'))
      maxFrameJump = Math.max(maxFrameJump, Math.hypot(x - prevX, y - prevY))
      prevX = x
      prevY = y
      xs.push(x)
      if (x < minX) minX = x
      if (x < 10 && Math.abs(angle - 270) < 35) sawLeftCapAngle = true
    }
    expect(xs.length).toBeGreaterThan(15)
    expect(maxFrameJump).toBeLessThanOrEqual(480 * 0.016 + 0.5)
    expect(minX).toBeLessThan(10)
    expect(sawLeftCapAngle).toBe(true)
    expect(Number.parseFloat(el.style.getPropertyValue('--akari-sweep-x'))).toBeCloseTo(90, 0)
    expect(Number.parseFloat(el.style.getPropertyValue('--akari-sweep-y'))).toBeCloseTo(40, 0)

    // Pointer leave cancels any pending rAF
    emitPointer('pointermove', 190, 55)
    expect(rafQueue.length).toBeGreaterThan(0)
    emitPointer('pointerleave', 0, 0)
    expect(cancelSpy).toHaveBeenCalled()

    // Reduced motion snaps immediately without queuing rAF
    reduced = true
    emitPointer('pointerenter', 190, 55)
    emitPointer('pointermove', 190, 85)
    expect(rafQueue.length).toBe(0)
    expect(Number.parseFloat(el.style.getPropertyValue('--akari-sweep-y'))).toBeCloseTo(40, 0)
  })
})
