// @vitest-environment happy-dom
import { createApp, createSSRApp, defineComponent, h, nextTick, ref } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { provideUiContext, provideUiVariants, type AkariVariantMap } from '../../src/core'
import {
  SearchDialog,
  SearchDock,
  SearchDockField,
  SearchDockLayer,
  SearchTrigger,
  createSearchPlugin,
  provideSearch,
  provideSearchDock,
  useOptionalSearch,
  useOptionalSearchDock,
  type AkariSearchApi,
  type AkariSearchDockApi,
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
  document.documentElement.style.overflow = ''
  vi.useRealTimers()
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
