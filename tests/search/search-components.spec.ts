// @vitest-environment happy-dom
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
